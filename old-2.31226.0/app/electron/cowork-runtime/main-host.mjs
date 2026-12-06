import { EventEmitter } from 'node:events';

// The deadline of a call whose caller gave none: the worker host's 30 s (worker-host.mjs request). A launch may first
// have to provision and boot the VM, whose own steps allow 60 s (start) + 60 s (guest connection) + 30 s (SDK install)
// once the image is copied (runtime-worker.mjs boot); its default stays clear of the sum, so the step's own error wins.
export function coworkRequestTimeout(method, timeoutMs) {
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) return timeoutMs;
  return ['open', 'boot'].includes(method) ? 300_000 : 30_000;
}

// Virtualization.framework work in the supplied Swift addon uses DispatchQueue.main.
// Electron utility processes do not pump that queue; the official app hosts it in
// its main process. Preserve the same lazy request/event contract for sessions.
export class CoworkMainHost extends EventEmitter {
  constructor({ load = () => import('./runtime-worker.mjs') } = {}) {
    super(); this.load = load; this.runtime = null; this.stopping = null; this.closed = false;
  }
  async request(method, params = {}, timeoutMs) {
    if (this.closed) throw new Error('Cowork runtime stopped.');
    if (!this.runtime && !['open', 'boot'].includes(method)) throw new Error('Cowork runtime is not running.');
    if (!this.runtime) this.runtime = this.load().then(({ createCoworkRuntime }) =>
      createCoworkRuntime(event => this.emit('event', event)));
    const call = this.runtime.then(runtime => runtime.dispatch(method, params));
    let timer;
    const expired = new Promise((_, reject) => {
      timer = setTimeout(() => {
        // The worker host kills its child here; a call in this process cannot be killed and is left to end by itself
        // (what it answers later is dropped). A launch is the one call that would leave something behind, so it is
        // cancelled the runtime's own way: close drops its turn generation, the launch stops at its next step with
        // "Cowork launch cancelled." and a guest process it already started is retired.
        if (method === 'open') void this.runtime.then(runtime => runtime.dispatch('close', { sessionId: params.sessionId, turnId: params.turnId })).catch(() => {});
        reject(new Error(`Cowork ${method} timed out.`));
      }, coworkRequestTimeout(method, timeoutMs));
    });
    try { return await Promise.race([call, expired]); }
    catch (error) { throw error instanceof Error ? error : new Error(String(error)); }
    finally { clearTimeout(timer); }
  }
  stop() {
    if (this.stopping) return this.stopping;
    this.closed = true;
    this.stopping = (async () => { if (this.runtime) await (await this.runtime).dispatch('stop', {}); })();
    return this.stopping;
  }
}
