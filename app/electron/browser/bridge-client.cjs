// OpenClaude Desktop's end of the Chrome bridge: connects to a native host's socket (protocol.cjs) and turns
// execute_tool / get_status into promises matched by tool_use_id. Notifications from the extension are emitted as
// "notification"; the socket closing as "close".
//
//   const client = await ChromeBridgeClient.connect({ log });
//   await client.executeTool("ping") → { pong: true, … }
"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { socketDir, endpointOf, encode, FrameReader, validMessage } = require("./protocol.cjs");

const DEFAULT_TIMEOUT_MS = 30_000;

class BridgeError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; }
}

/** The hosts' sockets, newest first. A socket whose host process is gone is removed. */
function listSockets(dir = socketDir()) {
  let stat;
  try { stat = fs.lstatSync(dir); } catch { return []; }
  if (!stat.isDirectory() || stat.isSymbolicLink() || (typeof process.getuid === "function" && stat.uid !== process.getuid())) return [];
  const sockets = [];
  for (const name of fs.readdirSync(dir)) {
    const match = /^(\d+)\.sock$/.exec(name);
    if (!match) continue;
    const file = path.join(dir, name);
    if (!alive(Number(match[1]))) { try { fs.unlinkSync(file); } catch {} continue; }
    try { sockets.push({ file, pid: Number(match[1]), mtime: fs.statSync(file).mtimeMs }); } catch {}
  }
  return sockets.sort((a, b) => b.mtime - a.mtime);
}

class ChromeBridgeClient extends EventEmitter {
  constructor(socket, { log = () => {}, file = null } = {}) {
    super();
    this.socket = socket;
    this.file = file;
    this.log = log;
    this.pending = new Map(); // tool_use_id → { resolve, reject, timer }
    this.closed = false;
    const reader = new FrameReader((message) => this.receive(message), (error) => { this.log(`host sent ${error.message}`); socket.destroy(); });
    socket.on("data", (chunk) => reader.push(chunk));
    socket.on("error", (error) => this.log(`socket error: ${error.message}`));
    socket.on("close", () => {
      this.closed = true;
      for (const [, waiting] of this.pending) { clearTimeout(waiting.timer); waiting.reject(new BridgeError("disconnected", "The Chrome extension disconnected.")); }
      this.pending.clear();
      this.emit("close");
    });
  }

  /** Connects to one host's socket: `file`, or the newest live one in `dir`. */
  static connect({ dir = socketDir(), file = null, log = () => {} } = {}) {
    const candidates = file ? [{ file }] : listSockets(dir);
    if (!candidates.length) return Promise.reject(new BridgeError("not_connected", "The Chrome extension isn't connected: no native host is running."));
    return new Promise((resolve, reject) => {
      const attempt = (index) => {
        if (index >= candidates.length) { reject(new BridgeError("not_connected", "The Chrome extension isn't connected: no native host answered.")); return; }
        // Windows: <pid>.sock names the host's named pipe (protocol.cjs endpointOf).
        const target = endpointOf(candidates[index].file);
        if (!target) { attempt(index + 1); return; }
        const socket = net.createConnection(target);
        socket.once("connect", () => { socket.removeAllListeners("error"); log(`connected to ${candidates[index].file}`); resolve(new ChromeBridgeClient(socket, { log, file: candidates[index].file })); });
        socket.once("error", () => attempt(index + 1));
      };
      attempt(0);
    });
  }

  receive(message) {
    if (!validMessage(message)) return;
    this.log(`host→electron ${message.method}${message.tool_use_id ? ` [${message.tool_use_id}]` : ""}`);
    if (message.method === "tool_response") {
      const waiting = this.pending.get(message.tool_use_id);
      if (!waiting) return;
      this.pending.delete(message.tool_use_id);
      clearTimeout(waiting.timer);
      const error = message.params?.error;
      if (error) {
        const { code, message: text, ...data } = error;
        waiting.reject(Object.assign(new BridgeError(code ?? "tool_error", text ?? "The extension couldn't do that."), Object.keys(data).length ? { data } : {}));
      }
      else waiting.resolve(message.params?.result);
      return;
    }
    this.emit(message.method, message.params ?? {}, message.tool_use_id ?? null);
  }

  /** signal: aborted, the request is given up (rejected as stopped) and the extension is told to stop it (cancel_tool). */
  request(method, params = {}, { timeoutMs = DEFAULT_TIMEOUT_MS, toolUseId = `toolu_bridge_${crypto.randomUUID()}`, signal = null } = {}) {
    if (this.closed) return Promise.reject(new BridgeError("disconnected", "The Chrome extension disconnected."));
    if (signal?.aborted) return Promise.reject(new BridgeError("stopped", "The turn was stopped."));
    return new Promise((resolve, reject) => {
      // Timed out: the extension is told to stop too, so nothing more runs after the model hears the call failed.
      const timer = setTimeout(() => this.cancel(toolUseId)?.reject(new BridgeError("timeout", `The Chrome extension didn't answer within ${Math.round(timeoutMs / 1000)} s. It was told to stop; steps it had begun may have run.`)), timeoutMs);
      const stop = () => this.cancel(toolUseId)?.reject(new BridgeError("stopped", "The turn was stopped."));
      const settled = (fn) => (value) => { signal?.removeEventListener?.("abort", stop); fn(value); };
      this.pending.set(toolUseId, { resolve: settled(resolve), reject: settled(reject), timer });
      signal?.addEventListener?.("abort", stop, { once: true });
      this.log(`electron→host ${method}${params?.name ? ` ${params.name}` : ""} [${toolUseId}]`);
      this.socket.write(encode({ method, params, tool_use_id: toolUseId }));
    });
  }

  /** Stops waiting for a request (its answer is dropped) and tells the extension to stop it. → its pending entry, or null. */
  cancel(toolUseId) {
    const waiting = this.pending.get(toolUseId);
    if (!waiting) return null;
    this.pending.delete(toolUseId);
    clearTimeout(waiting.timer);
    this.log(`electron→host cancel_tool [${toolUseId}]`);
    if (!this.closed) { try { this.socket.write(encode({ method: "cancel_tool", params: {}, tool_use_id: toolUseId })); } catch {} }
    return waiting;
  }

  getStatus(options) { return this.request("get_status", {}, options); }
  /** options.allowedHosts: the sites the call may act on (the extension's sites.js); omitted, it isn't limited.
   * options.writeHosts: the sites a javascript_tool write: true may run on in this call; omitted, none. */
  executeTool(name, args = {}, options = {}) {
    const { allowedHosts, writeHosts, ...rest } = options;
    return this.request("execute_tool", { name, args, ...(Array.isArray(allowedHosts) ? { allowedHosts } : {}), ...(Array.isArray(writeHosts) ? { writeHosts } : {}) }, rest);
  }
  close() { this.socket.end(); }
}

module.exports = { ChromeBridgeClient, BridgeError, listSockets };
