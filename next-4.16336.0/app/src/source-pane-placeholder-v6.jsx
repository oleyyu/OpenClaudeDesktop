// panes-07 (claude-6.28899.6-1to1-20261130, FIDELITY POLICY 3: ported with citation, not a generated slice).
// 6.28899.6 cc0a875c8-DDCwgnzc.js#u (EmptyState, exported `t`) and #l (its string-icon cell, exported `n`), with the
// overflow hook c18ec48ef-CcO2oAHu.js#r. cds-core stays 4.16336.0 and the panes still imported the 3.6556.2 cut
// (generated/r3b-transcript/empty-state.mjs: one `flex h-full … justify-center gap-md px-lg py-lg` column), so this host
// component reproduces 6's render: a `grid h-full …` shell whose only child is the [data-pane-placeholder] scroll column
// (`--placeholder-pad: var(--cds-pad-lg)`, before/after `flex-[1_1_var(--placeholder-pad)]` spacers that centre the
// content and give way when it overflows). While the column overflows (or keeps focus) it becomes a focusable
// `role=group` labelled by the title (tabIndex 0, the shell's ::after paints the focus ring). The icon is the cds-core
// Icon (shared-frame Gl in 6).
import React, { useEffect, useId, useRef, useState } from 'react';
import { CdsIcon } from './cds-core.mjs';

// cc0a875c8 `s` / `c`.
const PLACEHOLDER_PAD = { '--placeholder-pad': 'var(--cds-pad-lg)' };
const ACTIONS_CLASS = 'flex flex-wrap items-center justify-center gap-1';
const SHELL_CLASS = 'grid h-full min-h-0 grid-cols-1 grid-rows-1 rounded-[inherit] has-[>:focus-visible]:after:pointer-events-none has-[>:focus-visible]:after:relative has-[>:focus-visible]:after:col-start-1 has-[>:focus-visible]:after:row-start-1 has-[>:focus-visible]:after:m-px has-[>:focus-visible]:after:rounded-[inherit] has-[>:focus-visible]:after:shadow-focus has-[>:focus-visible]:after:outline-hidden has-[>:focus-visible]:after:-outline-offset-2';
const COLUMN_CLASS = 'col-start-1 row-start-1 flex flex-col overflow-x-hidden overflow-y-auto scroll-py-2 px-lg text-center outline-none focus-visible:isolate before:min-h-2 before:flex-[1_1_var(--placeholder-pad)] after:min-h-2 after:flex-[1_1_var(--placeholder-pad)]';

/** cc0a875c8#l: a string icon is the lg Icon at 28px, muted. */
export function PanePlaceholderIcon({ name }) {
  return <CdsIcon name={name} size="lg" className="!size-7 text-muted-as-secondary" />;
}

/** c18ec48ef#r: whether the column overflows (scrollHeight > clientHeight + 1), kept while it holds focus. */
function usePlaceholderOverflow(ref) {
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const element = ref.current;
    const view = element?.ownerDocument?.defaultView ?? globalThis;
    if (!element || typeof view.ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const overflows = element.scrollHeight > element.clientHeight + 1;
      const focused = element.ownerDocument.activeElement === element;
      setOverflowing((previous) => overflows || (previous && focused));
    };
    element.addEventListener('blur', measure);
    const resize = new view.ResizeObserver(measure);
    const observe = () => {
      resize.disconnect();
      resize.observe(element);
      for (const child of Array.from(element.children)) resize.observe(child);
    };
    observe();
    measure();
    const mutations = typeof view.MutationObserver === 'undefined' ? undefined : new view.MutationObserver(() => { observe(); measure(); });
    mutations?.observe(element, { childList: true, subtree: true });
    return () => { element.removeEventListener('blur', measure); resize.disconnect(); mutations?.disconnect(); };
  }, [ref]);
  return overflowing;
}

/** cc0a875c8#u. */
export function PanePlaceholder({ icon, title, body, detail, actions, actionsMayDrawNothing = false, role, textRole, children }) {
  const column = useRef(null);
  const id = useId();
  const [focusHeld, setFocusHeld] = useState(false);
  const scrollable = usePlaceholderOverflow(column) || focusHeld;
  const labelId = scrollable ? id : undefined;
  const iconNode = typeof icon === 'string' ? <PanePlaceholderIcon name={icon} /> : icon;
  const onFocus = (event) => { if (event.target === event.currentTarget) setFocusHeld(true); };
  const onBlur = (event) => {
    const target = event.currentTarget;
    if (event.target === target && target.ownerDocument.activeElement !== target) setFocusHeld(false);
  };
  const titleNode = title && <p id={labelId} className="max-w-[36ch] text-pretty break-words text-body text-primary">{title}</p>;
  const bodyNode = body && <p className="max-w-[36ch] text-pretty break-words text-footnote text-muted-as-secondary">{body}</p>;
  const detailNode = detail ? <div className="mt-sm flex max-w-[36ch] flex-col items-center text-start">{detail}</div> : null;
  return <div className={SHELL_CLASS}>
    <div ref={column} data-pane-placeholder="" tabIndex={scrollable ? 0 : undefined} role={scrollable ? 'group' : undefined}
      aria-labelledby={labelId} onFocus={onFocus} onBlur={onBlur} className={COLUMN_CLASS} style={PLACEHOLDER_PAD}>
      <div role={role} className="flex flex-col items-center gap-md">
        {iconNode}
        <div id={title ? undefined : labelId} role={textRole} className="flex flex-col items-center gap-1">{titleNode}{bodyNode}{detailNode}</div>
        {actions && <div className={actionsMayDrawNothing ? `${ACTIONS_CLASS} empty:hidden` : ACTIONS_CLASS}>{actions}</div>}
        {children ? <div className="flex w-full flex-col items-center text-start">{children}</div> : null}
      </div>
    </div>
  </div>;
}
