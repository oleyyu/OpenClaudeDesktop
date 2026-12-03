// panes-08 / panes-17 (claude-6.28899.6-1to1-20261130, FIDELITY POLICY 3: ported with citation, not a generated slice).
// 6.28899.6 c0b46114c-B6ePA04S.js#x (BandFrame, exported `n`): cds-core stays 4.16336.0 and the 3.6556.2 cut in
// generated/session-rail/band-frame.mjs still carries the 40px row (`items-start py-[calc((40px-1lh)/2)]`) and the
// dismiss cell's `me-[calc((40px-var(--cds-h-control))/2-var(--cds-pad-md))]`, so this host component reproduces 6's
// render: the root is `s(f(accent), "items-start min-h-[calc(var(--cds-h-control)+16px)] py-[calc((var(--cds-h-control)
// +16px-1lh)/2)]", "text-body", "epitaxy-band-enter", className)` with f = shared-41-CFsocOl8.js#Cg over #Sg (yellow is
// `bg-git-modified` in 6, `bg-git-queued` in 3.6) and `data-composer-stand-in` when it stands in for the composer; the
// icon cell `flex h-[1lh] shrink-0 items-center`; the body row `flex min-w-0 flex-1 flex-wrap gap-x-sm gap-y-sm` +
// items-center|items-start; the text cell (actionsBelow / actionsInline / default); the actions cell; the dismiss cell
// `ms-1.25 flex h-[1lh] shrink-0 items-center`. `s` is the shared-frame class merge (cds-core cdsClassNames).
import React from 'react';
import { cdsClassNames } from './cds-core.mjs';

// shared-41-CFsocOl8.js#Sg / #Cg.
const BAND_ACCENTS = { neutral: 'bg-alpha-1', purple: 'bg-git-merged', yellow: 'bg-git-modified', blue: 'bg-accent-muted' };
export const bandAccentClass6 = (accent = 'neutral') => `flex items-center gap-[5px] w-full min-h-[40px] p-[8px] rounded-[10px] ${BAND_ACCENTS[accent]}`;
// c0b46114c#x `E(...)`: a slot renders only when it holds something.
const filled = (node) => node !== undefined && node !== null && node !== false && node !== '';

export const SourceBandFrame = React.forwardRef(function SourceBandFrame({ icon, children, actions, dismiss, actionsInline = false,
  actionsBelow = false, actionsCentered = false, standsInForComposer = false, accent, className, ...rest }, ref) {
  const root = cdsClassNames(bandAccentClass6(accent), 'items-start min-h-[calc(var(--cds-h-control)+16px)] py-[calc((var(--cds-h-control)+16px-1lh)/2)]',
    'text-body', 'epitaxy-band-enter', className);
  const text = actionsBelow ? 'min-w-0 basis-full' : actionsInline ? 'min-w-0 flex-[1_1_32ch]' : 'min-w-0 max-w-full flex-auto';
  return <div {...rest} {...(standsInForComposer ? { 'data-composer-stand-in': '' } : null)} ref={ref} className={root}>
    {filled(icon) ? <span className="flex h-[1lh] shrink-0 items-center">{icon}</span> : null}
    <div className={cdsClassNames('flex min-w-0 flex-1 flex-wrap gap-x-sm gap-y-sm', actionsCentered ? 'items-center' : 'items-start')}>
      <div className={text}>{children}</div>
      {filled(actions) ? <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-start gap-x-sm gap-y-sm">{actions}</div> : null}
    </div>
    {filled(dismiss) ? <span className="ms-1.25 flex h-[1lh] shrink-0 items-center">{dismiss}</span> : null}
  </div>;
});
