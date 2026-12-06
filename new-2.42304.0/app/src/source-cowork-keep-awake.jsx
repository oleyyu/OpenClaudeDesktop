// Scheduled tasks › the "Keep awake" banner (Cowork port; 0.3 keep-awake-model.mjs). The 2.42304.0 Scheduled page puts it
// above the list: ccd3f68fe `zi = s("div",{className:"w-full mb-6",children:s(Mn /*CdsBanner*/,{className:"!w-full …",
// action: s("div",{className:"flex items-center pe-md",children:s(no,{size:"md",context:"scheduled-task"})}),
// children: keepAwakeHintLocal})})`, with no = c6ad19bb9 b: a tooltip ("When enabled, …") around Sun · "Keep awake" ·
// CdsSwitch (md: font-base, the default switch size). Every piece is the 2.42304.0 CDS from view-tabs shared-frame.
import React, { useSyncExternalStore } from 'react';
import { CdsBanner, CdsIcon, CdsSwitch, CdsTooltip } from './generated/view-tabs/shared-frame-BfjMqbuN.js';
import { keepAwakeStore } from './keep-awake-model.mjs';
import { t } from '../electron/i18n/index.mjs';

export function useKeepAwake(store = keepAwakeStore) {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

/** c6ad19bb9 b (size md, not controlOnly): Sun, "Keep awake" and the switch, behind the explanatory tooltip. */
export function SourceKeepAwakeSwitch({ store = keepAwakeStore, fullWidth = false }) {
  const { enabled } = useKeepAwake(store);
  const label = t('Keep awake');
  return <CdsTooltip multiline content={t('When enabled, OpenClaude Desktop will prevent your computer from going to sleep.')} side="bottom">
    <span className={fullWidth ? 'block w-full' : undefined}>
      <span className={`flex items-center gap-2 select-none text-secondary ${fullWidth ? 'w-full' : ''}`} data-keep-awake-switch="">
        <CdsIcon name="Sun" size="md" />
        <span className={`font-base ${fullWidth ? 'flex-1' : ''}`}>{label}</span>
        <CdsSwitch aria-label={label} checked={enabled} onCheckedChange={() => store.set(!enabled)} />
      </span>
    </span>
  </CdsTooltip>;
}

/** ccd3f68fe zi: the banner above the Scheduled list. */
export function SourceScheduledKeepAwakeBanner({ store = keepAwakeStore }) {
  return <div className="w-full mb-6" data-scheduled-keep-awake="">
    <CdsBanner className="!w-full [--cds-ring-inner:1px] [--cds-ring-outer:0px]"
      action={<div className="flex items-center pe-md"><SourceKeepAwakeSwitch store={store} /></div>}>
      {t('Scheduled tasks run while OpenClaude Desktop is open and this computer is awake. Missed runs are skipped when the app restarts.')}
    </CdsBanner>
  </div>;
}
