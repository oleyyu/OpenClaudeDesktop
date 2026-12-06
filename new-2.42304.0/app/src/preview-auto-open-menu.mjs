// 0.3 → 0.2 port: the Preview pane ⋯ menu's "Auto-open files Claude writes" item. 3.6556.2 c224804cc ae lists it right
// after "Open links in Browser panel" (checkbox, keepOpen) while the preference key is known and the pane belongs to a
// local session (cf580efe9 `autoOpenFiles: Y, onAutoOpenFilesChange: ki(Ae, oe)`). The 2.42304.0 sections this generation
// slices (generated/code-editor/preview-settings-menu.mjs) have no such item, so the host adds it to their sections.
export const AUTO_OPEN_FILES_LABEL = "Auto-open files DeepSeek writes";

/** `sections` (the slice's [{header?, items}]) with the item added after the `afterLabel` item, else as its own section
 * ahead of the Cookies one. `option`: {label, checked, onChange} or null (no item). */
export function withAutoOpenFilesItem(sections, option, afterLabel) {
  if (!option || typeof option.onChange !== "function" || !Array.isArray(sections)) return sections;
  const item = { label: option.label, checked: !!option.checked, checkedRole: "checkbox", keepOpen: true, onSelect: () => option.onChange(!option.checked) };
  const at = sections.findIndex((section) => section.items?.some((entry) => entry.label === afterLabel));
  if (at >= 0) return sections.map((section, index) => {
    if (index !== at) return section;
    const items = [...section.items], after = items.findIndex((entry) => entry.label === afterLabel);
    items.splice(after + 1, 0, item);
    return { ...section, items };
  });
  const cookies = sections.findIndex((section) => section.header !== undefined);
  const next = [...sections];
  next.splice(cookies < 0 ? next.length : cookies, 0, { items: [item] });
  return next;
}
