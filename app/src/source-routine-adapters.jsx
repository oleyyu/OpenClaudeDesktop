import React, { createContext, useContext, useMemo, useState } from 'react';
import { kt as createIntl } from './generated/chat/vendor-intl-Cf4IuK3L.js';
import { VV as ScheduledTaskMenu } from './generated/chat/shared-21-D098Wd--.js';
import { t, getLocale } from '../electron/i18n/index.mjs';
import { SourceMenu, menuTriggerProps } from './source-menu.jsx';

export const RoutineContext = createContext(null);
const MenuContext = createContext(null);
function MenuRoot({ open, onOpenChange, children }) {
  const [anchor, setAnchor] = useState(null);
  const [highlight, setHighlight] = useState(undefined);
  const change = (value, highlight) => { setAnchor(value); setHighlight(highlight); onOpenChange?.(!!value); };
  return <MenuContext.Provider value={{ anchor: open === false ? null : anchor, change, highlight }}>{children}</MenuContext.Provider>;
}
function MenuTrigger({ render }) {
  const { anchor, change } = useContext(MenuContext);
  const trigger = menuTriggerProps({ open: !!anchor, onOpen: (highlight, event) => change(event.currentTarget, highlight) });
  return React.cloneElement(render, { ...trigger, onClick: event => { render.props.onClick?.(event); change(anchor ? null : event.currentTarget); } });
}
function MenuPopup(props) {
  const { anchor, change, highlight } = useContext(MenuContext);
  return anchor ? <SourceMenu.Popup {...props} anchor={anchor} initialHighlight={highlight} onClose={() => change(null)} /> : null;
}
export const RoutineSourceMenu = { ...SourceMenu, Root: MenuRoot, Trigger: MenuTrigger, Popup: MenuPopup };
export function useRoutineIntl() {
  const locale = getLocale();
  return useMemo(() => {
    const intl = createIntl({ locale, defaultLocale: locale, messages: {} });
    return { ...intl, formatMessage: (message, values) => intl.formatMessage({ ...message, defaultMessage: t(message.defaultMessage) }, values) };
  }, [locale]);
}
export const noRemoteModel = () => false;
export const routineAccent = () => true;
export const unavailableMigration = () => ({ ok: false });
export const UnavailableRoutineBadge = () => null;
export const useRoutineAnalytics = () => ({ track() {} });
export const routineErrorMessage = error => error?.message;
export function CurrentRoutineMenu(props) {
  const Menu = useContext(RoutineContext).Menu;
  return <Menu {...props} />;
}
export function useRoutineErrors() {
  const host = useContext(RoutineContext);
  return { addError: (message, detail) => host.error(detail?.error?.message ?? message), addWarning: host.error };
}
export function useRoutineBridge() {
  const host = useContext(RoutineContext);
  return { updateScheduledTaskStatus: (id, status) => host.mutate({ action: 'toggle', id, enabled: status === 'enabled' }) };
}
export function RoutineMenu({ task, isRunning, onRunNow, onEdit, onDelete }) {
  return <ScheduledTaskMenu scheduledTask={task} isRunning={isRunning} onRunNow={onRunNow}
    onEdit={onEdit} onDelete={onDelete} buttonSize="icon" />;
}

// Only data shape changes here. Card markup, text sanitization, status formatting,
// hover actions and the pause/edit/delete menu come from the original modules.
// A task saved without a folder runs in its scratch folder (local-routines.mjs scratchFolder): no folder of the user's, so
// the detail page has no Folder row and the edit form starts with no folder selected (bugcheck-20261206 #41).
export const routineSelectedFolders = task => task?.cwd && !task.scratchFolder ? [task.cwd] : [];
export function sourceRoutine(task) {
  return { ...task, ...(task.scratchFolder && { cwd: undefined }), displayName: task.name, source: 'local', surface: 'cowork',
    model: task.options.model, permissionMode: task.options.permission, cronExpression: task.cron,
    nextRunAt: task.nextRunAt ? new Date(task.nextRunAt).toISOString() : undefined,
    fireAt: task.fireAt ? new Date(task.fireAt).getTime() : undefined,
    lastRunAt: task.lastRunAt ? new Date(task.lastRunAt).toISOString() : undefined };
}
