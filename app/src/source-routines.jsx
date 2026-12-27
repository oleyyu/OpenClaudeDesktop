import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
// tasks-09: 2.42304.0 ccd3f68fe (Scheduled page) renders Oi = cd75b47e6 t, the same page shell the Sessions page
// uses (SessionsPageShell: band from shared-18 ey, the data-scrolls-under-page-header div) around the 2.42304.0
// CdsPage (view-tabs c193cfc9b k). Its panels variant (hairline line, stuck-mark/level-mark, tabs-row pinning,
// +16 scroll offset) is behind shared-frame vr("panels"), closed here (no CDS Root, no fizzy-lake parts); the
// default fade hides as "invisible opacity-0" with transition-[opacity,visibility].
import { SessionsPageShell as Page } from './source-sessions-primitives.jsx';
// R4g-routines RTC (CW-1), 3.6556.2 since w3-cowork-scheduled: the Scheduled page pieces. Cards, status line and divider
// are routines-shared's (cdbc75b4b); detail, templates, form, pictogram and field parts are cowork-scheduled's (ccd3f68fe
// ps / su / eu / $l, c97b955f1 La, shared-156 KG, shared-frame Field family Jj / Yj / Xj / Zj / nk); card, detail and form
// get the page's host from source-routine-cowork-page-adapters.jsx (the detail's back link is its backHref, answered with
// onBack; a run row opens its session through onSessionOpen). The starter template grid (RC-05): ccd3f68fe-C8Xiv_qI wraps
// the template cards in `w-full ${Wr(columns)}` with columns 2 (cdbc75b4b Wr, the hit-grid gaps the hit-row cards pair with).
// library-pages-r1-03: 4.16336.0 now (routines-shared-v4 cdbc75b4b Sr / Xr; cowork-scheduled-v4 ccd3f68fe os / Wl / zl / Rl,
// c97b955f1 Xa, shared-18 SY with the DotsHorizontal trigger, Field family from cds-core shared-frame).
import { ScheduledTaskStatusLine as RoutineStatus, ScheduledTaskDivider as RoutineDivider } from './generated/routines-shared-v4/index.mjs';
// library-pages r4-05: cdbc75b4b ir, the card's status dot from the latest run (routines-shared-v4 publishes it).
import { remoteRoutineRunDot as routineRunDot } from './generated/routines-shared-v4/index.mjs';
import { ScheduledTaskMenu as CurrentScheduledTaskMenu, ScheduledTaskTemplateCard as RoutineTemplate, SCHEDULED_TASK_TEMPLATES as routineTemplates,
  scheduledTaskTemplateMessages as templateCopy, SCHEDULED_TASK_COPY as scheduledCopy,
  Pictogram as RoutinePictogram, STOPWATCH_PICTOGRAM as stopwatch, CdsField as Field, CdsFieldLabel as Label, CdsFieldDescription as Description,
  CdsFieldError as ErrorText, CdsTextArea as TextArea, KeepAwakeSwitch } from './generated/cowork-scheduled-v4/index.mjs';
import { useKeepAwakeAvailable } from './source-routine-cowork-adapters.jsx';
// library-29: 6.28899.6 shared-160 af (ccd3f68fe-hXQACfNu.js imports it as hn): the task grid fills columns of at least
// max(19rem, 40%) instead of 4.16336.0 ccd3f68fe uc's fixed md:grid-cols-2; ccd3f68fe#Hf puts `mb-3 md:mb-6` on the list
// and hands the same class to the loading skeleton (mn `gridClassName: hn`). Port with citation: cowork-scheduled-v4's
// routineGridClass is the verified 4.16336.0 constant.
const ROUTINE_GRID_CLASS_6 = 'grid auto-rows-fr gap-3 md:gap-6 grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(min(100%,max(calc(19rem*var(--cds-rem-scale,1)),40%)),1fr))]';
const routineGridClass = `mb-3 md:mb-6 ${ROUTINE_GRID_CLASS_6}`;
// web-live-482626c0a9 ca58012f9-A9Ez4k_M.js#R: starter templates use the responsive auto-fill column grid.
const ROUTINE_TEMPLATE_GRID_CLASS_LIVE = 'grid hit-grid-gap-y-md md:hit-grid-gap-x-6 grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(min(100%,max(calc(19rem*var(--cds-rem-scale,1)),40%)),1fr))]';
// 4.16336.0 host wiring (frame): TextInput is cds-core's, the same family as the 4.16336.0 cowork-scheduled-v4 Field parts
// registerNativeFieldComponents gets; the page's Banner, Button, Tabs, header Dropdowns, delete ConfirmationDialog and its
// Checkbox are cds-core (the page itself is the cds-core CdsPage through source-sessions-primitives).
import { CdsBanner, CdsButton, CdsCheckbox, CdsConfirmationDialog, CdsDropdown, CdsTabs, CdsTextInput as TextInput } from './cds-core.mjs';
// library-pages r4-06: cds-core shared-2 wH, the read-state store ccd3f68fe's detail reads for its History rows.
import { store_shared2_wH as sessionReadStore } from './cds-core.mjs';
// library-pages r4-07: the page's failures go to the toast service, as ccd3f68fe's `{ addError } = st()` does.
import { useErrors } from './source-routines-shared-adapters.jsx';
// V3-w13-coworkui-scheduled-page: the official list route's own helpers, published by chat-projects under their projects
// names (same bindings): shared-18 Ou (aC, the loading grid `ar`), c444bcdd7 t (`Pi`, search ↔ results keys) and
// c365fd3fe n (`Fi`, the search results announcement). 4.16336.0 through chat-projects-v4: shared-18 nE, c444bcdd7 t, c365fd3fe n
// (one copy with the Projects page); n keeps the { singular, plural } branch this 3.6556.2 list body passes.
import { ProjectsLoadingSkeleton as LoadingGrid, useProjectsSearchKeys as useSearchKeys, useProjectsSearchAnnouncement as useSearchAnnouncement } from './generated/chat-projects-v4/index.mjs';
import { CoworkScheduledTaskCard as RoutineCard, CoworkScheduledTaskDetail as RoutineDetail, CoworkUpsertScheduledTaskModal as OriginalRoutineForm } from './source-routine-cowork-page-adapters.jsx';
import { registerNativeFieldComponents } from './source-field-adapters.jsx';
import { toFormPermission } from './source-routine-form-adapters.jsx';
import { coworkHomeState } from './cowork-home-model.mjs';
import { RoutineContext, sourceRoutine } from './source-routine-adapters.jsx';
import { t, getLocale } from '../electron/i18n/index.mjs';
import { createIntl } from './generated/chat/vendor-intl-BJgYK7RA.js';
import { useLocalRoutines } from './use-local-routines.jsx';

registerNativeFieldComponents({ Field, Label, Description, ErrorText, TextInput, TextArea });

const active = task => task.runs?.some(run => ['starting', 'running'].includes(run.status));
const date = value => value ? new Date(value).toLocaleString(getLocale()) : t('—');
// U-21: the run errors electron/routine-runner.mjs and local-routines.mjs store are English sentences; each is a zh-CN key.
// U-ALL-FIX-1126: the templated refusals (a folder, a task id, a core) are keyed by their template.
const runErrorText = message => {
  const core = /^Switch to (.+) to run this scheduled task\.$/.exec(message)?.[1];
  if (core) return t('Switch to {core} to run this scheduled task.', { core });
  const settingsCore = /^Switch to (.+) before changing this task’s execution settings\.$/.exec(message)?.[1];
  if (settingsCore) return t('Switch to {core} before changing this task’s execution settings.', { core: settingsCore });
  const folder = /^Folder not found: (.+)$/s.exec(message)?.[1];
  if (folder) return t('Folder not found: {folder}', { folder });
  const id = /^A scheduled task with ID "(.+)" already exists\.$/.exec(message)?.[1];
  return id ? t('A scheduled task with ID "{id}" already exists.', { id }) : t(message);
};
const copy = key => t(scheduledCopy[key].defaultMessage);

// library-pages r4-05. ccd3f68fe Fu `statusDot: P.dot`, P = cdbc75b4b ir(runs, task.id, readState, { readSource:
// "watermark" }) → rr(latest run status, latest run unread): "failed" → failed, "blocked" → needs_attention,
// "working" → running, else an unread latest run → new_run. The host fills ir's two maps from what it has: the latest
// run failed; its session waits on an approval (blocked); the task is running (working); and the latest run's listed
// session with the host read state (coworkHomeState: watermark 0 = unread). Returns Map(task id → dot).
export function scheduledTaskDots(tasks, home) {
  const latestRunByTriggerId = new Map(), latestRunStatusByTriggerId = new Map();
  for (const task of tasks ?? []) {
    const run = task.runs?.[0], row = run?.threadId ? home?.rows?.find(entry => entry.sessionId === run.threadId) : undefined;
    const status = run?.status === 'failed' ? 'failed' : row && (row.liveStatus === 'awaiting' || home.attentionIds?.has(row.sessionId)) ? 'blocked' : active(task) ? 'working' : undefined;
    if (status) latestRunStatusByTriggerId.set(task.id, status);
    if (row) latestRunByTriggerId.set(task.id, { sessionId: row.sessionId, lastActivityAt: row.lastActivityAt });
  }
  const runs = { latestRunByTriggerId, latestRunStatusByTriggerId };
  return new Map((tasks ?? []).map(task => [task.id, routineRunDot(runs, task.id, home?.readState, { readSource: 'watermark' }).dot]));
}
// library-pages r4-06. ccd3f68fe's detail reads `Ir(e => e.readState)` (the cds-core shared-2 wH store) for its History
// rows (Ss: shared-2 XH(session, readState) shows the unread status icon). The host's read state is the session
// metadata, so while a task's detail is open its runs' watermarks are mirrored into that store: 0 for an unread
// session, a watermark no activity passes for a read one; every other session keeps what the store held (with an empty
// store nothing else reads as unread: initializedAt is the same far watermark).
const READ_WATERMARK = Number.MAX_SAFE_INTEGER;
/** Leaving the detail: the mirrored sessions go back to what the store held (an empty store is empty again). */
export function restoreReadState(current, previous, runSessionIds) {
  if (!previous) return current?.initializedAt === READ_WATERMARK ? null : current;
  if (!current) return previous;
  const sessions = { ...current.sessions };
  for (const id of runSessionIds) { if (id in previous.sessions) sessions[id] = previous.sessions[id]; else delete sessions[id]; }
  return { ...current, sessions };
}
export function runReadState(previous, runSessionIds, hostReadState) {
  const sessions = { ...(previous?.sessions ?? {}) };
  for (const id of runSessionIds) sessions[id] = hostReadState?.sessions?.[id] === 0 ? 0 : READ_WATERMARK;
  return { ...(previous ?? { initializedAt: READ_WATERMARK }), sessions };
}

// ccd3f68fe-C8Xiv_qI zu.create: the "Create with Claude" prompt (Vu `an({ prompt: "" })` → shared-18 hK; a translated
// prompt is delivered as a composer draft, the English one is sent).
export const CREATE_WITH_CLAUDE_PROMPT = 'I want to set up a scheduled task. Briefly explain how scheduled tasks work in Cowork, then ask me a few questions to figure out what I’d like Claude to do and when it should run.';
// w13-close-cowork-ui (coworkui-scheduled-03, E63 A): a starter template starts its Cowork task at once, as ccd3f68fe nu
// does: `he(e,t)` → `me(e)`: `let t=tu(m,e,"scheduled"); if(t.delivery==="draft"){zn(t.text),C.push(H);return}` then
// `y({prompt:t.text,title:…$l[e.title]…,skipRedirect:!0,…})` with the template card busy (`busy:L===e.id`, the others
// disabled) and the grid `aria-busy`. tu is shared-18 hK over the template's prompt message with {kind:"scheduled"}: the
// text in the app's language, "send" when it reads the same as the English, otherwise "draft" (a translated prompt goes
// to the composer for the user to send).
const englishIntl = createIntl({ locale: 'en', defaultLocale: 'en', messages: {} });
export function templatePrompt(template, locale = getLocale()) {
  const message = templateCopy[template.prompt];
  const english = englishIntl.formatMessage(message, { kind: 'scheduled' });
  const text = createIntl({ locale, defaultLocale: locale, messages: {} }).formatMessage({ ...message, defaultMessage: t(message.defaultMessage) }, { kind: 'scheduled' });
  return { text, delivery: text === english ? 'send' : 'draft', title: t(templateCopy[template.title].defaultMessage) };
}

// ccd3f68fe Zu `po` → shared-16 Zp(…, t, "local", name): the delete confirmation of a local task (title t.deleteEntity,
// body t.deleteBody, confirm "Delete" K3r6DQW7h+, danger).
// The dialog's children (`ho`, w13-close-cowork-ui coworkui-scheduled-01): for every local task (`J!==null&&du(J)`,
// du(e) = e.source!=="remote") the CdsCheckbox (shared-frame xi) "Also delete the folder that holds this task’s
// instructions" (xJ/i0CSic6) with "Other files saved in that folder are deleted too. Folders the task works in aren’t
// affected." (IlvCvjZQ6s) in a "mt-3" div; checked, the delete removes the task's instructions folder
// (electron/local-routines.mjs removeFiles). The detail's own dialog is ps `Le` (canRemoveFiles).
export function deleteDialogCopy(task) {
  return { title: copy('deleteEntity'), description: t(scheduledCopy.deleteBody.defaultMessage, { taskName: task?.name ?? '', name: task?.name ?? '' }),
    confirmLabel: t('Delete') };
}

// After a delete: the sessions the task's finished runs started, still listed and not archived yet, are archived (each on
// its own; one that fails stays). Returns the thread ids it asked to archive.
// The stored rules as the official list (listedApprovedPermissions: {toolName, ruleContent?}), one per official key
// (`${toolName}\0${ruleContent ?? ""}`, ps Is's key); the host keeps a rule per folder / escalation, the page removes by key.
export function listedApprovals(rules) {
  const seen = new Set(), listed = [];
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (typeof rule?.toolName !== 'string' || !rule.toolName) continue;
    const ruleContent = typeof rule.ruleContent === 'string' ? rule.ruleContent : undefined;
    const key = `${rule.toolName}\0${ruleContent ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    listed.push({ toolName: rule.toolName, ...(ruleContent !== undefined && { ruleContent }) });
  }
  return listed;
}

export function RemoveTaskFilesCheckbox({ checked, onCheckedChange }) {
  return <div className="mt-3"><CdsCheckbox checked={checked} onCheckedChange={onCheckedChange}
    label={t('Also delete the folder that holds this task’s instructions')}
    description={t('Other files saved in that folder are deleted too. Folders the task works in aren’t affected.')} /></div>;
}

export async function archiveTaskSessions(call, task, sessions = []) {
  const known = new Map(sessions.map(session => [session.id, session]));
  const threads = [...new Set((task?.runs ?? []).filter(run => run.threadId && !['starting', 'running'].includes(run.status)).map(run => run.threadId))]
    .filter(id => known.has(id) && !known.get(id).archived);
  await Promise.all(threads.map(threadId => Promise.resolve().then(() => call('rpc', { method: 'thread/archive', params: { threadId } })).catch(() => {})));
  return threads;
}

// web-live-482626c0a9 ce3d817cd-CaSpDYle.js#Po + #So + c6aaaabfd-M1BipA_G.js#F/#H/#R: the live Scheduled list route
// drops subtitle, shows Yours / Templates CdsTabs when offered, moves Sort to CdsPage iconActions, moves Keep awake from
// the top banner to the bottom footnote footer (only when rows exist), drops the <=5 templates block below rows, adds Set
// up manually to the empty state and Clear search to the no-search-results state, and uses variant="routine" LoadingGrid.
export function ScheduledTaskList({ tasks, loadError = '', dots = null, query, onQueryChange, sort, onSortChange, busy = null, starting = false,
  startingTemplate = null, offered = true, onSelect, onRunNow, onEdit, onDelete, onSetUpManually, onCreateWithClaude, onTemplate }) {
  const inputRef = useRef(null), results = useRef(null), newTaskRef = useRef(null), resultsId = useId(), tabsId = useId(), noResultsId = useId();
  const [scope, setScope] = useState('yours');
  const activeScope = offered ? scope : 'yours';
  const inTemplates = activeScope === 'templates';
  const rows = useMemo(() => (tasks ?? []).filter(task => `${task.name} ${task.prompt}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : (a.nextRunAt ?? Infinity) - (b.nextRunAt ?? Infinity) || a.name.localeCompare(b.name)), [tasks, query, sort]);
  const { onInputKeyDown, onResultsKeyDown } = useSearchKeys(inputRef, results);
  const searching = query.trim() !== '';
  const loading = tasks === null && !loadError;
  // Fi(count, query, { singular, plural }): read out after the search settles (`ma`, shown while searching: `yi`).
  const { announcement } = useSearchAnnouncement(rows.length, searching ? query.trim() : '', { singular: copy('singular'), plural: copy('plural') });
  // Vu `offered` (M = engine === "chat" || canCreate && coworkStartable; SourceRoutines passes it): Create with Claude
  // and the starter templates / Templates tab show only when offered.
  const keepAwakeKnown = useKeepAwakeAvailable(); // Qe = Bi(), c1e3f823e n
  const startingLabel = starting ? t('Starting…') : undefined;
  const sortItems = [['nextRun', 'Next run'], ['name', 'Name']].map(([value, label]) =>
    ({ label: t(label), checked: sort === value, checkedRole: 'radio', onSelect: () => onSortChange(value) }));
  // web-live-482626c0a9 ca58012f9-A9Ez4k_M.js#R: responsive auto-fill template grid, `aria-busy` while starting.
  const templates = <div aria-busy={startingTemplate !== null} className="w-full"><div className={`w-full ${ROUTINE_TEMPLATE_GRID_CLASS_LIVE}`}>
    {routineTemplates.map((template, index) => <RoutineTemplate key={template.id} template={template} busy={startingTemplate === template.id}
      disabled={(starting || startingTemplate !== null) && startingTemplate !== template.id} onSelect={() => onTemplate(template, index)} />)}
  </div></div>;
  // web-live-482626c0a9 c6aaaabfd-M1BipA_G.js#H/#R: Yours / Templates tabs in CdsPage header when offered.
  const tabs = offered ? <CdsTabs.Root className={starting ? 'opacity-50' : undefined} inert={starting} value={activeScope} onValueChange={setScope}>
    <CdsTabs.List activateOnFocus={false} aria-label={t('Scheduled tasks view')}>
      <CdsTabs.Tab id={`${tabsId}-yours`} value="yours">{t('Yours')}</CdsTabs.Tab>
      <CdsTabs.Tab id={`${tabsId}-templates`} value="templates">{t('Templates')}</CdsTabs.Tab>
    </CdsTabs.List>
  </CdsTabs.Root> : undefined;
  return <Page title={copy('title')} contentGap="lg"
    tabs={tabs}
    search={inTemplates ? undefined : { inputRef, value: query, onChange: onQueryChange, placeholder: copy('searchPlaceholder'), label: copy('searchLabel'),
      resultsId: !loading && rows.length > 0 ? resultsId : undefined, onInputKeyDown, autoFocusHeldQuery: false, disabledReason: startingLabel }}
    iconActions={inTemplates ? undefined : [{ key: 'sort', icon: 'Sort', label: t('Sort tasks'), items: sortItems, disabledReason: startingLabel }]}
    primaryAction={<CdsDropdown.Root>
      <CdsDropdown.TriggerButton ref={newTaskRef} variant="primary" busy={starting}>{t('New task')}</CdsDropdown.TriggerButton>
      {/* shared-18 et (NK): Create with Claude (icon Chat) when offered, then Set up manually (icon Settings). */}
      <CdsDropdown.Popup align="end">
        {offered && <CdsDropdown.Item icon="Chat" onClick={onCreateWithClaude}>{t('Create with Claude')}</CdsDropdown.Item>}
        <CdsDropdown.Item icon="Settings" onClick={onSetUpManually}>{t('Set up manually')}</CdsDropdown.Item>
      </CdsDropdown.Popup>
    </CdsDropdown.Root>}
    primaryActionCompactIcon="Add"
    status={starting ? t('Starting…') : !loading && !inTemplates && searching ? announcement : undefined}>
    <div role={offered ? 'tabpanel' : undefined} aria-labelledby={offered ? `${tabsId}-${activeScope}` : undefined} className="flex flex-col">
      {inTemplates ? <>
        {offered && templates}
        <div className="pb-6" />
      </> : <>
        {loadError && <div className="w-full mb-6"><CdsBanner role="status" variant="danger">{copy('loadFailed')}</CdsBanner></div>}
        {/* web-live-482626c0a9 ce3d817cd-CaSpDYle.js#Po: routine skeleton variant */}
        {loading && <LoadingGrid count={8} gridClassName={ROUTINE_GRID_CLASS_6} variant="routine" />}
        {!loading && !loadError && rows.length === 0 && (searching
          /* web-live-482626c0a9 ce3d817cd-CaSpDYle.js#Po (Ct): no search results + Clear search action (CdsEmptyState blocked on cds-core 4.16) */
          ? <div className="mt-4 flex flex-col items-start gap-md text-body text-secondary">
            <p id={noResultsId}>{copy('noSearchResults')}</p>
            <CdsButton variant="secondary" aria-describedby={noResultsId} onClick={() => onQueryChange('')}>{t('Clear search')}</CdsButton>
          </div>
          /* web-live-482626c0a9 ce3d817cd-CaSpDYle.js#So + #Po (Nt): stopwatch pictogram, empty copy, Set up manually, starter templates */
          : <div className="flex flex-col items-center gap-lg py-8">
            <div className="flex flex-col items-center gap-md text-body text-secondary">
              <RoutinePictogram asset={stopwatch} size="md" className="text-primary" />
              <p>{copy('emptyState')}</p>
              <CdsButton variant="secondary" onClick={onSetUpManually} disabled={starting} disabledReason={startingLabel ?? null}>{t('Set up manually')}</CdsButton>
            </div>
            {offered && <><RoutineDivider className="my-6" />{templates}</>}
          </div>)}
        {!loading && rows.length > 0 && <ul role="list" ref={results} id={resultsId} onKeyDown={onResultsKeyDown} aria-label={copy('plural')}
          inert={starting} aria-busy={starting} className={starting ? `${routineGridClass} opacity-50 transition-opacity` : routineGridClass}>
          {rows.map(task => <li key={task.id} className="h-full" onClick={event => { if (event.target.closest('[data-primary]')) onSelect(task.id); }}>
            <RoutineCard task={sourceRoutine(task)} title={task.name} statusChip={<RoutineStatus task={sourceRoutine(task)} />}
              statusDot={dots ? dots.get(task.id) : active(task) ? 'running' : task.runs[0]?.status === 'failed' ? 'failed' : undefined}
              isRunning={active(task) || busy === task.id} onRunNow={() => onRunNow(task)}
              onEdit={() => onEdit(task)} onDelete={() => onDelete(task)} />
          </li>)}
        </ul>}
        {/* web-live-482626c0a9 ce3d817cd-CaSpDYle.js#Po (ta) + c6aaaabfd-M1BipA_G.js#F: keep-awake footnote footer under non-empty list */}
        {!loading && rows.length > 0 && keepAwakeKnown && <div className="flex flex-wrap items-center gap-x-md gap-y-xs pt-xs text-footnote text-secondary last:mb-6">
          <p>{copy('keepAwakeHint')}</p>
          <KeepAwakeSwitch context="scheduled-task" />
        </div>}
        <div className="pb-6" />
      </>}
    </div>
  </Page>;
}

export function SourceRoutines({ call, onSession, onCreateWithClaude, onStartTemplate, coworkStartable = true, selectedId, onSelect: setSelectedId, onBack, executionProfile, models = [], bypassEnabled = false, sessions = [], sessionMetadata = {}, state = {} }) {
  const { tasks, error: loadError, reload } = useLocalRoutines(call, 'cowork');
  const [error, setError] = useState('');
  const [query, setQuery] = useState(''), [sort, setSort] = useState('nextRun');
  const [editing, setEditing] = useState(null), [deleting, setDeleting] = useState(null), [removeFiles, setRemoveFiles] = useState(true);
  const [busy, setBusy] = useState(null), [starting, setStarting] = useState(false), [startingTemplate, setStartingTemplate] = useState(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
  // library-pages r4-07: ccd3f68fe reports a failed run / enable / disable / delete / approval removal through addError
  // (shared-62 rP's toast), nothing in the page body. The message is the service's own when it has one, else the
  // official fallback from the scheduled copy table. `error` stays the form's (formError).
  const { addError } = useErrors();
  const fail = key => failure => { addError(failure?.message ? runErrorText(failure.message) : copy(key)); };
  const mutate = async request => {
    setError(''); setBusy(request.id ?? 'new');
    try { const result = await call('local-routines', request); await reload(); return result; }
    finally { setBusy(null); }
  };
  // The fallbacks are the scheduled copy table ccd3f68fe reads (shared-140 td): runFailed (shared-18 jX), updateFailed,
  // deleteFailed.
  const act = request => mutate(request).catch(fail(request.action === 'run' ? 'runFailed' : 'updateFailed'));
  const deleteFailed = fail('deleteFailed');
  // ccd3f68fe Zu Yr → updateScheduledTaskStatus(id, "deleted"): deleting a task archives the sessions its runs started
  // (deleteBody "Any sessions from this task will be archived."). Here the task goes first, then each finished run's
  // session is archived through the thread/archive request the sidebar's Archive uses (main.cjs announces the
  // session-list change to every window). A run still going keeps its session.
  const removeTask = async (task, files = false) => {
    await mutate({ action: 'delete', id: task.id, ...(files === true && { removeFiles: true }) });
    await archiveTaskSessions(call, task, sessions);
  };
  // Vu `offered` (`M = x === "chat" || t && j`): the engine here is Cowork and the desktop bridge creates tasks (t), so
  // it is whether a Cowork task can start (j; the host's coworkStartable: false when Cowork is off, CODE_DESKTOP_COWORK=0).
  // Zu then wires `onCreateWithClaude: tn ? mr : void 0` and shows the templates only when offered (coworkui-placeholder-02).
  const offered = coworkStartable !== false;
  // Vu `mr` (Create with Claude): the official prompt goes to a new Cowork task. The host's composer takes it when it
  // offers onCreateWithClaude (a returned promise holds "Starting…"); otherwise the new Cowork task opens without it.
  const createWithClaude = () => {
    if (!offered) return;
    const prompt = t(CREATE_WITH_CLAUDE_PROMPT);
    if (typeof onCreateWithClaude !== 'function') { onSession?.(null, { surface: 'cowork' }); return; }
    const pending = onCreateWithClaude(prompt);
    if (pending && typeof pending.then === 'function') {
      setStarting(true);
      Promise.resolve(pending).catch(error => addError(runErrorText(error?.message ?? String(error)))).finally(() => { if (live.current) setStarting(false); });
    }
  };
  // nu he / me: a template's prompt starts a new Cowork task (onStartTemplate: the host sends it from the Cowork home);
  // a translated prompt, or a host without onStartTemplate, becomes the Cowork composer's draft (onCreateWithClaude).
  const startTemplate = template => {
    if (!offered || startingTemplate !== null || starting) return;
    const prompt = templatePrompt(template);
    if (prompt.delivery === 'draft' || typeof onStartTemplate !== 'function') {
      if (typeof onCreateWithClaude === 'function') void Promise.resolve(onCreateWithClaude(prompt.text)).catch(error => addError(runErrorText(error?.message ?? String(error))));
      else onSession?.(null, { surface: 'cowork' });
      return;
    }
    setStartingTemplate(template.id); setStarting(true);
    Promise.resolve().then(() => onStartTemplate(prompt.text, { title: prompt.title })).catch(error => addError(runErrorText(error?.message ?? String(error))))
      .finally(() => { if (live.current) { setStartingTemplate(null); setStarting(false); } });
  };
  // w13-close-cowork-ui (approvals crossLane): the detail's "Always allowed" list (ps `t.approvedPermissions?.length && qe`,
  // qe = onRemoveApprovedPermission) lists the rules a run's "Allow for this task" kept (routine-approvals.mjs) and removes
  // one as ccd3f68fe Fr does: `removeApprovedPermission(e, n, r)` (task id, toolName, ruleContent), a failure reading
  // "Tool approval couldn’t be removed. You can try again." (E7Iiw03bQs; a toast, as the official `l(…)` = addError).
  const removeApproval = (task, toolName, ruleContent) => mutate({ action: 'remove-approval', id: task.id, toolName,
    ...(typeof ruleContent === 'string' && { ruleContent }) }).catch(() => addError(t('Tool approval couldn’t be removed. You can try again.')));
  const selected = tasks?.find(task => task.id === selectedId);
  // bugcheck-20261206 #41: a task saved without a folder runs in its scratch folder (local-routines.mjs scratchFolder), which
  // is no folder of the user's: the detail shows no Folder row and the edit form starts with no folder selected.
  const taskSource = selected && { ...sourceRoutine(selected), ...(selected.scratchFolder && { cwd: undefined }), approvedPermissions: listedApprovals(selected.approvedPermissions) };
  const runErrors = selected?.runs.filter(run => !run.threadId && run.error) ?? [];
  const home = useMemo(() => coworkHomeState(sessions, sessionMetadata, state), [sessions, sessionMetadata, state]);
  const dots = useMemo(() => scheduledTaskDots(tasks, home), [tasks, home]);
  // r4-06: the selected task's run sessions, mirrored into the official read-state store while its detail is open.
  const runThreadKey = (selected?.runs ?? []).map(run => run.threadId).filter(Boolean).join('\n');
  useEffect(() => {
    if (!runThreadKey) return undefined;
    const previous = sessionReadStore.getState().readState;
    sessionReadStore.setState({ readState: runReadState(previous, runThreadKey.split('\n'), home.readState) });
    return () => { sessionReadStore.setState({ readState: restoreReadState(sessionReadStore.getState().readState, previous, runThreadKey.split('\n')) }); };
  }, [runThreadKey, home.readState]);
  const runSessions = selected?.runs.filter(run => run.threadId).map(run => {
    const live = home.rows.find(row => row.sessionId === run.threadId);
    return { ...live, sessionId: run.threadId, createdAt: run.startedAt,
      origin: run.trigger === 'scheduled' ? 'scheduled_trigger' : 'force_run_trigger', ranOn: 'this_computer',
      lastActivityAt: run.finishedAt ?? run.startedAt,
      isRunning: ['starting', 'running'].includes(run.status),
      liveStatus: live?.liveStatus === 'awaiting' ? 'awaiting' : ['starting', 'running'].includes(run.status) ? 'running' : 'idle',
      error: run.status === 'failed' || run.status === 'interrupted' ? run.error ?? run.status : undefined,
      // R4i-routines RI2 (Y3-W5): ccd3f68fe ps shows a run's state through shared-18 $D (hasError: !!e.error, errorCategory:
      // e.errorCategory → UD → wD/Ft): an interrupted run is the official process_interrupted error, "Session was
      // interrupted", not the generic "Something went wrong" (2.42304.0 has no separate Interrupted label).
      ...(run.status === 'interrupted' && { errorCategory: 'process_interrupted' }) };
  }) ?? [];
  const editingSource = useMemo(() => editing?.id ? { ...sourceRoutine(editing), ...(editing.scratchFolder && { cwd: undefined }), userSelectedFolders: editing.cwd && !editing.scratchFolder ? [editing.cwd] : [], permissionMode: toFormPermission(editing.options.permission) } : undefined, [editing]);
  const initialValues = useMemo(() => ({ permissionMode: toFormPermission(executionProfile.permission), model: executionProfile.model }),
    [executionProfile.permission, executionProfile.model]);
  const existingNames = useMemo(() => new Set((tasks ?? []).map(task => task.name)), [tasks]);
  const deleteCopy = deleting ? deleteDialogCopy(deleting) : null;
  return <RoutineContext.Provider value={{ Menu: CurrentScheduledTaskMenu, copy: scheduledCopy, mutate, error: setError, formError: error, busy, task: selected, editingTask: editing, readState: home.readState, call, models, bypassEnabled, executionProfile }}>
    {/* library-fix (vertical scroll): the list is its own scroller inside the overflow-less .conversation column. */}
    <div className="surface-routines cds-root min-h-0 flex-1 overflow-y-auto overflow-x-hidden" data-density="comfortable" data-run-errors={runErrors.length > 0 ? '' : undefined}>
      {selectedId && tasks === null ? <p role="status" className="text-muted text-body p-md">{loadError || t('Loading…')}</p> : selected ? <>
        {/* U-21: a run that failed or was interrupted before it started a session has no History row (ccd3f68fe lists
            sessions and missed runs only). Its cause shows in one danger banner aligned with the page column (the detail's
            own `mx-auto w-full px-md md:px-8 max-w-5xl`), above the detail, in the interface language. */}
        {runErrors.length > 0 && <div className="mx-auto mt-4 w-full shrink-0 px-md md:px-8 lg:mt-6 max-w-5xl" data-routine-run-errors="">
          <CdsBanner variant="danger" role="alert">{runErrors.map(run => <p key={run.id} className="m-0">{date(run.startedAt)} · {runErrorText(run.error)}</p>)}</CdsBanner>
        </div>}
        {/* web-live-482626c0a9 cd04e5e07-BaOcnd4x.js#Od: detail page always renders the unified layout */}
        <RoutineDetail key={selected.id} unified scheduledTask={taskSource} sessions={runSessions} className={runErrors.length > 0 ? 'min-h-0 flex-1' : undefined}
          isRunning={active(selected) || busy === selected.id} isDeleting={busy === selected.id}
          onRunNow={() => act({ action: 'run', id: selected.id })}
          onEnable={() => act({ action: 'toggle', id: selected.id, enabled: true })}
          onDisable={() => act({ action: 'toggle', id: selected.id, enabled: false })}
          onEdit={() => setEditing(selected)} onRemoveApprovedPermission={(toolName, ruleContent) => removeApproval(selected, toolName, ruleContent)}
          canRemoveFiles onDelete={async files => {
            try { await removeTask(selected, files); setSelectedId(null); } catch (error) { deleteFailed(error); }
          }} onBack={onBack} onSessionOpen={onSession} sessionHrefPrefix="/cowork" />
      </> : <ScheduledTaskList tasks={tasks} loadError={loadError} dots={dots} query={query} onQueryChange={setQuery} sort={sort} onSortChange={setSort}
        busy={busy} starting={starting} startingTemplate={startingTemplate} onSelect={setSelectedId} onRunNow={task => act({ action: 'run', id: task.id })}
        onEdit={task => setEditing(task)} onDelete={task => { setRemoveFiles(true); setDeleting(task); }} onSetUpManually={() => setEditing({})}
        offered={offered} onCreateWithClaude={offered ? createWithClaude : undefined} onTemplate={startTemplate} />}
      {editing && <OriginalRoutineForm isOpen onClose={() => { setEditing(null); setError(''); }} existingNames={existingNames}
        editingTask={editingSource} initialValues={initialValues} initialSurface="chat" />}
      {/* ccd3f68fe Zu `_o`: k (CdsConfirmationDialog) open while a task is picked for deletion; it stays open (busy) until
          the delete settles (closeOnConfirm off), as the official Yr closes it with Vt(null) on success. */}
      {deleting && <CdsConfirmationDialog open onOpenChange={open => { if (!open && !busy) setDeleting(null); }} title={deleteCopy.title}
        description={deleteCopy.description} confirmLabel={deleteCopy.confirmLabel} confirmVariant="danger" onConfirm={async () => {
          try { await removeTask(deleting, removeFiles); if (selectedId === deleting.id) setSelectedId(null); setDeleting(null); } catch (error) { deleteFailed(error); }
        }}><RemoveTaskFilesCheckbox checked={removeFiles} onCheckedChange={setRemoveFiles} /></CdsConfirmationDialog>}
    </div>
  </RoutineContext.Provider>;
}
