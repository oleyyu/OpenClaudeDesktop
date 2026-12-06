// Scheduled tasks › the "Keep awake" banner (Cowork port; 0.3 keep-awake-model.mjs). The 2.31226.0 Scheduled page puts it
// above the list: ccd3f68fe `Bi = s("div",{className:"w-full mb-6",children:s(Gn /*CdsBanner*/,{className:"!w-full …",
// action: s("div",{className:"flex items-center pr-md",children:s(Oa,{size:"md",context:"scheduled-task"})}),
// children: keepAwakeHintLocal})})`, with Oa = c6ad19bb9 b: a tooltip ("When enabled, …") around Sun · "Keep awake" ·
// the switch. The banner is 0.1's own generated CDS Banner (shared-frame wC); the switch, tooltip and icon are the 0.1
// host's SourceSwitch, SourceTooltip and Icon, as every other 0.1 settings switch.
import React, { useSyncExternalStore } from 'react';
import { wC as CdsBanner } from './generated/current-chat/shared-frame-DVFSKIcx.js';
import { Icon } from './icons';
import { SourceSwitch } from './source-switch.jsx';
import { SourceTooltip } from './source-tooltip.jsx';
import { keepAwakeStore } from './keep-awake-model.mjs';
import { t } from '../electron/i18n/index.mjs';

export function useKeepAwake(store = keepAwakeStore) {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** c6ad19bb9 b (size md, not controlOnly): Sun, "Keep awake" and the switch, behind the explanatory tooltip. */
export function SourceKeepAwakeSwitch({ store = keepAwakeStore }) {
  const { enabled } = useKeepAwake(store);
  const label = t('Keep awake');
  return <SourceTooltip multiline content={t('When enabled, OpenClaude Desktop will prevent your computer from going to sleep.')} side="bottom">
    <span className="flex items-center gap-2 select-none text-secondary" data-keep-awake-switch="">
      <Icon name="Sun" size={20} />
      <span className="font-base">{label}</span>
      <SourceSwitch label={label} checked={enabled} onChange={value => store.set(value)} />
    </span>
  </SourceTooltip>;
}

/** ccd3f68fe Bi: the banner above the Scheduled list. */
export function SourceScheduledKeepAwakeBanner({ store = keepAwakeStore }) {
  return <div className="w-full mb-6" data-scheduled-keep-awake="">
    <CdsBanner className="!w-full [--cds-ring-inner:1px] [--cds-ring-outer:0px]"
      action={<div className="flex items-center pr-md"><SourceKeepAwakeSwitch store={store} /></div>}>
      {t('Scheduled tasks run while OpenClaude Desktop is open and this computer is awake. Missed runs are skipped when the app restarts.')}
    </CdsBanner>
  </div>;
}
