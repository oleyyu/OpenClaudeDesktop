// Native 0.1 /btw side-chat pane (zero 0.2 generated slice imports).
// Uses 0.1's native SourceMenu, SourceTranscript, SourceMessage, SourceApproval, SourceComposer,
// SourceQueuedMessages, SourceTurnError, SourceTranscriptStatus, and 0.1 CSS tokens.
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from './icons';
import { SourceMenu } from './source-menu.jsx';
import { SourceTranscript } from './source-transcript.jsx';
import { SourceTranscriptEmpty, SourceTranscriptLoadFailure } from './source-transcript-states.jsx';
import { SourceLoadingPane } from './source-pane-states.jsx';
import { SourceMessage, SourceApproval, SourcePlanHandoffCard } from './source-session.jsx';
import { SourceComposer } from './source-composer.jsx';
import { SourceQueuedMessages } from './source-queued-messages.jsx';
import { lastDequeueable } from './queued-messages-model.mjs';
import { btwDrafts, rememberBtwFocus, useBtwFocusIntent } from './use-btw-pane.jsx';
import { ownBtwItems } from './btw-pane-controller.mjs';
import { groupFileTools } from './file-tool-model.mjs';
import { useMcpAppRowGrouping } from './source-mcp-app.jsx';
import { isItemStreaming, ownerThreadId } from './state.js';
import { visibleApprovals, isPlanReviewRequest } from './approval-draft-model.mjs';
import { approvalItem, planHandoff } from './approval-card-model.mjs';
import { CardComposerContext } from './use-card-hotkeys.js';
import { t, tn } from '../electron/i18n/index.mjs';
import { SourceTurnError } from './source-turn-error.jsx';
import { SourceTranscriptStatus } from './source-transcript-status.jsx';
import { turnErrorPlacements } from './turn-error-model.mjs';
import { btwSessionNotice, btwNoticeDismissals, sendFailureToasts } from './btw-session-notice-model.mjs';
import { useReportShownSession } from './btw-read-state.mjs';
import './source-btw-pane.css';

function paneOwnsFocus(node) {
  const active = node?.ownerDocument?.activeElement;
  return !!(node && active && node.contains(active));
}

export function SourceBtwTabs({ tabs, activeId, state, pending, onSelect, onClose, onReselect,
  menu = null, onUnpin, onDetach, activeDetached, onYield }) {
  const fallback = t('Side chat');
  const [detaching] = useState(() => new Set());
  const [menuState, setMenuState] = useState(null); // { id, anchor }
  const seen = useRef({ id: activeId, detached: activeDetached, tabs });
  const yieldTo = useRef(onYield);
  yieldTo.current = onYield;

  useEffect(() => {
    const prior = seen.current;
    seen.current = { id: activeId, detached: activeDetached, tabs };
    if (prior.id !== activeId || prior.detached !== false || activeDetached !== true) return;
    if (detaching.delete(activeId) && !btwDrafts.get(activeId).trim()) yieldTo.current?.(activeId, prior.tabs);
  }, [activeId, activeDetached, tabs, detaching]);

  const activeEntry = menuState ? menu?.get(menuState.id) : null;

  return (
    <div className="btw-tabs" role="tablist" aria-label={t('Side chat tabs')}>
      {tabs.map((tab, index) => {
        const label = tab.name && tab.name !== fallback
          ? tab.name.startsWith('btw: ') ? tab.name.slice(5) : tab.name
          : tabs.length === 1 ? fallback : t('Side chat {n}', { n: index + 1 });
        const selected = tab.id === activeId;
        const working = !!state.active[tab.id];
        const closable = !working && !pending[tab.id];
        const entry = menu?.get(tab.id);
        const hasMenu = !!(entry && (entry.pinned || entry.detachable));
        return (
          <div key={tab.id} className={`btw-tab${selected ? ' btw-tab-active' : ''}`} role="presentation">
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              className="btw-tab-btn"
              onClick={() => (selected ? onReselect?.() : onSelect?.(tab.id))}
              onContextMenu={(event) => {
                if (!hasMenu) return;
                event.preventDefault();
                setMenuState({ id: tab.id, anchor: event.currentTarget });
              }}
            >
              {working && <span className="btw-tab-dot" aria-label={t('Working')} />}
              <span className="btw-tab-label">{label}</span>
            </button>
            {hasMenu && (
              <button
                type="button"
                className="btw-tab-action"
                aria-label={t('Side chat actions')}
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuState(prev => (prev?.id === tab.id ? null : { id: tab.id, anchor: event.currentTarget }));
                }}
              >
                <Icon name="DotsHorizontal" size={12} />
              </button>
            )}
            {closable && (
              <button
                type="button"
                className="btw-tab-action"
                aria-label={t('Close side chat')}
                onClick={(event) => { event.stopPropagation(); onClose?.(tab.id); }}
              >
                <Icon name="X" size={12} />
              </button>
            )}
          </div>
        );
      })}
      {menuState && activeEntry && (activeEntry.pinned || activeEntry.detachable) && (
        <SourceMenu.Popup anchor={menuState.anchor} side="bottom" align="start" label={t('Side chat actions')} onClose={() => setMenuState(null)}>
          {activeEntry.pinned && (
            <SourceMenu.Item onClick={() => { setMenuState(null); onUnpin?.(menuState.id); }}>
              {t('Unpin')}
            </SourceMenu.Item>
          )}
          {activeEntry.detachable && (
            <SourceMenu.Item onClick={() => {
              const id = menuState.id;
              setMenuState(null);
              detaching.add(id);
              onDetach?.(id, () => detaching.delete(id));
            }}>
              {t('Detach to top level')}
            </SourceMenu.Item>
          )}
        </SourceMenu.Popup>
      )}
    </div>
  );
}

export function SourceBtwPane(props) {
  const { sessionId, meta, tabs, state, pending = {}, tabPending = pending, stopping = {}, onStop, onSelect, onCloseTab,
    tabMenu = null, onUnpinTab, onDetachTab, onYieldTab, headerCenter, controls, onError } = props;
  const root = useRef(null), input = useRef(null), running = !!state.active[sessionId];
  useReportShownSession(sessionId);
  return (
    <aside ref={root} className="source-file-panel detail-panel btw-pane" data-side-session-pane={sessionId} aria-label={t('Side chat')}
      onKeyDown={event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229 || event.target.closest?.('[role="menu"],[role="dialog"]')) return;
        event.stopPropagation();
        if (running && !stopping[sessionId]) { event.preventDefault(); if (!event.repeat) void onStop(sessionId).catch(error => onError(error.message)); }
      }}>
      <header className="source-pane-header" data-pane-header="session">
        <SourceBtwTabs tabs={tabs} activeId={sessionId} state={state} pending={tabPending} onSelect={onSelect}
          onClose={id => onCloseTab(id, paneOwnsFocus(root.current))} onReselect={() => input.current?.focus()}
          menu={tabMenu} onUnpin={onUnpinTab} onDetach={onDetachTab} activeDetached={meta ? meta.lineageDetached === true : undefined}
          onYield={(id, order) => onYieldTab?.(id, paneOwnsFocus(root.current), order)} />
        {headerCenter}{controls}
      </header>
      <SourceBtwContent key={sessionId} {...props} root={root} input={input} />
    </aside>
  );
}

export function SourceBtwContent({ sessionId, meta, thread, state, connected, pending = {}, stopping = {}, root, input,
  queueEnabled = false, queueState, queueEpoch, queues,
  planAnswered, planBusy = false, onImplementPlan, onStayPlan, permissionHints = false,
  onLoad, onSend, onStop, approvalRuntime, respond, onOpenFile, onError, onOpenLink, onOpenSettings, onEditConfig }) {
  const draftRef = useRef(false), load = useRef(onLoad); load.current = onLoad;
  const draft = useSyncExternalStore(btwDrafts.subscribe, () => btwDrafts.get(sessionId), () => '');
  draftRef.current = !!draft.trim();
  const composer = useMemo(() => ({ composerRef: input, draftRef }), [input]);
  const running = !!state.active[sessionId];
  const [read, setRead] = useState({ id: null, pending: false, error: null });
  const [retry, setRetry] = useState(0);
  const reading = read.id !== sessionId || read.pending, readError = read.id === sessionId ? read.error : null;

  const groupRows = useMcpAppRowGrouping(sessionId);
  const ownItems = ownBtwItems(state.items[sessionId], meta);
  const rows = groupRows(groupFileTools, ownItems);
  const ownedApprovals = state.approvals.filter(request => ownerThreadId(state, request.params?.threadId) === sessionId);
  const approvals = visibleApprovals(ownedApprovals);
  const planReview = approvals.some(request => isPlanReviewRequest(request) && request.params?.inputWithheld !== true);
  const pendingItems = new Set(approvals.map(request => request.params?.itemId).filter(Boolean));
  const priorRunning = useRef({ sessionId, running });

  useEffect(() => {
    if (priorRunning.current.sessionId === sessionId && priorRunning.current.running && !running) setRetry(value => value + 1);
    priorRunning.current = { sessionId, running };
  }, [sessionId, running]);

  useEffect(() => {
    if (!sessionId || !connected) return;
    let live = true; setRead({ id: sessionId, pending: true, error: null });
    load.current(sessionId).then(() => { if (live) setRead({ id: sessionId, pending: false, error: null }); }, error => { if (live) setRead({ id: sessionId, pending: false, error }); });
    return () => { live = false; };
  }, [sessionId, connected, state.approvalConnectionId, state.approvalConnectionEpoch, retry]);

  const focusIntent = useBtwFocusIntent(sessionId);
  useEffect(() => {
    if (!focusIntent || planReview) return;
    const node = input.current;
    if (!node || node.isConnected === false || thread?.archived) return;
    if (node.closest && node.closest('[data-side-session-pane]')?.getAttribute('data-side-session-pane') !== sessionId) return;
    node.focus?.();
  }, [focusIntent, planReview, input, sessionId, thread?.archived]);

  const queueView = queueState?.epoch === queueEpoch ? queueState : null;
  const queued = queueView?.queue, pendingSteers = queueView?.pending ?? [];
  const handoff = connected && !reading && !readError && !thread?.archived ? planHandoff({
    items: ownItems, permission: meta?.btw?.permission, hints: permissionHints, running,
    waiting: approvals.length > 0 || (pending[sessionId] && !planBusy) || !!queueView?.busy || queued?.entries.length > 0,
    turnErrors: state.turnErrors?.[sessionId], answered: new Set([meta?.btw?.planAnsweredTurnId,
      planAnswered && planAnswered.epoch === queueEpoch ? planAnswered.turnId : null]) }) : null;
  const composerHidden = planReview || !!handoff;
  const turnErrors = state.turnErrors?.[sessionId];
  const turnErrorView = turnErrorPlacements(ownItems, turnErrors, { activeTurnId: state.active[sessionId] });
  const dismissals = useSyncExternalStore(btwNoticeDismissals.subscribe, btwNoticeDismissals.getSnapshot, btwNoticeDismissals.getSnapshot);
  const current = btwSessionNotice({ threadError: state.errors?.[sessionId] });
  const notice = current && dismissals.get(sessionId) !== current.key ? current : null;
  const noticeKey = useRef(null); noticeKey.current = notice?.key ?? null;

  const dismissNotice = () => {
    btwNoticeDismissals.dismiss(sessionId, notice?.key);
    if (input.current?.isConnected) input.current.focus();
    else rememberBtwFocus(sessionId);
  };

  const queueAction = action => void action().catch(error => onError(error.message));
  const editQueued = id => queueAction(async () => { await queues.remove(sessionId, id, true); input.current?.focus(); });
  const submit = async options => {
    const text = btwDrafts.get(sessionId).trim();
    if (!text || composerHidden || pending[sessionId] || (running && !queueEnabled)) return;
    btwDrafts.set(sessionId, '');
    const before = noticeKey.current;
    try { await onSend(sessionId, text, options); }
    catch (error) {
      btwDrafts.restore(sessionId, text);
      if (sendFailureToasts({ before, after: noticeKey.current })) onError(error.message);
    }
  };

  return (
    <div className="btw-body">
      <div className="btw-scroll">
        {readError && !rows.length ? <SourceTranscriptLoadFailure onRetry={() => setRetry(value => value + 1)} />
          : reading && !rows.length ? <SourceLoadingPane label={t('Loading session')} />
          : !rows.length ? <SourceTranscriptEmpty />
          : (
            <SourceTranscript sessionKey={`btw:${sessionId}`} responding={running} ready={!reading}>
              {rows.map((item, index) => {
                const variant = item.turnId && turnErrorView.get(item.turnId);
                const failure = variant && rows.findLastIndex(row => row.turnId === item.turnId) === index;
                return (
                  <React.Fragment key={item.id}>
                    <SourceMessage item={item} sessionKey={sessionId} cwd={thread?.cwd} isStreaming={isItemStreaming(state, sessionId, item)}
                      turnStart={index === 0 || rows[index - 1].turnId !== item.turnId}
                      pendingApprovalItemIds={pendingItems} onOpenFileRef={onOpenFile} />
                    {failure && (
                      <SourceTurnError key={`${sessionId}:${item.turnId}:${variant}`} error={turnErrors[item.turnId]} turnId={item.turnId} variant={variant}
                        onOpenSettings={variant === 'card' ? onOpenSettings : undefined} onOpenLink={variant === 'card' ? onOpenLink : undefined}
                        onEditConfig={variant === 'card' ? onEditConfig : undefined} model={meta?.model || ''} />
                    )}
                  </React.Fragment>
                );
              })}
              <SourceTranscriptStatus sessionKey={sessionId} ready={!reading} turnId={state.active[sessionId]}
                turnStats={state.turnStats?.[sessionId]} items={state.items[sessionId]} itemPhases={state.itemPhases?.[sessionId]}
                connected={connected} running={running} stopping={!!stopping[sessionId]} sending={!!pending[sessionId] && !running}
                waiting={ownedApprovals.length > 0} approvalVisible={ownedApprovals.length > 0} />
            </SourceTranscript>
          )}
      </div>
      <div className="btw-footer" data-approval-hotkey-scope={`btw:${sessionId}`}>
        {notice && (
          <SourceTurnError key={`${sessionId}:${notice.key}`} error={notice.error} turnId={notice.turnId} variant="card" onDismiss={dismissNotice}
            onOpenSettings={onOpenSettings} onOpenLink={onOpenLink} onEditConfig={onEditConfig} model={meta?.model || ''} />
        )}
        <CardComposerContext.Provider value={composer}>
          {approvals.map(request => (
            <SourceApproval key={request.bridgeApproval.instanceId} runtime={approvalRuntime} request={request} item={approvalItem(request, ownItems)}
              sessionKey={sessionId} cwd={thread?.cwd} onOpenFileRef={onOpenFile}
              getVisibleThreadId={() => root.current?.isConnected ? request.params?.threadId : null}
              respond={payload => respond(request, payload)} isActive={connected} planTarget="acceptEdits" planAcceptModes={['acceptEdits']} bypassAvailable={false} />
          ))}
          {handoff && (
            <SourcePlanHandoffCard key={`handoff:${handoff.turnId}`} handoffKey={`btw:${sessionId}:${handoff.turnId}`} target="acceptEdits" acceptModes={['acceptEdits']}
              captureHotkeys busy={planBusy} isActive={connected}
              onImplement={target => void onImplementPlan(sessionId, handoff.turnId, target).catch(error => onError(error.message))}
              onStay={() => void Promise.resolve(onStayPlan(sessionId, handoff.turnId)).catch(error => onError(error.message))} />
          )}
        </CardComposerContext.Provider>
        <div className={composerHidden ? 'btw-composer-hidden' : 'btw-composer-wrap'} data-btw-composer-hidden={composerHidden ? 'true' : undefined}>
          {pendingSteers.length > 0 && (
            <div className="sqm-band" data-pending-steers="" data-count={pendingSteers.length} role="status">
              <div className="sqm-row sqm-single">
                <span className="sqm-count">{tn(pendingSteers.length, 'Sending after the next step', '{count} messages sending after the next step', { count: pendingSteers.length })}</span>
                <span className="sqm-preview">{pendingSteers.map(entry => entry.preview).join(' · ')}</span>
              </div>
            </div>
          )}
          {queued && (
            <SourceQueuedMessages key={sessionId} entries={queued.entries} lockedIds={queueView.busy ? queued.entries.map(entry => entry.id) : []}
              steeringId={queueView.steeringId} onCancel={connected && !thread?.archived && !queueView.busy ? id => queueAction(() => queues.remove(sessionId, id)) : undefined}
              onEdit={connected && !thread?.archived && !queueView.busy ? editQueued : undefined}
              onClearAll={connected && !thread?.archived && !queueView.busy ? () => queueAction(() => queues.clear(sessionId)) : undefined}
              onSteer={connected && !thread?.archived && running && !queueView.busy ? id => queueAction(() => queues.promote(sessionId, id)) : undefined}
              onReorder={connected && !thread?.archived && !queueView.busy ? (from, to) => queueAction(() => queues.reorder(sessionId, from, to)) : undefined} />
          )}
          <SourceComposer key={sessionId} embedded isPanelActive={false} draft={draft}
            setDraft={value => btwDrafts.set(sessionId, typeof value === 'function' ? value(btwDrafts.get(sessionId)) : value)}
            textarea={input} onSubmit={submit} onStop={() => void onStop(sessionId).catch(error => onError(error.message))}
            running={running} sending={!!pending[sessionId]} stopping={!!stopping[sessionId]}
            editable={!thread?.archived} canSubmit={!composerHidden && connected && !reading && !readError && !queueView?.busy}
            queueEnabled={queueEnabled}
            onEmptyArrowUp={connected && !thread?.archived && !queueView?.busy && lastDequeueable(queued) ? () => { editQueued(lastDequeueable(queued).id); return true; } : undefined}
            commandScope={`btw:${sessionId}`} workdir={thread?.cwd}
            placeholder={t('Reply in this session…')} permission={meta?.btw?.permission} folderMenu={false} />
        </div>
      </div>
    </div>
  );
}
