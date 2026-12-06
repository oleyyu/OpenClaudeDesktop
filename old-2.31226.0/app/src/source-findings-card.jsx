// Native 0.1 Review Findings card for ReportFindings tool calls (zero 0.2 generated slice imports).
// Uses review-findings-model.mjs + 0.1 native components & CSS tokens.
import React, { createContext, useContext, useMemo, useState } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { fixFindingsPrompt, reportedFindings } from './review-findings-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';

export const FindingsCardHost = createContext(null);

export function reportFindingsCardTool(item, cwd = null) {
  const list = reportedFindings(item, cwd);
  return list && list.length > 0 ? { id: item.id, findings: list } : null;
}

export function SourceFindingsCard({ item, cwd = null, sessionKey = null, onApplyFixes, onWalkThrough, onOpenFinding }) {
  const outer = useContext(FindingsCardHost);
  const host = outer && (!sessionKey || outer.sessionKey === sessionKey) ? outer : null;
  const findings = useMemo(() => reportedFindings(item, cwd ?? host?.cwd ?? null), [item, cwd, host?.cwd]);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  if (!findings || findings.length === 0) return null;

  const toggle = (id) => setExpandedIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const handleApply = () => {
    const prompt = fixFindingsPrompt(findings);
    if (onApplyFixes) onApplyFixes(prompt, findings);
    else if (host?.applyFixes) host.applyFixes(prompt, findings);
    else host?.prefill?.(prompt);
  };

  const handleViewFinding = (finding) => {
    if (onOpenFinding) onOpenFinding(finding);
    else if (host?.openFinding) host.openFinding(finding);
  };

  return (
    <section
      className="source-message"
      data-transcript-item-id={item.id}
      data-cds="FindingsCard"
      aria-label={t('Code review findings')}
      style={{
        border: '1px solid var(--cds-border, var(--app-line))',
        borderRadius: 10,
        background: 'var(--cds-surface-0, var(--app-bg))',
        overflow: 'hidden',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderBottom: '1px solid var(--cds-border, var(--app-line))',
          background: 'var(--cds-surface-1, var(--app-bg))',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Icon name="WarningCircle" size={15} />
          <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--cds-text-primary, var(--app-ink))' }}>
            {t('Review result')} · {tn(findings.length, '{count} finding', '{count} findings', { count: findings.length })}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {(onWalkThrough || host?.walkThrough) && (
            <SourceSettingsButton size="sm" variant="secondary" onClick={() => (onWalkThrough ?? host.walkThrough)(findings)}>
              {t('View in diff')}
            </SourceSettingsButton>
          )}
          {(onApplyFixes || host?.applyFixes || host?.prefill) && (
            <SourceSettingsButton size="sm" variant="primary" disabled={host?.running === true} onClick={handleApply}>
              {t('Apply fixes')}
            </SourceSettingsButton>
          )}
        </div>
      </header>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {findings.map((finding, index) => {
          const open = expandedIds.has(finding.id);
          const badge = finding.verdict || finding.category || finding.outcome;
          return (
            <div
              key={finding.id}
              style={{
                borderTop: index > 0 ? '1px solid var(--cds-border, var(--app-line))' : undefined,
                padding: '8px 12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggle(finding.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0, textAlign: 'left' }}
                >
                  <Icon name={open ? 'CaretDown' : 'CaretRight'} size={12} />
                  <span style={{ fontSize: 13, color: 'var(--cds-text-primary, var(--app-ink))', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {finding.summary}
                  </span>
                </button>
                {badge && (
                  <span
                    style={{
                      fontSize: 11,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: 'var(--cds-fill-ghost-hover, rgba(128,128,128,0.12))',
                      color: 'var(--cds-text-secondary, var(--app-muted))',
                      flexShrink: 0,
                    }}
                  >
                    {badge}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3, paddingLeft: 18, fontSize: 12, color: 'var(--cds-text-muted, var(--app-muted))' }}>
                <span style={{ fontFamily: 'var(--cds-font-mono, ui-monospace, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {finding.file}:{finding.line}
                </span>
                {(onOpenFinding || host?.openFinding) && (
                  <button
                    type="button"
                    onClick={() => handleViewFinding(finding)}
                    style={{ fontSize: 11, color: 'var(--cds-text-secondary, var(--app-muted))', textDecoration: 'underline', flexShrink: 0 }}
                  >
                    {t('View')}
                  </button>
                )}
              </div>
              {open && finding.detail && (
                <div style={{ marginTop: 6, paddingLeft: 18, fontSize: 12, color: 'var(--cds-text-secondary, var(--app-muted))', whiteSpace: 'pre-wrap' }}>
                  {finding.detail}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
