// Scheduled task › "Always allowed" (Cowork port of the 0.3 page's approved permissions; 2.31226.0 ccd3f68fe _o's section:
// h2 "Always allowed" with CheckCircle, then a bg-surface-0 card of Co rule rows, each with Remove approval). The official
// section only shows for a task without a permission mode; every local task has one, so 0.1 draws the same section under
// the detail, with the official Co rows, whenever the task keeps rules. Rules come from "Allow for all scheduled runs"
// (electron/cowork-runtime/scheduled-allows.mjs); removing one is local-routines 'remove-approval'.
import React from 'react';
import { Co as RuleRow } from './generated/current-chat/ccd3f68fe-CZhDe3qc.js';
import { tt as sectionTitle } from './generated/current-chat/c9e1458cd-C-OdbuDq.js';
import { Px as PageColumn } from './generated/current-chat/shared-18-DaJGQi6_.js';
import { Icon } from './icons';
import { listedApprovals, ruleKey } from '../electron/cowork-runtime/scheduled-allows.mjs';
import { t } from '../electron/i18n/index.mjs';

export function SourceRoutineApprovals({ task, busy = false, onRemove }) {
  const rules = listedApprovals(task);
  if (!rules.length) return null;
  return <PageColumn narrow className="pb-6"><div data-routine-approvals="">
    <h2 className={`flex items-center gap-1.5 mb-3 ${sectionTitle}`}>{t('Always allowed')}<Icon name="CheckCircle" size={20} /></h2>
    <div className="bg-surface-0 rounded-lg divide-y divide-border-300">
      {rules.map(rule => <RuleRow key={ruleKey(rule)} rule={rule} removeWithheld={false} onRemove={() => { if (!busy) onRemove?.(ruleKey(rule)); }} />)}
    </div>
  </div></PageColumn>;
}
