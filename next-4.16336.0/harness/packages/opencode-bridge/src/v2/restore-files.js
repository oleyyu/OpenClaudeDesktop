/**
 * codeDesktop/thread/restoreFiles on OpenCode 2.x (capabilities.rewindCodeOnly): put back the files the turns from
 * `beforeTurnId` on changed, and keep the conversation. The official "Code only" rewind choice, and the code half of
 * "Code and conversation" when the app holds the conversation half back for Undo rewind.
 *
 * OpenCode 2.x has no files-only restore of its own. Its revert is staged (session/revert.ts): `stage` restores the
 * planned files from the assistant messages' snapshots and hides the messages after the boundary; `clear` (DELETE
 * …/revert) brings the messages back and puts the files it restored back to how they were before the stage. So the
 * restore is: plan → stage {files: true} → read what the stage wrote → clear → write that back. The conversation is
 * never cut (nothing is committed) and the files end as the stage left them.
 *
 *   plan       GET …/message (oldest first): every assistant message after the boundary message with a snapshot start,
 *              its snapshot.files (paths relative to the Git worktree, Snapshot.scope) — what revert.ts plan() restores
 *   dryRun     answers {files} (absolute paths) and changes nothing: the confirm's file list
 *   expected   the absolute paths the user saw; a planned file outside them refuses the restore before anything is
 *              touched ({refused: 'newFiles', files: new ones first}), the official "Other files changed, so nothing
 *              was rewound. They’re first in the list."
 *   no Git     OpenCode keeps no snapshots outside a Git worktree: the plan is empty
 */
import fs from 'node:fs'
import path from 'node:path'

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

/** The Git worktree holding `cwd` (the folder with a `.git` entry, a directory or a linked worktree's file), else null. */
export function gitWorktreeRoot(cwd, fsImpl = fs) {
  if (typeof cwd !== 'string' || !cwd) return null
  let dir
  try { dir = fsImpl.realpathSync(cwd) } catch { return null }
  for (;;) {
    try { fsImpl.statSync(path.join(dir, '.git')); return dir } catch {}
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** revert.ts plan(): the worktree-relative paths the assistant messages after `messageID` changed, in order. */
export function restorePlan(messages, messageID) {
  const list = Array.isArray(messages) ? messages : []
  const index = list.findIndex((message) => message?.id === messageID)
  if (index < 0) return null
  const files = []
  for (const message of list.slice(index + 1)) {
    if (message?.type !== 'assistant' || !isRecord(message.snapshot) || !message.snapshot.start) continue
    for (const file of Array.isArray(message.snapshot.files) ? message.snapshot.files : [])
      if (typeof file === 'string' && file && !files.includes(file)) files.push(file)
  }
  return files
}

/**
 * @param {object} input
 * @param {{post: Function, delete: Function, get: Function}} input.api  V2Api
 * @param {(api: object, sessionID: string) => Promise<object[]>} input.readMessages
 * @param {string} input.sessionID
 * @param {string} input.messageID  the boundary message (the rewound turn's first)
 * @param {string} input.cwd        the session's folder
 * @param {boolean} [input.dryRun]
 * @param {string[]} [input.expectedFiles]
 * @returns {Promise<{files: string[], restored?: string[], refused?: 'newFiles'}>}
 */
export async function restoreFilesV2({ api, readMessages, sessionID, messageID, cwd, dryRun = false, expectedFiles = null, fsImpl = fs }) {
  const root = gitWorktreeRoot(cwd, fsImpl)
  if (!root) return { files: [] }
  const plan = restorePlan(await readMessages(api, sessionID), messageID)
  if (!plan) throw Object.assign(new Error('That turn has nothing to rewind to.'), { invalidParams: true })
  const files = plan.map((file) => path.resolve(root, file))
  if (dryRun || !files.length) return { files }
  if (Array.isArray(expectedFiles)) {
    const seen = new Set(expectedFiles.filter((file) => typeof file === 'string'))
    const extra = files.filter((file) => !seen.has(file))
    if (extra.length) return { refused: 'newFiles', files: [...extra, ...files.filter((file) => seen.has(file))] }
  }
  const base = `/api/session/${encodeURIComponent(sessionID)}`
  const session = await api.get(base).catch(() => null)
  if (isRecord(session?.revert)) throw Object.assign(new Error('An earlier rewind of this session is still open. Try again in a moment.'), { busy: true })
  const staged = await api.post(`${base}/revert/stage`, { messageID, files: true })
  const changed = (Array.isArray(staged?.files) ? staged.files : [])
    .map((entry) => (typeof entry?.file === 'string' && entry.file ? path.resolve(root, entry.file) : null))
    .filter((file) => file && (file === root || file.startsWith(root + path.sep)))
  // What the stage wrote: each file's bytes and mode, or null where the restore removed it.
  const wrote = changed.map((file) => {
    try { return { file, bytes: fsImpl.readFileSync(file), mode: fsImpl.statSync(file).mode } } catch { return { file, bytes: null } }
  })
  await api.delete(`${base}/revert`)
  for (const { file, bytes, mode } of wrote) {
    if (bytes === null) { try { fsImpl.rmSync(file, { force: true }) } catch {} ; continue }
    fsImpl.mkdirSync(path.dirname(file), { recursive: true })
    fsImpl.writeFileSync(file, bytes, mode ? { mode } : undefined)
  }
  return { files, restored: changed }
}
