// Chat lane (0.3 → 0.1 port, as 0.2 ported it, 0.3 main.jsx w13-chatfn-tools): the Chat + menu's Web search, Research and Extended
// thinking switches, kept per conversation (config.chatTools through main's "chat-tools"; the New chat's are its
// defaults, which the conversation takes when it starts). The logic is 0.3's (chat-tools-model.mjs); the rows are 0.1's
// own Add menu toggles — the connector switch row (icon, label, trailing SourceSwitch, menuitemcheckbox, stays open) —
// and a switch the running core or model can't honour sits disabled with its reason (SourceMenu disabledReason).
// main.jsx calls useChatTools once per App and puts its rows() at the end of the Chat + menu.
import React from 'react';
import { coreForEngine, coreName, coreSupports } from '../electron/core-registry.mjs';
import { chatSettingsFor, chatToolRows, chatToolsMessages, searchSupport, toggleResearch, toggleThinking, toggleWebSearch, WEB_SEARCH_NUDGE, webSearchNudge } from './chat-tools-model.mjs';
import { Icon } from './icons.jsx';
import { SourceMenu } from './source-menu';
import { SourceSwitch } from './source-switch.jsx';
import { t } from '../electron/i18n/index.mjs';

/**
 * ctx: mode, current, boot, setBoot, toolSelection, toolsCatalog, sessionTools, setSessionTools(selection),
 * levels (the chosen model's efforts), pickEffort(value), call, notify(message), notifyError(error).
 */
export function useChatTools(ctx) {
  const { mode, current, boot, toolSelection, toolsCatalog, sessionTools, levels } = ctx;
  const chat = mode === 'chat';
  const codexNative = coreForEngine(boot?.core?.engine).id === 'codex' && !coreSupports(boot?.core, 'permissionHints');
  const input = {
    support: searchSupport({ codexNative, toolSelection, catalog: toolsCatalog }),
    settings: chatSettingsFor(boot?.config?.chatTools, current || null),
    selection: sessionTools,
    globalMode: boot?.config?.codexWebSearch ?? null,
    levels,
    coreName: boot?.core ? coreName(boot.core) : '',
  };

  function save(settings) {
    ctx.call('chat-tools', { op: 'set', threadId: current || null, settings })
      .then((store) => ctx.setBoot((value) => (value?.config ? { ...value, config: { ...value.config, chatTools: store } } : value)), ctx.notifyError);
  }
  function apply(result) {
    if (result.selection !== undefined) ctx.setSessionTools(result.selection);
    save(result.settings);
    if (result.autoEnabledWebSearch) ctx.notify(t(chatToolsMessages.webSearchAutoEnabled));
  }

  function rows() {
    if (!chat) return null;
    const slots = chatToolRows(input);
    const row = (key, icon, label, slot, onToggle) => (
      <SourceMenu.Item key={key} icon={icon} data-chat-tool={key} keepOpen role="menuitemcheckbox" aria-checked={slot.checked}
        aria-busy={slot.loading ? 'true' : undefined} disabled={slot.disabled}
        disabledReason={slot.reason ? t(slot.reason.message, slot.reason.values) : undefined}
        trailing={<SourceSwitch decorative checked={slot.checked} disabled={slot.disabled} />}
        onClick={() => { if (!slot.disabled) onToggle(!slot.checked); }}>{t(label)}</SourceMenu.Item>
    );
    return <>
      <SourceMenu.Separator />
      {row('web-search', 'Globe', chatToolsMessages.webSearch, slots.webSearch, (on) => apply(toggleWebSearch({ ...input, on })))}
      {row('research', 'Research', chatToolsMessages.research, slots.research, (on) => apply(toggleResearch({ ...input, on })))}
      {row('extended-thinking', 'Lightbulb', chatToolsMessages.extendedThinking, slots.thinking, (on) => {
        const change = toggleThinking({ levels, on });
        if (change.effort) ctx.pickEffort(change.effort);
        save(change.settings);
      })}
    </>;
  }

  /** The nudge before a finished Chat reply's footer (the 0.1 notice card: icon, secondary text), or null. */
  function nudge(text, { streaming = false } = {}) {
    if (!chat || !current || streaming || !webSearchNudge({ ...input, text })) return null;
    return <div className="chat-web-search-nudge" role="note" data-chat-web-search-nudge="">
      <Icon name="Globe" size={16} /><span>{t(WEB_SEARCH_NUDGE)}</span>
    </div>;
  }

  return { rows, nudge, support: input.support };
}
