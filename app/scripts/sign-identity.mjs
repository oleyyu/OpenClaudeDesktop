// Which identity sign-local.mjs signs the local Mac build with.
//
// An ad-hoc signature's designated requirement is the build's cdhash, so every repackage looks like a different app to
// macOS privacy (TCC): Accessibility / Device Control and Data Access, Screen Recording and the rest stay switched on in
// System Settings but no longer apply. Signing with one fixed certificate instead gives the designated requirement
// `identifier "local.code-desktop" and certificate ... = H"<that certificate>"`, which is the same on every build, so
// those grants survive a reinstall.
//
// The certificate is a self-signed code-signing certificate in the login keychain (scripts/make-local-signing-cert.sh
// makes one). It is not trusted by any policy, and does not need to be: codesign signs with it and TCC compares the
// requirement, neither evaluates trust. Without it the build falls back to ad-hoc, as before.

export const DEFAULT_IDENTITY_NAME = 'OpenClaude Local Code Signing';

// `security find-identity -p codesigning` (no -v, so untrusted self-signed identities are listed too) prints lines like
//   1) 0123…CDEF "Name"
//   2) 0123…CDEF "Name" (CSSMERR_TP_NOT_TRUSTED)
// once under "Matching identities" and again under "Valid identities only". Returns the distinct identities.
export function parseFindIdentity(output) {
  const seen = new Map();
  for (const line of String(output).split('\n')) {
    const match = /^\s*\d+\)\s+([0-9A-F]{40})\s+"(.*)"(?:\s+\((.+)\))?\s*$/.exec(line);
    if (!match) continue;
    const [, hash, name, problem] = match;
    const known = seen.get(hash);
    // The same identity listed without a problem (in the valid section) wins over a listing with one.
    if (!known || (known.problem && !problem)) seen.set(hash, {hash, name, problem: problem || null});
  }
  return [...seen.values()];
}

// Picks what to pass to `codesign --sign`. `requested` is OPENCLAUDE_SIGN_IDENTITY: unset → the default certificate by
// name, "-" → ad-hoc on purpose, a 40-hex SHA-1 → that identity, anything else → an identity with exactly that name.
// Returns {mode: 'identity', sign: <sha1>, name} | {mode: 'adhoc', sign: '-', reason} | {mode: 'error', reason}.
export function chooseIdentity(identities, requested) {
  const wanted = requested == null || requested === '' ? null : String(requested).trim();
  if (wanted === '-') return {mode: 'adhoc', sign: '-', reason: 'OPENCLAUDE_SIGN_IDENTITY=- asks for ad-hoc signing.'};
  const usable = identities.filter(identity => identity.problem !== 'CSSMERR_TP_CERT_EXPIRED' && identity.problem !== 'CSSMERR_TP_CERT_REVOKED');
  if (wanted && /^[0-9A-Fa-f]{40}$/.test(wanted)) {
    const found = usable.find(identity => identity.hash === wanted.toUpperCase());
    return found ? {mode: 'identity', sign: found.hash, name: found.name} : {mode: 'error', reason: `No usable code-signing identity with SHA-1 ${wanted} in the keychain.`};
  }
  const name = wanted || DEFAULT_IDENTITY_NAME;
  const found = usable.filter(identity => identity.name === name);
  if (found.length === 1) return {mode: 'identity', sign: found[0].hash, name};
  if (found.length > 1) return {mode: 'error', reason: `${found.length} code-signing identities are named "${name}" (${found.map(identity => identity.hash).join(', ')}). Delete the extra ones in Keychain Access, or set OPENCLAUDE_SIGN_IDENTITY to one SHA-1.`};
  if (wanted) return {mode: 'error', reason: `No usable code-signing identity named "${name}" in the keychain.`};
  return {mode: 'adhoc', sign: '-', reason: `No code-signing identity named "${name}" in the keychain.`};
}

// A designated requirement that survives a rebuild names the bundle identifier and a certificate, never a cdhash.
export function isStableRequirement(requirement, identifier) {
  const text = String(requirement);
  return !/\bcdhash\b/.test(text) && text.includes(`identifier "${identifier}"`) && /\b(certificate|anchor)\b/.test(text);
}
