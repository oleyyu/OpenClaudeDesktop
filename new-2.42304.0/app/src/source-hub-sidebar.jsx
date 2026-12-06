// The Cowork list's Group and sort menu (Cowork port of 0.3 src/source-hub-sidebar.jsx; official 2.42304.0 shared-21's
// cowork branch: Group by, Sort by, then Show empty groups for Custom groups). 0.2 draws it with the same menu pieces as
// its classic Filter menu (SourceMenu submenus with the current value as trailing text, radio items), so it reads like
// the menu it replaces for this list; Status (Active / Archived / All) stays first, as 0.2's Chat / Cowork Filter has it.
import React, { useSyncExternalStore } from 'react';
import { SourceMenu } from './source-menu';
import { RegisterSidebarMenuRow } from './generated/code-current/sidebar-menu-groups.mjs';
import { CLASSIC_STATUS_OPTIONS, clearSidebarFilters, hasSidebarFilters, normalizeSidebarPreferences } from './sidebar-model.js';
import { COWORK_GROUP_OPTIONS, COWORK_SORT_OPTIONS, coworkOffersEmptyGroups, coworkViewStore } from './hub-sidebar-model.mjs';
import { t } from '../electron/i18n/index.mjs';

/** Unread grouping's bucket names. "Read" already means "read a file" in the dictionary (已读取), so the bucket has its own
 * key and keeps the official English word where no translation exists. */
const READ_GROUP_KEY = 'Read (sidebar group)';
export function coworkGroupLabel(text) {
  if (text !== 'Read') return t(text);
  const translated = t(READ_GROUP_KEY);
  return translated === READ_GROUP_KEY ? 'Read' : translated;
}

export function useCoworkSidebarView(store = coworkViewStore) {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

function Item({ checked, radio, keepOpen, onClick, children }) {
  return <RegisterSidebarMenuRow><SourceMenu.Item checked={checked} checkedRole={radio ? 'radio' : 'checkbox'} keepOpen={keepOpen} onClick={onClick}>{children}</SourceMenu.Item></RegisterSidebarMenuRow>;
}
function Submenu({ label, detail, active, children }) {
  return <SourceMenu.Submenu>
    <SourceMenu.SubmenuTrigger label={label}
      trailing={detail ? <span className={'source-menu-detail' + (active ? ' is-active' : '')}>{detail}</span> : undefined}>{label}</SourceMenu.SubmenuTrigger>
    <SourceMenu.Popup label={label}>{children}</SourceMenu.Popup>
  </SourceMenu.Submenu>;
}

/** The menu's items: `preferences` / `onChange` are the sidebar preferences (Status), the view is the Cowork store. */
export function SourceCoworkGroupSortMenu({ preferences, onChange, onClose, store = coworkViewStore }) {
  const view = useCoworkSidebarView(store);
  const prefs = normalizeSidebarPreferences(preferences);
  const pick = (options, value) => t(options.find(([key]) => key === value)?.[1]);
  const set = (patch, keepOpen = false) => { store.set(patch); if (!keepOpen) onClose?.(); };
  return <>
    <Submenu label={t('Status')} detail={pick(CLASSIC_STATUS_OPTIONS, prefs.status)} active={prefs.status !== 'active'}>
      {CLASSIC_STATUS_OPTIONS.map(([value, title]) => <Item key={value} radio checked={prefs.status === value}
        onClick={() => { onChange?.({ ...prefs, status: value }); onClose?.(); }}>{t(title)}</Item>)}
    </Submenu>
    <SourceMenu.Separator />
    <Submenu label={t('Group by')} detail={pick(COWORK_GROUP_OPTIONS, view.groupBy)}>
      {COWORK_GROUP_OPTIONS.map(([value, title]) => <React.Fragment key={value}>
        {value === 'none' && <SourceMenu.Separator />}
        <Item radio checked={view.groupBy === value} onClick={() => set({ groupBy: value })}>{t(title)}</Item>
      </React.Fragment>)}
    </Submenu>
    <Submenu label={t('Sort by')} detail={pick(COWORK_SORT_OPTIONS, view.sortBy)}>
      {COWORK_SORT_OPTIONS.map(([value, title]) => <Item key={value} radio checked={view.sortBy === value} onClick={() => set({ sortBy: value })}>{t(title)}</Item>)}
    </Submenu>
    {coworkOffersEmptyGroups(view.groupBy) && <>
      <SourceMenu.Separator />
      <Item checked={view.showEmptyGroups} keepOpen onClick={() => set({ showEmptyGroups: !view.showEmptyGroups }, true)}>{t('Show empty groups')}</Item>
    </>}
    {hasSidebarFilters(prefs) && <>
      <SourceMenu.Separator />
      <Item onClick={() => { onChange?.(clearSidebarFilters(prefs)); onClose?.(); }}>{t('Clear filters')}</Item>
    </>}
  </>;
}
