// Native 0.1 collapsible right-side Session Rail (zero 0.2 generated slice imports).
// Shows Context Usage breakdown (`context-usage`), Changes summary (`SourceGitRail`),
// Computer Use active/grants indicator, Connectors summary, and Session Metadata (`session-rail-meta`).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceGitRail } from './source-git-rail.jsx';
import { buildContextUsageReport } from './context-breakdown-model.mjs';
import { loadLocalSessionRecord, railFolders } from './session-rail-meta-model.mjs';
import { folderName } from './host-path-model.mjs';
import { revealInFileManagerLabel } from './file-manager-labels.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-session-rail.css';

function formatTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function RailSection({ title, icon, badge = null, defaultOpen = true, children, testId }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="ssr-section" data-rail-section={testId}>
      <button type="button" className="ssr-section-head" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <Icon name={open ? 'CaretDown' : 'CaretRight'} size={12} className="ssr-caret" />
        {icon && <Icon name={icon} size={14} className="ssr-section-icon" />}
        <span className="ssr-section-title">{title}</span>
        {badge !== null && <span className="ssr-section-badge">{badge}</span>}
      </button>
      {open && <div className="ssr-section-body">{children}</div>}
    </section>
  );
}

/** Reads `context-usage` IPC and combines with live token usage to render the breakdown card. */
function ContextUsageSection({ call, sessionId, cwd, tokenUsage, model, refreshKey = 0, onCompact }) {
  const [hostUsage, setHostUsage] = useState(null);
  useEffect(() => {
    if (!call || !sessionId) { setHostUsage(null); return undefined; }
    let live = true;
    Promise.resolve(call('context-usage', { threadId: sessionId, cwd: cwd || undefined }))
      .then(result => { if (live) setHostUsage(result && typeof result === 'object' ? result : null); })
      .catch(() => { if (live) setHostUsage(null); });
    return () => { live = false; };
  }, [call, sessionId, cwd, refreshKey]);

  const report = useMemo(() => {
    const windowSize = tokenUsage?.modelContextWindow ?? hostUsage?.window ?? null;
    const totalTokens = tokenUsage?.last?.totalTokens ?? hostUsage?.totalTokens ?? null;
    if (!windowSize) return null;
    return buildContextUsageReport({
      window: windowSize,
      totalTokens,
      autoCompactThreshold: hostUsage?.autoCompactThreshold ?? null,
      autocompactSource: hostUsage?.autocompactSource,
      model: model || hostUsage?.model || '',
      categories: hostUsage?.categories ?? {},
      memoryFiles: hostUsage?.memoryFiles ?? [],
      mcpTools: hostUsage?.mcpTools ?? [],
      agents: hostUsage?.agents ?? [],
      sources: hostUsage?.sources ?? {},
    });
  }, [tokenUsage, hostUsage, model]);

  if (!report) return null;

  const pct = Math.min(100, Math.max(0, report.percentage));
  const usedRows = report.categories.filter(cat => cat.kind !== 'free');

  return (
    <RailSection title={t('Context')} icon="UsageGaugeMiddle" badge={`${pct}%`} testId="context">
      <div className="ssr-meter-wrap" aria-label={t('Context usage: {pct}%', { pct })}>
        <div className="ssr-meter-track">
          <div className="ssr-meter-fill" data-warn={pct >= 80 ? 'true' : undefined} style={{ width: `${pct}%` }} />
        </div>
        <div className="ssr-meter-meta">
          <span>{formatTokens(report.totalTokens)} / {formatTokens(report.maxTokens)}</span>
          {onCompact && <button type="button" className="ssr-inline-link" onClick={onCompact}>{t('Compact conversation')}</button>}
        </div>
      </div>
      <div className="ssr-facts">
        {usedRows.map(cat => (
          <div key={cat.name} className="ssr-fact-row">
            <span className="ssr-fact-label">
              {t(cat.name)}{cat.estimated ? ' ~' : ''}
            </span>
            <span className="ssr-fact-value">{formatTokens(cat.tokens)}</span>
          </div>
        ))}
      </div>
    </RailSection>
  );
}

/** Shows live computer-use activity and session grants with one-click revoke / stop. */
function ComputerUseSection({ call, sessionId, activeComputerUse, onStopComputerUse }) {
  const [grants, setGrants] = useState([]);

  const reload = useCallback(() => {
    if (!call || !sessionId) return;
    Promise.resolve(call('computer-use:grants', { sessionId }))
      .then(res => {
        const apps = res?.ok && Array.isArray(res.result?.apps) ? res.result.apps : [];
        setGrants(apps);
      })
      .catch(() => setGrants([]));
  }, [call, sessionId]);

  useEffect(() => { reload(); }, [reload, activeComputerUse]);

  const revoke = async (bundleId) => {
    if (!call) return;
    await call('computer-use:revoke', { sessionId, bundleId }).catch(() => {});
    reload();
  };

  if (!activeComputerUse && grants.length === 0) return null;

  return (
    <RailSection
      title={t('Computer use')}
      icon="Computer"
      badge={activeComputerUse ? t('Active') : grants.length ? String(grants.length) : null}
      testId="computer-use"
    >
      {activeComputerUse && (
        <div className="ssr-cu-active">
          <span className="ssr-cu-dot" aria-hidden="true" />
          <span className="ssr-cu-status">{t('Using your computer')}</span>
          {onStopComputerUse && (
            <SourceSettingsButton size="sm" variant="danger" onClick={onStopComputerUse}>
              {t('Stop')}
            </SourceSettingsButton>
          )}
        </div>
      )}
      {grants.length > 0 && (
        <div className="ssr-grants">
          <div className="ssr-subhead">{t('Allowed apps')}</div>
          {grants.map(app => (
            <div key={app.bundleId} className="ssr-grant-row">
              <span className="ssr-grant-name" title={app.bundleId}>{app.displayName || app.bundleId}</span>
              <button
                type="button"
                className="ssr-icon-btn"
                aria-label={t('Remove {app} from allowed apps', { app: app.displayName || app.bundleId })}
                onClick={() => void revoke(app.bundleId)}
              >
                <Icon name="X" size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </RailSection>
  );
}

/** Displays session metadata from `session-rail-meta` (folder, worktree, branch, extra folders). */
function MetadataSection({ call, sessionId, cwd }) {
  const [record, setRecord] = useState(null);

  useEffect(() => {
    if (!call || !sessionId) { setRecord(null); return undefined; }
    let live = true;
    loadLocalSessionRecord(call, sessionId, cwd).then(next => { if (live) setRecord(next); });
    return () => { live = false; };
  }, [call, sessionId, cwd]);

  const folders = useMemo(() => (record ? railFolders(record) : cwd ? { originCwd: cwd, workingDir: cwd } : null), [record, cwd]);
  if (!folders) return null;

  const reveal = (path) => { if (call && path) void call('reveal-path', { path }).catch(() => {}); };

  return (
    <RailSection title={t('Workspace')} icon="Folder" testId="workspace">
      <div className="ssr-facts">
        <div className="ssr-fact-row">
          <span className="ssr-fact-label">{t('Folder')}</span>
          <button type="button" className="ssr-fact-link" title={folders.workingDir} onClick={() => reveal(folders.workingDir)} aria-label={revealInFileManagerLabel()}>
            {folderName(folders.workingDir)}
          </button>
        </div>
        {record?.worktreePath && (
          <div className="ssr-fact-row">
            <span className="ssr-fact-label">{t('Worktree')}</span>
            <span className="ssr-fact-value">{record.worktreeRemoved ? t('Removed') : t('Active')}</span>
          </div>
        )}
        {record?.branch && (
          <div className="ssr-fact-row">
            <span className="ssr-fact-label">{t('Branch')}</span>
            <span className="ssr-fact-value ssr-mono" title={record.branch}>{record.branch}</span>
          </div>
        )}
        {Array.isArray(record?.additionalDirectories) && record.additionalDirectories.length > 0 && (
          <div className="ssr-fact-row">
            <span className="ssr-fact-label">{t('Added folders')}</span>
            <span className="ssr-fact-value">{tn(record.additionalDirectories.length, '{count} folder', '{count} folders', { count: record.additionalDirectories.length })}</span>
          </div>
        )}
      </div>
    </RailSection>
  );
}

export function SourceSessionRail({
  open = false,
  onClose,
  call,
  sessionId,
  cwd,
  model,
  tokenUsage = null,
  refreshKey = 0,
  gitStatus = null,
  gitComparison = null,
  onOpenChanges,
  onGitAction,
  gitBusy = false,
  responding = false,
  activeComputerUse = null,
  onStopComputerUse,
  onCompact,
  connectors = null,
}) {
  if (!open || !sessionId) return null;

  return (
    <aside className="ssr-rail" aria-label={t('Session details')} data-session-rail={sessionId}>
      <header className="ssr-header">
        <span className="ssr-header-title">{t('Session')}</span>
        {onClose && (
          <button type="button" className="ssr-icon-btn" aria-label={t('Close session panel')} onClick={onClose}>
            <Icon name="X" size={14} />
          </button>
        )}
      </header>
      <div className="ssr-scroll">
        <ContextUsageSection
          call={call}
          sessionId={sessionId}
          cwd={cwd}
          tokenUsage={tokenUsage}
          model={model}
          refreshKey={refreshKey}
          onCompact={onCompact}
        />
        {gitStatus && (
          <div className="ssr-git-wrap">
            <SourceGitRail
              status={gitStatus}
              comparison={gitComparison}
              onOpenChanges={onOpenChanges}
              onAction={onGitAction}
              busy={gitBusy}
              responding={responding}
            />
          </div>
        )}
        <ComputerUseSection
          call={call}
          sessionId={sessionId}
          activeComputerUse={activeComputerUse}
          onStopComputerUse={onStopComputerUse}
        />
        {connectors && connectors.count > 0 && (
          <RailSection title={t('Connectors')} icon="Connectors" badge={String(connectors.count)} defaultOpen={false} testId="connectors">
            <div className="ssr-facts">
              {connectors.needReconnect > 0 && (
                <div className="ssr-fact-row">
                  <span className="ssr-fact-label">{t('Needs attention')}</span>
                  <span className="ssr-fact-value">{connectors.needReconnect}</span>
                </div>
              )}
              {connectors.onOpen && (
                <SourceSettingsButton size="sm" variant="secondary" onClick={connectors.onOpen}>
                  {t('Manage connectors')}
                </SourceSettingsButton>
              )}
            </div>
          </RailSection>
        )}
        <MetadataSection call={call} sessionId={sessionId} cwd={cwd} />
      </div>
    </aside>
  );
}
