// Settings › Connection (gateway profiles): pure helpers shared by the page and its tests.
// The stored state comes from electron/gateway-profiles.cjs (desktop:call "gateway-profiles").

export const PROVIDER_ITEMS = Object.freeze([{ value: 'gateway', label: 'Gateway' }]);
export const CREDENTIAL_KINDS = Object.freeze([
  { value: 'static-api-key', label: 'Static API key' },
]);
export const AUTH_SCHEMES = Object.freeze([
  { value: 'bearer', label: 'bearer' },
  { value: 'x-api-key', label: 'x-api-key' },
]);
export const EFFORT_ITEMS = Object.freeze([
  { value: '', label: 'Default' },
  { value: 'Low', label: 'Low' },
  { value: 'Medium', label: 'Medium' },
  { value: 'High', label: 'High' },
  { value: 'Extra', label: 'Extra' },
  { value: 'Max', label: 'Max' },
]);
export const DEFAULT_BASE_URL = 'https://api.xingchiapi.com';

const str = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
const bool = (value, fallback = false) => (typeof value === 'boolean' ? value : fallback);

/** A blank profile with the same defaults the main process seeds. */
export function defaultProfile(overrides = {}) {
  return {
    id: '', name: '', baseUrl: DEFAULT_BASE_URL, credentialKind: 'static-api-key', apiKey: '',
    authScheme: 'bearer', artifactOrigin: '', headers: [],
    streamIdleTimeout: 300, gatewayManagedClaudeCode: false, serverSideAutoModeChecks: true,
    oneMillionContext: false, startWithDefaultModel: false, showEstimatedCost: false,
    modelCatalogMetadata: true, defaultEffort: '', models: [],
    ...overrides,
  };
}

/** A profile from the main process, with every field present and the right type. */
export function normalizeProfile(input) {
  const profile = input && typeof input === 'object' ? input : {};
  const headers = (Array.isArray(profile.headers) ? profile.headers : [])
    .map((header) => ({ name: str(header?.name), value: str(header?.value) }))
    .filter((header) => header.name || header.value);
  const models = (Array.isArray(profile.models) ? profile.models : [])
    .map((model) => ({ id: str(model?.id), name: str(model?.name) }))
    .filter((model) => model.id);
  return defaultProfile({
    ...profile,
    id: str(profile.id), name: str(profile.name), baseUrl: str(profile.baseUrl, DEFAULT_BASE_URL),
    credentialKind: str(profile.credentialKind, 'static-api-key'),
    apiKey: str(profile.apiKey), authScheme: str(profile.authScheme, 'bearer'),
    artifactOrigin: str(profile.artifactOrigin), headers, models,
    streamIdleTimeout: Number.isFinite(Number(profile.streamIdleTimeout)) ? Number(profile.streamIdleTimeout) : 300,
    gatewayManagedClaudeCode: bool(profile.gatewayManagedClaudeCode, false),
    serverSideAutoModeChecks: bool(profile.serverSideAutoModeChecks, true),
    oneMillionContext: bool(profile.oneMillionContext, false),
    startWithDefaultModel: bool(profile.startWithDefaultModel, false),
    showEstimatedCost: bool(profile.showEstimatedCost, false),
    modelCatalogMetadata: bool(profile.modelCatalogMetadata, true),
    defaultEffort: str(profile.defaultEffort),
  });
}

/** The state from desktop:call "gateway-profiles", made safe for rendering. */
export function normalizeGatewayState(result) {
  const raw = result && typeof result === 'object' ? result : {};
  let profiles = (Array.isArray(raw.profiles) ? raw.profiles : []).map(normalizeProfile).filter((profile) => profile.id);
  if (!profiles.length) profiles = [normalizeProfile(defaultProfile({ id: 'local-default', name: 'Default' }))];
  const activeId = profiles.some((profile) => profile.id === raw.activeId) ? raw.activeId : profiles[0].id;
  return { activeId, profiles, file: str(raw.file), exportPath: str(raw.exportPath) };
}

/** The active profile of a normalized state. */
export function activeProfile(state) {
  if (!state || !Array.isArray(state.profiles)) return null;
  return state.profiles.find((profile) => profile.id === state.activeId) ?? state.profiles[0] ?? null;
}

/** A profile by id, or the active one when id is empty. */
export function profileById(state, id) {
  if (!state || !Array.isArray(state.profiles)) return null;
  if (!id) return activeProfile(state);
  return state.profiles.find((profile) => profile.id === id) ?? null;
}

/** Why a base URL cannot be saved, or '' when it can. Mirrors electron/gateway-profiles.cjs baseUrlError. */
export function baseUrlProblem(value) {
  const raw = str(value).trim();
  if (!raw) return 'Enter the gateway base URL.';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'The gateway base URL must start with http:// or https://.';
  } catch {
    return 'Enter a valid gateway base URL.';
  }
  return '';
}

/** Why an iframe origin cannot be saved, or '' when it is empty or an https/http origin. */
export function artifactOriginProblem(value) {
  const raw = str(value).trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'The artifact preview origin must start with https://.';
  } catch {
    return 'Enter a valid origin, or leave it empty for www.claudeusercontent.com.';
  }
  return '';
}

/** Why a header row cannot be saved, or '' when it is empty or a valid header name. */
export function headerProblem(header) {
  const name = str(header?.name).trim();
  if (!name) return str(header?.value).trim() ? 'Enter a header name.' : '';
  if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) return 'A header name can only use letters, digits and !#$%&\'*+-.^_`|~.';
  return '';
}

/** The subline under a configuration name in the Configurations menu: "gateway · <base URL>". */
export function profileSubline(profile) {
  return `gateway · ${str(profile?.baseUrl).trim() || DEFAULT_BASE_URL}`;
}

/** A free configuration name close to `wanted` ("CC Switch copy", "CC Switch copy 2", …). */
export function uniqueConfigName(profiles, wanted, fallback = 'New configuration') {
  const base = str(wanted).trim() || fallback;
  const taken = new Set((profiles || []).map((profile) => str(profile.name).trim().toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; n < 1000; n++) {
    const next = `${base} ${n}`;
    if (!taken.has(next.toLowerCase())) return next;
  }
  return `${base} ${Date.now().toString(36)}`;
}

/** How the Test connection result reads on the page. */
export function testResultLabel(result) {
  if (!result) return '';
  if (result.ok) return `Connected (HTTP ${result.status}${result.statusText ? ' ' + result.statusText : ''}).`;
  return str(result.error) || 'Couldn’t reach the gateway.';
}

/** Human list of the extra headers to send: drops empty rows, trims names and values. */
export function cleanHeaders(headers) {
  return (Array.isArray(headers) ? headers : [])
    .map((header) => ({ name: str(header?.name).trim(), value: str(header?.value).trim() }))
    .filter((header) => header.name);
}

/** Model rows after the Add model dialog: trimmed id, optional display name; null when invalid/duplicate. */
export function nextModels(models, input) {
  const id = str(input?.id).trim().slice(0, 200), name = str(input?.name).trim().slice(0, 200);
  if (!id) return null;
  const existing = Array.isArray(models) ? models : [];
  if (existing.some((model) => model.id === id)) return null;
  return [...existing, { id, name }];
}
