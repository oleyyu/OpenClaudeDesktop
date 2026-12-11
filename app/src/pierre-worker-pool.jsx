import React, { useCallback, useEffect, useMemo } from "react";
import { useCodeThemes } from "./code-theme-store.mjs";
import { t as WorkerPoolContextV4 } from "./generated/cds-core/c4c0784b6.mjs";
import { o as LazyWorkerContextV4 } from "./generated/cds-core/ca7b95e24.mjs";
import { a as customExtensionsVersionV4, i as customExtensionMapV4 } from "./generated/cds-core/c41eb0199.mjs";
import * as legacyWorkerPoolCtx from "./generated/transcript-rows/rows-c4c0784b6-CCx7qaGJ.mjs";
import * as legacyLazyWorkerCtx from "./generated/transcript-rows/rows-c26fb8b6b-B7Friu61.mjs";

const WorkerPoolContextV3 = legacyWorkerPoolCtx.t;
const LazyWorkerContextV3 = legacyLazyWorkerCtx.Me;
import {
  DEFAULT_PIERRE_THEME,
  DEFAULT_RENDER_OPTIONS,
  areDiffRenderOptionsEqual,
  areDiffsEqual,
  areFileRenderOptionsEqual,
  areFilesEqual,
  areThemesEqual,
  createSyncThemeShellHighlighter,
  extractThemeNames,
  getCachedPierreLanguage,
  getCachedPierreTheme,
  getFiletypeFromFileName,
  isPlainTextDiff,
  isPlainTextFile,
  renderDiffAST,
  renderFileAST,
  resolvePierreLanguage,
  resolvePierreThemes,
} from "./pierre-diffs-worker.mjs";

export const IDLE_REAP_MS = 60_000;
export const DEFAULT_AST_LRU_CACHE_SIZE = 512;
const DEFAULT_WORKER_INIT_TIMEOUT_MS = 10_000;
const IGNORE_RESPONSE = Symbol("IGNORE_RESPONSE");

const NEWER = Symbol("newer");
const OLDER = Symbol("older");

class LRUEntry {
  constructor(key, value) {
    this.key = key;
    this.value = value;
    this[NEWER] = undefined;
    this[OLDER] = undefined;
  }
}

export class LRUMap {
  constructor(limit = DEFAULT_AST_LRU_CACHE_SIZE) {
    this.size = 0;
    this.limit = typeof limit === "number" && limit > 0 ? limit : DEFAULT_AST_LRU_CACHE_SIZE;
    this.oldest = undefined;
    this.newest = undefined;
    this._keymap = new Map();
  }

  _markEntryAsUsed(entry) {
    if (entry === this.newest) return;
    if (entry[NEWER]) {
      if (entry === this.oldest) this.oldest = entry[NEWER];
      entry[NEWER][OLDER] = entry[OLDER];
    }
    if (entry[OLDER]) {
      entry[OLDER][NEWER] = entry[NEWER];
    }
    entry[NEWER] = undefined;
    entry[OLDER] = this.newest;
    if (this.newest) this.newest[NEWER] = entry;
    this.newest = entry;
  }

  get(key) {
    const entry = this._keymap.get(key);
    if (!entry) return undefined;
    this._markEntryAsUsed(entry);
    return entry.value;
  }

  find(key) {
    return this._keymap.get(key)?.value;
  }

  has(key) {
    return this._keymap.has(key);
  }

  set(key, value) {
    let entry = this._keymap.get(key);
    if (entry) {
      entry.value = value;
      this._markEntryAsUsed(entry);
      return this;
    }
    entry = new LRUEntry(key, value);
    this._keymap.set(key, entry);
    if (this.newest) {
      this.newest[NEWER] = entry;
      entry[OLDER] = this.newest;
    } else {
      this.oldest = entry;
    }
    this.newest = entry;
    this.size += 1;
    if (this.size > this.limit) this.shift();
    return this;
  }

  shift() {
    const entry = this.oldest;
    if (!entry) return undefined;
    if (this.oldest[NEWER]) {
      this.oldest = this.oldest[NEWER];
      this.oldest[OLDER] = undefined;
    } else {
      this.oldest = undefined;
      this.newest = undefined;
    }
    entry[NEWER] = undefined;
    entry[OLDER] = undefined;
    this._keymap.delete(entry.key);
    this.size -= 1;
    return [entry.key, entry.value];
  }

  delete(key) {
    const entry = this._keymap.get(key);
    if (!entry) return undefined;
    this._keymap.delete(entry.key);
    if (entry[NEWER] && entry[OLDER]) {
      entry[OLDER][NEWER] = entry[NEWER];
      entry[NEWER][OLDER] = entry[OLDER];
    } else if (entry[NEWER]) {
      entry[NEWER][OLDER] = undefined;
      this.oldest = entry[NEWER];
    } else if (entry[OLDER]) {
      entry[OLDER][NEWER] = undefined;
      this.newest = entry[OLDER];
    } else {
      this.oldest = undefined;
      this.newest = undefined;
    }
    entry[NEWER] = undefined;
    entry[OLDER] = undefined;
    this.size -= 1;
    return entry.value;
  }

  clear() {
    this.oldest = undefined;
    this.newest = undefined;
    this.size = 0;
    this._keymap.clear();
  }

  *entries() {
    let cur = this.oldest;
    while (cur) {
      yield [cur.key, cur.value];
      cur = cur[NEWER];
    }
  }

  *keys() {
    let cur = this.oldest;
    while (cur) {
      yield cur.key;
      cur = cur[NEWER];
    }
  }

  *values() {
    let cur = this.oldest;
    while (cur) {
      yield cur.value;
      cur = cur[NEWER];
    }
  }

  [Symbol.iterator]() {
    return this.entries();
  }

  forEach(fn, thisArg = this) {
    let cur = this.oldest;
    while (cur) {
      fn.call(thisArg, cur.value, cur.key, this);
      cur = cur[NEWER];
    }
  }
}

class WorkerPoolTerminatedError extends Error {
  constructor() {
    super("WorkerPoolManager: operation canceled because the pool terminated");
    this.name = "WorkerPoolTerminatedError";
  }
}

class WorkerPoolTaskCanceledError extends Error {
  constructor() {
    super("WorkerPoolManager: operation canceled before the task completed");
    this.name = "WorkerPoolTaskCanceledError";
  }
}

function isRenderTask(task) {
  return task?.type === "file" || task?.type === "diff";
}

function extractTaskLanguages(task) {
  if (task.type === "initialize" || task.type === "set-render-options") return [];
  const langs = new Set();
  if (task.type === "file") {
    langs.add(task.request.file.lang ?? getFiletypeFromFileName(task.request.file.name ?? ""));
  } else if (task.type === "diff") {
    langs.add(task.request.diff.lang ?? getFiletypeFromFileName(task.request.diff.name ?? ""));
    langs.add(task.request.diff.lang ?? getFiletypeFromFileName(task.request.diff.prevName ?? "-"));
  }
  langs.delete("text");
  langs.delete("ansi");
  return [...langs];
}

function normalizeError(err) {
  if (err instanceof Error) return err;
  if (err && typeof err === "object") {
    if ("error" in err && err.error instanceof Error) return err.error;
    if ("message" in err && typeof err.message === "string") return new Error(err.message);
  }
  return new Error(String(err));
}

function defaultDiffsWorkerFactory() {
  return new Worker(new URL("./pierre-diffs-worker.mjs", import.meta.url), {
    type: "module",
    name: "pierre-diffs",
  });
}

export class LazyPierreWorkerPoolManager {
  constructor(poolOptions = {}, highlighterOptions = {}) {
    const customFactory = typeof poolOptions.workerFactory === "function" ? poolOptions.workerFactory : null;
    this.hasWorkerSupport = customFactory
      ? poolOptions.workerSupported !== false
      : typeof globalThis.Worker === "function";

    // Strictly single worker thread (poolSize === 1, NEVER 8 workers).
    this.poolSize = 1;
    this.idleReapMs =
      Number.isFinite(poolOptions.idleReapMs) && poolOptions.idleReapMs >= 0
        ? poolOptions.idleReapMs
        : IDLE_REAP_MS;
    this.setTimer = poolOptions.setTimer ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
    this.clearTimer = poolOptions.clearTimer ?? ((id) => globalThis.clearTimeout(id));

    const cacheLimit = Math.max(100, poolOptions.totalASTLRUCacheSize ?? DEFAULT_AST_LRU_CACHE_SIZE);
    this.options = {
      ...poolOptions,
      poolSize: 1,
      totalASTLRUCacheSize: cacheLimit,
      workerFactory: customFactory ?? defaultDiffsWorkerFactory,
    };

    const {
      theme = DEFAULT_PIERRE_THEME,
      useTokenTransformer = DEFAULT_RENDER_OPTIONS.useTokenTransformer,
      lineDiffType = DEFAULT_RENDER_OPTIONS.lineDiffType,
      maxLineDiffLength = DEFAULT_RENDER_OPTIONS.maxLineDiffLength,
      tokenizeMaxLineLength = DEFAULT_RENDER_OPTIONS.tokenizeMaxLineLength,
      preferredHighlighter = "shiki-js",
    } = highlighterOptions;

    this.preferredHighlighter = preferredHighlighter;
    this.renderOptions = {
      theme,
      useTokenTransformer,
      lineDiffType,
      maxLineDiffLength,
      tokenizeMaxLineLength,
    };
    this.renderOptionsRequestVersion = 0;
    this.renderOptionsVersion = 0;

    // Cross-instance LRU AST caches retained in main-thread memory across 60s worker idle reaps.
    this.fileCache = new LRUMap(cacheLimit);
    this.diffCache = new LRUMap(cacheLimit);

    // Lightweight zero-grammar main-thread theme shell for synchronous getPlainFileAST / getPlainDiffAST.
    this.highlighter = undefined;
    this.mainLoadedThemes = new Set();

    // Zero eager warmup: 0 workers spawned until the first cache-miss highlight request.
    this.initialized = false;
    this.workerInitPromise = null;
    this.workers = [];
    this.workerSpawnCount = 0;
    this.workerMessageCount = 0;
    this.idleReapCount = 0;
    this._idleTimer = undefined;

    this.queuedTasks = [];
    this.queuedTaskByInstance = new Map();
    this.taskByHighlightKey = new Map();
    this.activeTaskById = new Map();
    this.activeRequestByInstance = new Map();
    this.nextRequestId = 0;
    this.themeSubscribers = new Set();
    this.statSubscribers = new Set();
    this.workersFailed = false;
    this.terminated = false;
    this.lifecycleGeneration = 0;
    this._queuedDrain = undefined;
    this._queuedBroadcast = undefined;
  }

  isWorkingPool() {
    return this.hasWorkerSupport && !this.workersFailed && !this.terminated;
  }

  isInitialized() {
    return this.initialized === true && this.workers.length > 0 && this.workers[0].initialized === true;
  }

  getPreferredHighlighter() {
    return this.preferredHighlighter;
  }

  getFileRenderOptions() {
    const { tokenizeMaxLineLength, theme, useTokenTransformer } = this.renderOptions;
    return { theme, useTokenTransformer, tokenizeMaxLineLength };
  }

  getDiffRenderOptions() {
    return { ...this.renderOptions };
  }

  getFileResultCache(file) {
    return file?.cacheKey == null ? undefined : this.fileCache.get(file.cacheKey);
  }

  getDiffResultCache(diff) {
    return diff?.cacheKey == null ? undefined : this.diffCache.get(diff.cacheKey);
  }

  inspectCaches() {
    return { fileCache: this.fileCache, diffCache: this.diffCache };
  }

  evictFileFromCache(cacheKey) {
    try {
      return this.fileCache.delete(cacheKey) !== undefined;
    } finally {
      this.queueBroadcastStateChanges();
    }
  }

  evictDiffFromCache(cacheKey) {
    try {
      return this.diffCache.delete(cacheKey) !== undefined;
    } finally {
      this.queueBroadcastStateChanges();
    }
  }

  noteLazyActivation() {
    if (!this.isWorkingPool()) return;
    // Pre-warm theme objects in main-thread memory without spawning a Worker thread,
    // so cached AST hits and plain-text placeholders remain 0-worker operations.
    const names = extractThemeNames(this.renderOptions.theme);
    if (names.some((name) => !getCachedPierreTheme(name))) {
      resolvePierreThemes(names)
        .then((themes) => this._attachMainThemes(themes))
        .catch(() => {});
    }
  }

  _attachMainThemes(themes) {
    if (!themes || themes.length === 0) return;
    this.highlighter ??= createSyncThemeShellHighlighter([]);
    for (const theme of themes) {
      if (theme?.name && !this.mainLoadedThemes.has(theme.name)) {
        this.highlighter.loadThemeSync(structuredClone(theme));
        this.mainLoadedThemes.add(theme.name);
      }
    }
  }

  _ensureSyncMainHighlighter() {
    const names = extractThemeNames(this.renderOptions.theme);
    const cached = [];
    for (const name of names) {
      const theme = getCachedPierreTheme(name);
      if (!theme) return undefined;
      cached.push(theme);
    }
    this._attachMainThemes(cached);
    return this.highlighter;
  }

  _clearIdleTimer() {
    if (this._idleTimer !== undefined) {
      this.clearTimer(this._idleTimer);
      this._idleTimer = undefined;
    }
  }

  _scheduleIdleReapIfIdle() {
    this._clearIdleTimer();
    if (
      this.terminated ||
      this.workers.length === 0 ||
      this.workerInitPromise !== null ||
      this.activeTaskById.size > 0 ||
      this.queuedTasks.length > 0
    ) {
      return;
    }
    this._idleTimer = this.setTimer(() => {
      this._idleTimer = undefined;
      this.reapIdleWorkers();
    }, this.idleReapMs);
  }

  reapIdleWorkers({ force = false } = {}) {
    this._clearIdleTimer();
    const hasWorkOrWorkers =
      this.workers.length > 0 ||
      this.workerInitPromise !== null ||
      this.activeTaskById.size > 0 ||
      this.queuedTasks.length > 0;
    if (!hasWorkOrWorkers) return false;
    if (!force && (this.activeTaskById.size > 0 || this.queuedTasks.length > 0 || this.workerInitPromise !== null)) {
      return false;
    }
    if (force) {
      if (this.workerInitPromise !== null) {
        this.lifecycleGeneration += 1;
      }
      for (const task of [...this.activeTaskById.values()]) {
        if (isRenderTask(task)) {
          this.removeActiveTask(task);
        } else {
          task.reject?.(new WorkerPoolTaskCanceledError());
          this.activeTaskById.delete(task.id);
        }
      }
      this.activeRequestByInstance.clear();
      for (const task of [...this.queuedTasks]) {
        this.removeQueuedTask(task);
      }
    }
    const hadWorkers = this.workers.length > 0;
    this.terminateWorkers();
    this.initialized = false;
    this.workerInitPromise = null;
    if (hadWorkers) {
      this.idleReapCount += 1;
    }
    this.queueBroadcastStateChanges();
    return true;
  }

  async setRenderOptions({
    theme = this.renderOptions.theme ?? DEFAULT_PIERRE_THEME,
    useTokenTransformer = this.renderOptions.useTokenTransformer ?? false,
    lineDiffType = this.renderOptions.lineDiffType ?? "word-alt",
    maxLineDiffLength = this.renderOptions.maxLineDiffLength ?? 1000,
    tokenizeMaxLineLength = this.renderOptions.tokenizeMaxLineLength ?? 1000,
  } = {}) {
    const { lifecycleGeneration } = this;
    const reqVersion = ++this.renderOptionsRequestVersion;
    const isCurrent = () => this.isCurrentLifecycle(lifecycleGeneration) && this.renderOptionsRequestVersion === reqVersion;

    const nextOptions = {
      theme,
      useTokenTransformer,
      lineDiffType,
      maxLineDiffLength,
      tokenizeMaxLineLength,
    };
    if (areDiffRenderOptionsEqual(nextOptions, this.renderOptions)) return;

    const themeChanged = !areThemesEqual(nextOptions.theme, this.renderOptions.theme);
    let resolvedThemes = [];
    if (themeChanged) {
      resolvedThemes = await resolvePierreThemes(extractThemeNames(theme));
      if (!isCurrent()) return;
      this._attachMainThemes(resolvedThemes);
    }

    this.renderOptions = nextOptions;
    this.renderOptionsVersion += 1;
    this.diffCache.clear();
    this.fileCache.clear();
    this.invalidateRenderTasks();

    let workerSyncPromise = Promise.resolve();
    if (this.workerInitPromise) {
      await this.workerInitPromise.catch(() => {});
    }
    if (isCurrent() && this.workers.length > 0 && !this.workersFailed) {
      workerSyncPromise = this._setRenderOptionsOnLiveWorkers(nextOptions, resolvedThemes);
    }

    for (const subscriber of this.themeSubscribers) {
      try {
        subscriber.onThemeChange?.();
      } catch {
        // subscriber error
      }
    }
    this.queueBroadcastStateChanges();
    await workerSyncPromise;
  }

  async _setRenderOptionsOnLiveWorkers(renderOptions, resolvedThemes) {
    const promises = [];
    for (const managed of this.workers) {
      if (!managed.initialized) continue;
      promises.push(
        new Promise((resolve, reject) => {
          const id = this.generateRequestId();
          const task = {
            type: "set-render-options",
            id,
            request: {
              type: "set-render-options",
              id,
              renderOptions,
              resolvedThemes,
            },
            resolve,
            reject,
            requestStart: Date.now(),
          };
          this.activeTaskById.set(id, task);
          managed.pendingSetupRequestId = id;
          this._clearIdleTimer();
          this.workerMessageCount += 1;
          managed.worker.postMessage(task.request);
        }),
      );
    }
    if (promises.length > 0) await Promise.all(promises);
  }

  subscribeToThemeChanges(subscriber) {
    this.themeSubscribers.add(subscriber);
    this.queueBroadcastStateChanges();
    return () => {
      this.unsubscribeToThemeChanges(subscriber);
      this.queueBroadcastStateChanges();
    };
  }

  unsubscribeToThemeChanges(subscriber) {
    this.themeSubscribers.delete(subscriber);
    this.queueBroadcastStateChanges();
  }

  subscribeToStatChanges(subscriber) {
    this.statSubscribers.add(subscriber);
    subscriber(this.getStats());
    return () => {
      this.statSubscribers.delete(subscriber);
    };
  }

  queueBroadcastStateChanges() {
    if (this._queuedBroadcast != null) return;
    if (typeof globalThis.requestAnimationFrame === "function") {
      this._queuedBroadcast = globalThis.requestAnimationFrame(this._broadcastStateChanges);
    } else {
      this._queuedBroadcast = Promise.resolve().then(this._broadcastStateChanges);
    }
  }

  _broadcastStateChanges = () => {
    if (typeof this._queuedBroadcast === "number" && typeof globalThis.cancelAnimationFrame === "function") {
      globalThis.cancelAnimationFrame(this._queuedBroadcast);
    }
    this._queuedBroadcast = undefined;
    const stats = this.getStats();
    for (const subscriber of this.statSubscribers) {
      try {
        subscriber(stats);
      } catch {
        // subscriber error
      }
    }
  };

  cleanUpTasks(instance) {
    this.detachInstanceFromQueuedTasks(instance);
    const activeId = this.activeRequestByInstance.get(instance);
    if (activeId != null) {
      const task = this.activeTaskById.get(activeId);
      if (isRenderTask(task)) {
        this.detachInstanceFromRenderTask(task, instance);
        if (!task.primeCache && task.instances.size === 0) {
          this.removeActiveTask(task);
        }
      } else {
        this.activeTaskById.delete(activeId);
      }
    }
    this.activeRequestByInstance.delete(instance);
    this._scheduleIdleReapIfIdle();
    this.queueBroadcastStateChanges();
  }

  async initialize(initialLangs = []) {
    if (!this.hasWorkerSupport || this.terminated) return;
    if (this.isInitialized()) return;
    if (this.workerInitPromise) return this.workerInitPromise;

    this._clearIdleTimer();
    const { lifecycleGeneration } = this;
    const promise = (async () => {
      try {
        const themeNames = extractThemeNames(this.renderOptions.theme);
        const resolvedThemes = await resolvePierreThemes(themeNames);
        if (!this.isCurrentLifecycle(lifecycleGeneration)) return;
        this._attachMainThemes(resolvedThemes);

        const resolvedLanguages = (
          await Promise.all(
            initialLangs
              .filter((lang) => lang && lang !== "text" && lang !== "ansi")
              .map((lang) => resolvePierreLanguage(lang)),
          )
        ).filter(Boolean);
        if (!this.isCurrentLifecycle(lifecycleGeneration)) return;

        await this._spawnSingleWorker(resolvedThemes, resolvedLanguages);
        if (!this.isCurrentLifecycle(lifecycleGeneration)) {
          this.terminateWorkers();
          return;
        }
        this.initialized = true;
        if (this.workerInitPromise === promise) this.workerInitPromise = null;
        this.drainQueue();
        this._scheduleIdleReapIfIdle();
        this.queueBroadcastStateChanges();
      } catch (error) {
        if (this.workerInitPromise === promise) this.workerInitPromise = null;
        if (
          error instanceof WorkerPoolTerminatedError ||
          error instanceof WorkerPoolTaskCanceledError ||
          !this.isCurrentLifecycle(lifecycleGeneration)
        ) {
          return;
        }
        this.initialized = false;
        this.workersFailed = true;
        const normalized = normalizeError(error);
        // Instances whose highlight was waiting on this worker: they are holding the
        // plain-text AST from getPlainFileAST/getPlainDiffAST and must be told, or they
        // stay uncoloured forever (D-01).
        const strandedInstances = new Set();
        for (const task of [...this.activeTaskById.values(), ...this.queuedTasks]) {
          if (isRenderTask(task)) for (const instance of task.instances ?? []) strandedInstances.add(instance);
        }
        for (const task of [...this.activeTaskById.values()]) {
          if (isRenderTask(task)) {
            this.rejectRenderTaskCallbacks(task, normalized);
            this.clearInstanceRequests(task);
            this.clearHighlightKey(task);
            this.activeTaskById.delete(task.id);
          } else {
            task.reject?.(normalized);
            this.activeTaskById.delete(task.id);
          }
        }
        this.activeRequestByInstance.clear();
        for (const task of [...this.queuedTasks]) {
          this.rejectRenderTaskCallbacks(task, normalized);
          this.clearQueuedInstanceRequests(task);
          this.clearHighlightKey(task);
        }
        this.queuedTasks.length = 0;
        this.terminateWorkers();
        this._fallBackToMainThread(strandedInstances, normalized);
        this.queueBroadcastStateChanges();
        throw error;
      }
    })();

    this.workerInitPromise = promise;
    this.queueBroadcastStateChanges();
    return promise;
  }

  // The pool is no longer working (isWorkingPool() === false): report the failure to every
  // stranded instance, then re-render theme subscribers so their renderers take the
  // main-thread highlighter path instead of the dead worker path.
  _fallBackToMainThread(strandedInstances, error) {
    for (const instance of strandedInstances) {
      try {
        instance.onHighlightError?.(error);
      } catch {
        // instance error handler
      }
    }
    for (const subscriber of [...this.themeSubscribers]) {
      try {
        subscriber.onThemeChange?.();
      } catch {
        // subscriber error
      }
    }
  }

  async _spawnSingleWorker(resolvedThemes, resolvedLanguages) {
    this.workersFailed = false;
    if (this.workers.length > 0) this.terminateWorkers();

    const worker = this.options.workerFactory();
    this.workerSpawnCount += 1;

    const extVersion = customExtensionsVersionV4;
    const extMap = extVersion > 0 ? Object.fromEntries(customExtensionMapV4) : undefined;

    const managed = {
      worker,
      requestId: undefined,
      pendingSetupRequestId: undefined,
      initialized: false,
      langs: new Set(["text", ...resolvedLanguages.map((entry) => entry.name)]),
      customExtensionsVersion: extMap ? extVersion : 0,
    };

    worker.addEventListener("message", (event) => {
      const payload = event && "data" in event ? event.data : event;
      this.handleWorkerMessage(managed, payload);
    });
    worker.addEventListener("error", (event) => {
      this.handleWorkerError(managed, event);
    });
    this.workers.push(managed);

    const timeoutMs = this.options.workerInitializationTimeout ?? DEFAULT_WORKER_INIT_TIMEOUT_MS;
    let timeoutHandle;

    const initTaskPromise = new Promise((resolve, reject) => {
      const id = this.generateRequestId();
      const task = {
        type: "initialize",
        id,
        request: {
          type: "initialize",
          id,
          renderOptions: this.renderOptions,
          preferredHighlighter: this.preferredHighlighter,
          resolvedThemes,
          resolvedLanguages,
          ...(extMap ? { customExtensionsVersion: extVersion, customExtensionMap: extMap } : {}),
        },
        resolve: () => {
          managed.initialized = true;
          resolve();
        },
        reject,
        requestStart: Date.now(),
      };
      managed.pendingSetupRequestId = id;
      this.activeTaskById.set(id, task);
      this.executeTask(managed, task);
    });

    try {
      await Promise.race([
        initTaskPromise,
        new Promise((_, reject) => {
          timeoutHandle = this.setTimer(() => {
            reject(new Error(`WorkerPoolManager: worker initialization timed out after ${timeoutMs}ms`));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timeoutHandle !== undefined) this.clearTimer(timeoutHandle);
    }
  }

  handleWorkerError(managed, event) {
    const { onWorkerError } = this.options;
    if (typeof onWorkerError === "function") {
      try {
        onWorkerError(event, managed.worker);
      } catch {
        // ignore handler error
      }
    }
    const { pendingSetupRequestId, requestId } = managed;
    const activeId = pendingSetupRequestId ?? requestId;
    if (activeId == null) return;
    const task = this.activeTaskById.get(activeId);
    const err = normalizeError(event?.error ?? event?.message ?? "Worker error");
    if (task) {
      if ("reject" in task && typeof task.reject === "function") {
        task.reject(err);
      } else if (isRenderTask(task)) {
        this.notifyHighlightError(task, err);
        this.rejectRenderTaskCallbacks(task, err);
      }
      this.cleanWorkerAndTask(managed, task);
    }
  }

  queueInitialization(langs) {
    this.initialize(langs).catch(() => {});
  }

  drainQueue = () => {
    this._queuedDrain = undefined;
    if (!this.isInitialized() || this.queuedTasks.length === 0) {
      this._scheduleIdleReapIfIdle();
      return;
    }
    for (let i = 0; i < this.queuedTasks.length; ) {
      const task = this.queuedTasks[i];
      if (this.hasActiveRequest(task)) {
        i += 1;
        continue;
      }
      const taskLangs = extractTaskLanguages(task);
      const worker = this.getAvailableWorker(taskLangs);
      if (!worker) break;
      this.queuedTasks.splice(i, 1);
      this._clearIdleTimer();
      this.assignWorkerToTask(task, worker);
      this.resolveLanguagesAndExecuteTask(worker, task, taskLangs);
    }
    this.queueBroadcastStateChanges();
  };

  highlightFileAST(instance, file) {
    if (!file || isPlainTextFile(file)) return;
    const cached = this.getFileResultCache(file);
    if (cached != null && areFileRenderOptionsEqual(cached.options, this.getFileRenderOptions())) {
      if (instance?.renderCache?.highlighted !== true) {
        instance?.onHighlightSuccess?.(file, cached.result, cached.options);
      }
      return;
    }
    if (this.hasMatchingFileInstanceTask(instance, file)) return;
    this.submitTask(instance, { type: "file", file });
  }

  primeFileHighlightCache(file) {
    if (!this.isWorkingPool()) {
      return Promise.reject(new Error("WorkerPoolManager.primeFileHighlightCache: worker pool is not working"));
    }
    const task = this.getOrCreateFileHighlightCacheTask(file);
    return task == null ? Promise.resolve() : this.createRenderTaskCallbacks(task);
  }

  getOrCreateFileHighlightCacheTask(file) {
    if (!file || file.cacheKey == null) return undefined;
    const cached = this.getFileResultCache(file);
    const highlightKey = this.getFileHighlightKey(file);
    if (
      highlightKey == null ||
      isPlainTextFile(file) ||
      (cached != null && areFileRenderOptionsEqual(cached.options, this.getFileRenderOptions()))
    ) {
      return undefined;
    }
    const existing = this.getTaskByHighlightKey(highlightKey);
    if (existing != null) {
      existing.primeCache = true;
      return existing.type === "file" ? existing : undefined;
    }
    const created = this.submitCacheTask({ type: "file", file }, highlightKey);
    return created.type === "file" ? created : undefined;
  }

  getPlainFileAST(file, startingLine, totalLines, lines) {
    const syncHighlighter = this._ensureSyncMainHighlighter();
    if (!syncHighlighter) {
      this.noteLazyActivation();
      return undefined;
    }
    return renderFileAST(file, syncHighlighter, this.renderOptions, {
      forcePlainText: true,
      startingLine,
      totalLines,
      lines,
    });
  }

  highlightDiffAST(instance, diff) {
    if (!diff || isPlainTextDiff(diff)) return;
    const cached = this.getDiffResultCache(diff);
    if (cached != null && areDiffRenderOptionsEqual(cached.options, this.getDiffRenderOptions())) {
      if (instance?.renderCache?.highlighted !== true) {
        instance?.onHighlightSuccess?.(diff, cached.result, cached.options);
      }
      return;
    }
    if (this.hasMatchingDiffInstanceTask(instance, diff)) return;
    this.submitTask(instance, { type: "diff", diff });
  }

  primeDiffHighlightCache(diff) {
    if (!this.isWorkingPool()) {
      return Promise.reject(new Error("WorkerPoolManager.primeDiffHighlightCache: worker pool is not working"));
    }
    const task = this.getOrCreateDiffHighlightCacheTask(diff);
    return task == null ? Promise.resolve() : this.createRenderTaskCallbacks(task);
  }

  getOrCreateDiffHighlightCacheTask(diff) {
    if (!diff || diff.cacheKey == null) return undefined;
    const cached = this.getDiffResultCache(diff);
    const highlightKey = this.getDiffHighlightKey(diff);
    if (
      highlightKey == null ||
      isPlainTextDiff(diff) ||
      (cached != null && areDiffRenderOptionsEqual(cached.options, this.getDiffRenderOptions()))
    ) {
      return undefined;
    }
    const existing = this.getTaskByHighlightKey(highlightKey);
    if (existing != null) {
      existing.primeCache = true;
      return existing.type === "diff" ? existing : undefined;
    }
    const created = this.submitCacheTask({ type: "diff", diff }, highlightKey);
    return created.type === "diff" ? created : undefined;
  }

  getPlainDiffAST(diff, startingLine, totalLines, expandedHunks, collapsedContextThreshold) {
    const syncHighlighter = this._ensureSyncMainHighlighter();
    if (!syncHighlighter) {
      this.noteLazyActivation();
      return undefined;
    }
    return renderDiffAST(diff, syncHighlighter, this.renderOptions, {
      forcePlainText: true,
      startingLine,
      totalLines,
      expandedHunks,
      collapsedContextThreshold,
    });
  }

  terminate() {
    this._clearIdleTimer();
    this.terminated = true;
    this.lifecycleGeneration += 1;
    const termErr = new WorkerPoolTerminatedError();
    this.cancelActiveWorkerTasks(termErr);
    this.terminateWorkers();
    for (const task of this.queuedTasks) {
      this.rejectRenderTaskCallbacks(task, termErr);
    }
    this.fileCache.clear();
    this.diffCache.clear();
    this.activeRequestByInstance.clear();
    this.queuedTasks.length = 0;
    this.queuedTaskByInstance.clear();
    this.taskByHighlightKey.clear();
    this.activeTaskById.clear();
    this.highlighter?.dispose?.();
    this.highlighter = undefined;
    this.mainLoadedThemes.clear();
    this.initialized = false;
    this.workerInitPromise = null;
    this.workersFailed = false;
    this.queueBroadcastStateChanges();
  }

  isCurrentLifecycle(gen) {
    return this.lifecycleGeneration === gen;
  }

  cancelActiveWorkerTasks(error = new WorkerPoolTerminatedError()) {
    for (const task of this.activeTaskById.values()) {
      if ("reject" in task && typeof task.reject === "function") {
        task.reject(error);
      } else if (isRenderTask(task)) {
        this.rejectRenderTaskCallbacks(task, error);
      }
    }
  }

  terminateWorkers() {
    for (const managed of this.workers) {
      try {
        managed.worker.terminate();
      } catch {
        // already terminated
      }
    }
    this.workers.length = 0;
  }

  getStats() {
    return {
      managerState: this.workerInitPromise
        ? "initializing"
        : this.isInitialized()
          ? "initialized"
          : "waiting",
      poolSize: this.poolSize,
      totalWorkers: this.workers.length,
      workerSpawnCount: this.workerSpawnCount,
      workerMessageCount: this.workerMessageCount,
      idleReapCount: this.idleReapCount,
      workersFailed: this.workersFailed,
      busyWorkers: this.workers.filter((w) => w.requestId != null || w.pendingSetupRequestId != null).length,
      queuedTasks: this.queuedTasks.length,
      activeTasks: this.activeTaskById.size,
      themeSubscribers: this.themeSubscribers.size,
      fileCacheSize: this.fileCache.size,
      diffCacheSize: this.diffCache.size,
    };
  }

  submitTask(instance, payload) {
    if (!this.isWorkingPool()) return;
    this._clearIdleTimer();
    if (!this.isInitialized() && !this.workerInitPromise) {
      this.queueInitialization();
    }
    const highlightKey = this.getHighlightKeyForRequest(payload);
    const existing = highlightKey == null ? undefined : this.getTaskByHighlightKey(highlightKey);
    if (existing != null) {
      this.detachInstanceFromQueuedTasks(instance, existing);
      this.addInstanceToTask(existing, instance);
      this.queueBroadcastStateChanges();
      return;
    }
    this.detachInstanceFromQueuedTasks(instance);
    const id = this.generateRequestId();
    const task = {
      type: payload.type,
      id,
      request: { ...payload, id },
      instances: new Set(instance ? [instance] : []),
      primeCache: false,
      highlightKey,
      callbacks: new Set(),
      renderOptionsVersion: this.renderOptionsVersion,
      requestStart: Date.now(),
    };
    this.enqueueRenderTask(task, instance);
  }

  submitCacheTask(payload, highlightKey) {
    this._clearIdleTimer();
    if (!this.isInitialized() && !this.workerInitPromise) {
      this.queueInitialization();
    }
    const id = this.generateRequestId();
    const task = {
      type: payload.type,
      id,
      request: { ...payload, id },
      instances: new Set(),
      primeCache: true,
      highlightKey,
      callbacks: new Set(),
      renderOptionsVersion: this.renderOptionsVersion,
      requestStart: Date.now(),
    };
    this.enqueueRenderTask(task);
    return task;
  }

  enqueueRenderTask(task, instance) {
    this.queuedTasks.push(task);
    if (instance != null) this.queuedTaskByInstance.set(instance, task);
    if (task.highlightKey != null) this.taskByHighlightKey.set(task.highlightKey, task);
    this.queueDrain();
  }

  async resolveLanguagesAndExecuteTask(managed, task, langs) {
    try {
      const missing = langs.filter((lang) => !managed.langs.has(lang));
      if (missing.length > 0) {
        const resolved = [];
        for (const lang of missing) {
          const cached = getCachedPierreLanguage(lang);
          const entry = cached ?? (await resolvePierreLanguage(lang));
          if (entry) resolved.push(entry);
        }
        if (resolved.length > 0) {
          task.request.resolvedLanguages = resolved;
        }
      }
      if (!this.activeTaskById.has(task.id)) {
        if (managed.requestId === task.id) {
          this.cleanWorkerAndTask(managed, task);
          this.queueBroadcastStateChanges();
          if (this.queuedTasks.length > 0) this.queueDrain();
          else this._scheduleIdleReapIfIdle();
        }
        return;
      }
      this.executeTask(managed, task);
    } catch (error) {
      this.rejectRenderTaskCallbacks(task, normalizeError(error));
      this.cleanWorkerAndTask(managed, task);
      this.queueBroadcastStateChanges();
      if (this.queuedTasks.length > 0) this.queueDrain();
      else this._scheduleIdleReapIfIdle();
    }
  }

  handleWorkerMessage(managed, message) {
    if (!message || typeof message !== "object") return;
    // The diffs worker protocol always tags replies with type "success" | "error".
    // Anything else (a `{kind:"ready"}` boot ping, or an untyped `{id, tokens, error}`
    // reply from a foreign handler sharing the WorkerGlobalScope) is not a reply to
    // our task: dropping the task here would strand it until the init timeout (D-01).
    if (message.type !== "success" && message.type !== "error") return;
    const task = this.activeTaskById.get(message.id);
    try {
      if (task == null) throw IGNORE_RESPONSE;
      if (message.type === "error") {
        const err = new Error(message.error || "Worker task failed");
        if (message.stack) err.stack = message.stack;
        if ("reject" in task && typeof task.reject === "function") {
          task.reject(err);
        } else if (isRenderTask(task)) {
          this.notifyHighlightError(task, err);
          this.rejectRenderTaskCallbacks(task, err);
        }
        throw err;
      }

      if (isRenderTask(task)) {
        for (const entry of task.request.resolvedLanguages ?? []) {
          if (entry?.name) managed.langs.add(entry.name);
        }
      }

      switch (message.requestType) {
        case "initialize": {
          if (task.type !== "initialize") throw new Error("handleWorkerMessage: task/response mismatch");
          this.syncCustomExtensionVersion(managed, task.request);
          task.resolve();
          break;
        }
        case "set-render-options": {
          if (task.type !== "set-render-options") throw new Error("handleWorkerMessage: task/response mismatch");
          task.resolve();
          break;
        }
        case "file": {
          if (task.type !== "file") throw new Error("handleWorkerMessage: task/response mismatch");
          const { result, options } = message;
          if (!this.isCurrentRenderTask(task) || !areFileRenderOptionsEqual(options, this.getFileRenderOptions())) {
            throw IGNORE_RESPONSE;
          }
          this.syncCustomExtensionVersion(managed, task.request);
          if (task.cacheKeyAtDispatch != null) {
            this.fileCache.set(task.cacheKeyAtDispatch, { result, options });
          }
          this.resolveRenderTaskCallbacks(task);
          this.notifyFileInstances(task, result, options);
          break;
        }
        case "diff": {
          if (task.type !== "diff") throw new Error("handleWorkerMessage: task/response mismatch");
          const { result, options } = message;
          if (!this.isCurrentRenderTask(task) || !areDiffRenderOptionsEqual(options, this.getDiffRenderOptions())) {
            throw IGNORE_RESPONSE;
          }
          this.syncCustomExtensionVersion(managed, task.request);
          if (task.cacheKeyAtDispatch != null) {
            this.diffCache.set(task.cacheKeyAtDispatch, { result, options });
          }
          this.resolveRenderTaskCallbacks(task);
          this.notifyDiffInstances(task, result, options);
          break;
        }
      }
    } catch (error) {
      if (error !== IGNORE_RESPONSE) {
        // Already forwarded to task callbacks / error handlers above.
      }
    }

    this.cleanWorkerAndTask(managed, task, message.id);
    this.queueBroadcastStateChanges();
    if (this.queuedTasks.length > 0) {
      this.queueDrain();
    } else {
      this._scheduleIdleReapIfIdle();
    }
  }

  queueDrain() {
    if (this._queuedDrain != null) return;
    this._queuedDrain = Promise.resolve().then(this.drainQueue);
    this.queueBroadcastStateChanges();
  }

  assignWorkerToTask(task, managed) {
    managed.requestId = task.id;
    if (isRenderTask(task)) {
      this.clearQueuedInstanceRequests(task);
      this.trackInstanceRequests(task);
    }
    this.activeTaskById.set(task.id, task);
  }

  cleanWorkerAndTask(managed, task, id = task?.id) {
    if (managed.requestId === id) managed.requestId = undefined;
    if (managed.pendingSetupRequestId === id) managed.pendingSetupRequestId = undefined;
    if (task != null) {
      if (isRenderTask(task)) {
        this.rejectRenderTaskCallbacks(task, new WorkerPoolTaskCanceledError());
        this.clearInstanceRequests(task);
        this.clearHighlightKey(task);
      }
      this.activeTaskById.delete(task.id);
    }
  }

  executeTask(managed, task) {
    if (task.request.type === "initialize" || task.request.type === "file" || task.request.type === "diff") {
      this.maybeAttachCustomExtensions(managed, task.request);
    }
    if (!this.activeTaskById.has(task.id)) {
      this.assignWorkerToTask(task, managed);
    }
    try {
      if (task.type === "file") {
        task.cacheKeyAtDispatch = task.request.file.cacheKey;
      } else if (task.type === "diff") {
        task.cacheKeyAtDispatch = task.request.diff.cacheKey;
      }
      this._clearIdleTimer();
      this.workerMessageCount += 1;
      managed.worker.postMessage(task.request);
    } catch (error) {
      const err = normalizeError(error);
      if (isRenderTask(task)) {
        this.notifyHighlightError(task, err);
        this.rejectRenderTaskCallbacks(task, err);
      } else if ("reject" in task && typeof task.reject === "function") {
        task.reject(err);
      }
      this.cleanWorkerAndTask(managed, task);
      if (this.queuedTasks.length > 0) this.queueDrain();
      else this._scheduleIdleReapIfIdle();
    }
    this.queueBroadcastStateChanges();
  }

  maybeAttachCustomExtensions(managed, request) {
    if (request.customExtensionsVersion != null) return;
    const version = customExtensionsVersionV4;
    if (managed.customExtensionsVersion >= version) return;
    request.customExtensionsVersion = version;
    request.customExtensionMap = Object.fromEntries(customExtensionMapV4);
  }

  syncCustomExtensionVersion(managed, request) {
    if (request.customExtensionsVersion != null) {
      managed.customExtensionsVersion = request.customExtensionsVersion;
    }
  }

  getAvailableWorker(langs) {
    let fallback;
    for (const managed of this.workers) {
      if (managed.requestId != null || managed.pendingSetupRequestId != null || !managed.initialized) {
        continue;
      }
      fallback = managed;
      if (langs.length === 0 || langs.every((lang) => managed.langs.has(lang))) {
        return managed;
      }
    }
    return fallback;
  }

  getFileHighlightKey(file) {
    return file?.cacheKey != null ? `file:${file.cacheKey}:${this.renderOptionsVersion}` : undefined;
  }

  getDiffHighlightKey(diff) {
    return diff?.cacheKey != null ? `diff:${diff.cacheKey}:${this.renderOptionsVersion}` : undefined;
  }

  getHighlightKeyForRequest(req) {
    if (req.type === "file") return this.getFileHighlightKey(req.file);
    if (req.type === "diff") return this.getDiffHighlightKey(req.diff);
    return undefined;
  }

  hasActiveRequest(task) {
    for (const instance of task.instances) {
      if (this.activeRequestByInstance.has(instance)) return true;
    }
    return false;
  }

  addInstanceToTask(task, instance) {
    if (!instance) return;
    task.instances.add(instance);
    if (this.activeTaskById.has(task.id)) {
      this.activeRequestByInstance.set(instance, task.id);
    } else {
      this.queuedTaskByInstance.set(instance, task);
    }
  }

  detachInstanceFromQueuedTasks(instance, keepTask) {
    if (!instance) return;
    const queued = this.queuedTaskByInstance.get(instance);
    if (queued != null && queued !== keepTask) {
      this.queuedTaskByInstance.delete(instance);
      this.detachInstanceFromRenderTask(queued, instance);
      if (!queued.primeCache && queued.instances.size === 0) {
        this.removeQueuedTask(queued);
      }
    }
  }

  detachInstanceFromRenderTask(task, instance) {
    task.instances.delete(instance);
  }

  removeQueuedTask(task) {
    const idx = this.queuedTasks.indexOf(task);
    if (idx !== -1) this.queuedTasks.splice(idx, 1);
    this.rejectRenderTaskCallbacks(task, new WorkerPoolTaskCanceledError());
    this.clearQueuedInstanceRequests(task);
    this.clearHighlightKey(task);
  }

  removeActiveTask(task) {
    this.rejectRenderTaskCallbacks(task, new WorkerPoolTaskCanceledError());
    this.clearInstanceRequests(task);
    this.clearHighlightKey(task);
    this.activeTaskById.delete(task.id);
  }

  createRenderTaskCallbacks(task) {
    return new Promise((resolve, reject) => {
      task.callbacks.add({ resolve, reject });
    });
  }

  resolveRenderTaskCallbacks(task) {
    for (const cb of task.callbacks) cb.resolve();
    task.callbacks.clear();
  }

  rejectRenderTaskCallbacks(task, error) {
    for (const cb of task.callbacks) cb.reject(error);
    task.callbacks.clear();
  }

  invalidateRenderTasks() {
    for (let i = this.queuedTasks.length - 1; i >= 0; i -= 1) {
      const task = this.queuedTasks[i];
      if (task.renderOptionsVersion !== this.renderOptionsVersion) {
        this.removeQueuedTask(task);
      }
    }
    for (const task of [...this.activeTaskById.values()]) {
      if (isRenderTask(task) && task.renderOptionsVersion !== this.renderOptionsVersion) {
        this.removeActiveTask(task);
      }
    }
  }

  clearQueuedInstanceRequests(task) {
    for (const instance of task.instances) {
      if (this.queuedTaskByInstance.get(instance) === task) {
        this.queuedTaskByInstance.delete(instance);
      }
    }
  }

  clearHighlightKey(task) {
    if (task.highlightKey != null && this.taskByHighlightKey.get(task.highlightKey) === task) {
      this.taskByHighlightKey.delete(task.highlightKey);
    }
  }

  trackInstanceRequests(task) {
    for (const instance of task.instances) {
      this.activeRequestByInstance.set(instance, task.id);
    }
  }

  clearInstanceRequests(task) {
    for (const instance of task.instances) {
      if (this.activeRequestByInstance.get(instance) === task.id) {
        this.activeRequestByInstance.delete(instance);
      }
    }
  }

  notifyFileInstances(task, result, options) {
    for (const instance of task.instances) {
      if (this.activeRequestByInstance.get(instance) === task.id) {
        instance.onHighlightSuccess?.(task.request.file, result, options);
      }
    }
  }

  notifyDiffInstances(task, result, options) {
    for (const instance of task.instances) {
      if (this.activeRequestByInstance.get(instance) === task.id) {
        instance.onHighlightSuccess?.(task.request.diff, result, options);
      }
    }
  }

  notifyHighlightError(task, error) {
    for (const instance of task.instances) {
      if (this.activeRequestByInstance.get(instance) === task.id) {
        instance.onHighlightError?.(error);
      }
    }
  }

  hasMatchingFileInstanceTask(instance, file) {
    for (const task of this.iterateRenderTasks()) {
      if (
        task.type === "file" &&
        this.isCurrentRenderTask(task) &&
        task.instances.has(instance) &&
        areFilesEqual(file, task.request.file)
      ) {
        return true;
      }
    }
    return false;
  }

  hasMatchingDiffInstanceTask(instance, diff) {
    for (const task of this.iterateRenderTasks()) {
      if (
        task.type === "diff" &&
        this.isCurrentRenderTask(task) &&
        task.instances.has(instance) &&
        areDiffsEqual(task.request.diff, diff)
      ) {
        return true;
      }
    }
    return false;
  }

  getTaskByHighlightKey(key) {
    const task = this.taskByHighlightKey.get(key);
    return task != null && this.isCurrentRenderTask(task) ? task : undefined;
  }

  isCurrentRenderTask(task) {
    return task.renderOptionsVersion === this.renderOptionsVersion;
  }

  *iterateRenderTasks() {
    for (const task of this.queuedTasks) yield task;
    for (const task of this.activeTaskById.values()) {
      if (isRenderTask(task)) yield task;
    }
  }

  generateRequestId() {
    this.nextRequestId += 1;
    return `req_${this.nextRequestId}`;
  }
}

export function createPierreWorkerPool({ poolOptions = {}, highlighterOptions = {} } = {}) {
  return new LazyPierreWorkerPoolManager(poolOptions, highlighterOptions);
}

let sharedPool = null;

export function getSharedPierreWorkerPool(highlighterOptions) {
  if (!sharedPool || sharedPool.terminated) {
    sharedPool = createPierreWorkerPool({ highlighterOptions });
  }
  return sharedPool;
}

export function PierreWorkerPoolProvider({ children, pool }) {
  const codeThemes = useCodeThemes();
  const themePair = useMemo(
    () => ({ light: codeThemes.light, dark: codeThemes.dark }),
    [codeThemes.light, codeThemes.dark],
  );

  const activePool = useMemo(
    () => pool ?? getSharedPierreWorkerPool({ theme: themePair }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool],
  );

  const working = activePool?.isWorkingPool() === true;

  useEffect(() => {
    if (!working) return;
    activePool.setRenderOptions({ theme: themePair }).catch(() => {});
  }, [activePool, working, themePair]);

  useEffect(() => {
    if (!working || typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return undefined;
    }
    const onPageHide = () => {
      activePool.reapIdleWorkers({ force: true });
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [activePool, working]);

  const onLazyActivate = useCallback(() => {
    activePool?.noteLazyActivation();
  }, [activePool]);

  if (!working) {
    return children;
  }

  return (
    <LazyWorkerContextV4.Provider value={onLazyActivate}>
      <LazyWorkerContextV3.Provider value={onLazyActivate}>
        <WorkerPoolContextV4.Provider value={activePool}>
          <WorkerPoolContextV3.Provider value={activePool}>
            {children}
          </WorkerPoolContextV3.Provider>
        </WorkerPoolContextV4.Provider>
      </LazyWorkerContextV3.Provider>
    </LazyWorkerContextV4.Provider>
  );
}
