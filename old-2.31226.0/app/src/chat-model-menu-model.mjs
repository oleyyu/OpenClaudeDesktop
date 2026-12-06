// Chat lane (0.3 → 0.1 port): the Chat composer's model menu grouping, 0.3 src/source-chat-model-menu.jsx
// chatModelMenuGroups (3.6556.2 shared-8 KH under $H). An open conversation lists only its own model in the main group
// and moves every other model under "More models"; a conversation whose model the catalog no longer lists gets the
// legacy header ("{legacyModel} is no longer available. New replies will use {defaultModel}.") and the default model
// checked. A new chat keeps the catalog's own main / overflow split (model-menu-model.mjs modelMenuSections).
import { modelMenuSections, pickableModels } from './model-menu-model.mjs';

const modelKey = (model) => model?.model || model?.id;
export const modelName = (model) => model?.displayName || model?.name || modelKey(model) || '';

export const CHAT_MODEL_MENU_MESSAGES = Object.freeze({
  legacyModel: '{legacyModel} is no longer available. New replies will use {defaultModel}.',
  moreModels: 'More models',
});

/**
 * {legacy, current, main, more}: `legacy` the open conversation's model id when the catalog no longer lists it,
 * `current` the checked model (the listed selection, else the default model, else the first), `main` the main group's
 * models and `more` the non-empty groups under "More models".
 */
export function chatModelMenuGroups({ models = [], selected = null, defaultModel = null, isNewConversation = true } = {}) {
  const listed = pickableModels(models).filter((model) => typeof modelKey(model) === 'string' && !model.unsupported);
  const { primary, overflow } = modelMenuSections({ models: listed, selected });
  const find = (id) => listed.find((model) => modelKey(model) === id) ?? null;
  const legacy = !isNewConversation && !!selected && listed.length > 0 && !find(selected) ? selected : null;
  const current = find(selected) ?? (legacy ? find(defaultModel) ?? listed[0] ?? null : null);
  const currentId = modelKey(current);
  const main = isNewConversation ? primary : current ? [current] : [];
  const more = (isNewConversation ? [overflow] : [primary, overflow].map((group) => group.filter((model) => modelKey(model) !== currentId)))
    .filter((group) => group.length > 0);
  return { legacy, current, main, more };
}
