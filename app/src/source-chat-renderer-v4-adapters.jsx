// Host adapters of the 4.16336.0 Chat answer renderer graph (scripts/extract-chat-renderer-v4.mjs ->
// src/generated/chat-renderer-v4; round2 units chat-renderer:a / :b). Each export answers one original declaration, which
// the extractor feature-checks and pins (HOST_ADAPTERS / ADAPTER_PINS). Staged only: the host still renders Chat answers
// with the 3.6556.2 graph (src/generated/chat-renderer, src/source-chat-renderer-adapters.jsx, unchanged).
//
import React from 'react';
import { CdsIcon } from './cds-core.mjs';

// Defined here (no existing host adapter answers the 4.16336.0 original without loading a 3.6556.2 graph):

// shared-0 eP = P(iP, N.O11Y_INTERNALS) (export xm): iP wraps the error as `[<tag>] <message>` and reports it to datadog
// with source "handled_severe"; ca129fbf3 rt calls it once per plugin for a refused formula ("katex_refuse_failed").
// OpenClaude Desktop has no account and sends no telemetry (3.6556.2 renderer: shared-0 iO reportO11yError, plan-w13 E59),
// so nothing is reported, as the 3.6556.2 adapter does.
export function reportHandledError() {}

// chat-cowork-1to1-20261126 transcript lane (U-ALL-FIX-1126 Q16): the Markdown roots (cc1aae219 EP, c89efce1a Mu) are
// emitted, so the two boundaries the 3.6556.2 renderer drew on the same paths are answered here.
// shared-0 H = P(Zw, N.O11Y_INTERNALS) (export ry): the o11y-internals RUM logger c89efce1a reaches; Zw queues an action
// for datadog. No telemetry (E59; 3.6556.2: shared-0 iO / B adapters): nothing is logged.
export function logO11yInternals() {}

// shared-123 PD (export eg): a source's favicon. The original looks the host up through the favicon service (shared-62 ta
// after loading the public suffix list) and falls back to
// `r || y(N, { name: "Globe", customSize: l + 2, className: "text-[color:var(--muted-as-secondary,var(--cds-text-muted))]" })`
// with l = size ?? 12. This renderer's CSP allows no remote image, so it draws that fallback, as the 3.6556.2 adapter does.
export function ChatSourceFavicon({ size = 12, fallbackSvg }) {
  return fallbackSvg || <CdsIcon name="Globe" customSize={size + 2} className="text-[color:var(--muted-as-secondary,var(--cds-text-muted))]" />;
}

// vendor-intl q (useIntl) / Gt (FormattedMessage): the host i18n (electron/i18n t() + the official createIntl), the same
// answer chat-side-chat-v4 and the routines graphs use; the app mounts no IntlProvider for cds-core's react-intl context.
export { useIntl, FormattedMessage } from "./source-routines-shared-adapters.jsx";
