// The Code titlebar's lead while the draft's first send is starting its session (ported from 0.3 w12b-titlebar-spawn-lead,
// 3.6556.2 cc43287c9 oG `t||o ? p(EP,{origin:pe&&{kind:pe,label:ve},title:J,bare:M})`, sessionRef t null, spawn o set;
// port-v02-shell, then port-v01-shell). Pure node model; src/source-titlebar-spawn-lead.jsx draws it with 0.1's own
// titlebar parts (0.1 has no rail mode, so railMode stays false there).
//
// The host's spawn is main.jsx's spawnPhase { token, phase }: the first send that prepares a worktree runs a local session
// on the draft's folder. There is no remote and no scratch workspace, so the origin is always "local" and its label the
// folder's base name. A spawning draft has no title yet (the core names the thread later), so the lead shows the title
// ghost; the folder pill appears only once a title is known (EP: `!bare && title && origin.label`).

/** oG's `o`: the spawn, or null when nothing is starting. */
export function titlebarSpawnSource({ spawnPhase, cwd } = {}) {
  if (!spawnPhase?.token) return null;
  return { id: spawnPhase.token, type: "local", ...(typeof cwd === "string" && cwd ? { cwd } : {}) };
}

const baseName = (cwd) => (typeof cwd === "string" ? cwd.split(/[\\/]/).filter(Boolean).at(-1) || null : null);

/** EP's props: { origin: {kind, label} | null, title, bare, pill } — pill: the static folder pill is shown. */
export function titlebarSpawnLeadProps({ spawn, title, railMode = false } = {}) {
  if (!spawn) return null;
  const origin = { kind: spawn.type === "local" || !spawn.type ? "local" : spawn.type, label: baseName(spawn.cwd) };
  const known = typeof title === "string" && title.trim() ? title.trim() : undefined;
  return { origin, title: known, bare: railMode === true, pill: !railMode && !!known && !!origin.label };
}
