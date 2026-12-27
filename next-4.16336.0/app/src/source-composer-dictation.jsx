// The composer's Dictate button, its settings menu, and the dictation bar (the scrolling waveform and the stop button).
//
// Transcribed by hand from claude.ai's live front end, build 2026-12-22 (was: 4.16336.0 c47a58ae1 mS, a split button with a
// caret menu): c47a58ae1-cQcQRLQN J (the Code button), shared-786 $3 ep (Chat / Cowork's), shared-38 bu + Xl (the bar),
// c70588cbb Waveform and ce1d55484 (its level). Markup, classes, copy and the pointer logic (a tap toggles; with Hold to
// record a press held HOLD_TO_RECORD_MS is push-to-talk, released → stop) follow those; the state is the host's
// (use-composer-dictation.js), not the official store.
//
// NOT a generated slice, so nothing checks this file against its source. Analytics, the Ant-only rows, voice mode and the
// claude.ai voice service (still-uploading, offline copy) are left out.
import React, { useEffect, useId, useRef, useState } from "react";
import { CdsButton, CdsContextMenu, CdsDropdown, CdsIcon, CdsPopover, CdsSpinner, CdsSwitch, CdsTooltip, cdsClassNames, useCdsPrefersReducedMotion } from "./cds-core.mjs";
import { autoGlyphSize } from "./generated/code-composer-v4/composer-glyph.mjs";
import { t } from "../electron/i18n/index.mjs";
import {
  HOLD_TO_RECORD_MS, WAVE_BAR_WIDTH, WAVE_HEIGHT, WAVE_HOLD_MS, WAVE_PITCH, WAVE_REDUCED_LEVEL, WAVE_SAMPLE_MS,
  dictationButtonLabel, disabledReasonText, guidanceFor, languageHint, microphoneRows, waveBars, waveCapacity,
} from "./composer-dictation-model.mjs";

// shared-8 UI: a click from the keyboard (no pointer).
const keyboardClick = (event) => event?.detail === 0 && !("pointerType" in event && event.pointerType);

// shared-8 TI: Language › [search] Auto + each language (radio).
function LanguageSubmenu({ dictation }) {
  const auto = t("Auto");
  return <CdsDropdown.Submenu>
    <CdsDropdown.SubmenuTrigger hint={languageHint(dictation.language)}>{t("Language")}</CdsDropdown.SubmenuTrigger>
    <CdsDropdown.SearchablePopup searchLabel={t("Search languages")}>
      {(query) => {
        const q = String(query ?? "").toLowerCase();
        const showAuto = auto.toLowerCase().includes(q);
        const rows = dictation.languages.filter((entry) => entry.label.toLowerCase().includes(q) || entry.value.toLowerCase().includes(q));
        const empty = !showAuto && rows.length === 0;
        return <>
          <div role="status" aria-live="polite" className={empty ? "px-2.5 py-sm text-footnote text-secondary" : undefined}>{empty ? t("No matches") : null}</div>
          {!empty && <CdsDropdown.Group aria-label={t("Language")}>
          {showAuto && <CdsDropdown.Item labelDir="auto" checked={dictation.language === null} checkedRole="radio" onClick={() => dictation.selectLanguage(null)}>{auto}</CdsDropdown.Item>}
          {rows.map((entry) => <CdsDropdown.Item key={entry.value} labelDir="auto" checked={entry.value === dictation.language} checkedRole="radio" onClick={() => dictation.selectLanguage(entry.value)}>{entry.label}</CdsDropdown.Item>)}
          </CdsDropdown.Group>}
        </>;
      }}
    </CdsDropdown.SearchablePopup>
  </CdsDropdown.Submenu>;
}

// [Microphone group + separator] [Language submenu, Hold to record]. The separator goes with the devices.
function DictationMenuItems({ dictation }) {
  const rows = microphoneRows(dictation.devices, dictation.deviceUid);
  return <>
    {rows.length > 0 && <>
      <CdsDropdown.Group>
        <CdsDropdown.GroupLabel>{t("Microphone")}</CdsDropdown.GroupLabel>
        {rows.map((row) => <CdsDropdown.Item key={row.uid} labelDir="auto" checkedRole="radio" checked={row.checked} onClick={() => dictation.selectDevice(row.uid)}>{row.label}</CdsDropdown.Item>)}
      </CdsDropdown.Group>
      <CdsDropdown.Separator />
    </>}
    <CdsDropdown.Group>
      <LanguageSubmenu dictation={dictation} />
      <CdsDropdown.Item role="menuitemcheckbox" aria-checked={dictation.holdToRecord} keepOpen
        trailing={<span className="flex items-center gap-sm"><span inert=""><CdsSwitch size="sm" checked={dictation.holdToRecord} /></span></span>}
        onClick={() => dictation.setHoldToRecord(!dictation.holdToRecord)}>{t("Hold to record")}</CdsDropdown.Item>
    </CdsDropdown.Group>
  </>;
}

// shared-8 dL: anchored on the button, title + description, Open System Settings where System Settings fixes it.
function MicGuidance({ dictation, anchor }) {
  const reason = dictation.guidance?.reason ?? null;
  const copy = reason ? guidanceFor(reason, { languageLabel: dictation.languages.find((entry) => entry.value === dictation.locale)?.label }) : null;
  return <CdsPopover.Root open={!!copy} onOpenChange={(open) => { if (!open) dictation.closeGuidance(); }}>
    {copy && <CdsPopover.Popup anchor={anchor} side="top" align="center" data-mic-guidance="" className="flex flex-col gap-sm">
      <CdsPopover.Title className="text-body font-medium">{copy.title}</CdsPopover.Title>
      <CdsPopover.Description className="text-caption text-secondary">{copy.body}</CdsPopover.Description>
      {copy.settings && <div className="flex justify-end">
        <CdsButton size="sm" variant="secondary" onClick={() => dictation.openSettings(copy.settings)}>{t("Open System Settings")}</CdsButton>
      </div>}
    </CdsPopover.Popup>}
  </CdsPopover.Root>;
}

/** The dictation is under way and the bar is up (connecting or recording). */
export const dictationActive = (dictation) => !!dictation?.shown && (dictation.status === "connecting" || dictation.status === "recording");
/** c89419eca $1: recording that a click ends, so the button is a stop button; a held press ends by its release. */
export const tapRecording = (dictation) => dictation.status === "recording" && !dictation.holding;

// c70588cbb y: paints one frame; returns its key, and paints nothing when the key is the last frame's.
function paintWave(canvas, parent, history, offset, lastKey) {
  const width = parent.clientWidth, height = parent.clientHeight || WAVE_HEIGHT;
  const view = canvas.ownerDocument.defaultView;
  if (!view) return "";
  const scale = view.devicePixelRatio * (view.visualViewport?.scale ?? 1);
  const { color } = view.getComputedStyle(canvas);
  const key = [width, height, scale, color, offset, ...history].join();
  if (key === lastKey) return key;
  // The canvas starts 8px before the line, so that a bar leaving it is not cut.
  const lead = Math.ceil(8 * scale), pixelWidth = lead + Math.ceil(width * scale), pixelHeight = Math.ceil(height * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || context.isContextLost?.()) return "";
  Object.assign(canvas.style, { left: `${-lead / scale}px`, width: `${pixelWidth / scale}px`, height: `${pixelHeight / scale}px` });
  context.resetTransform();
  context.clearRect(0, 0, pixelWidth, pixelHeight);
  context.setTransform(scale, 0, 0, scale, lead, 0);
  context.fillStyle = color;
  const middle = height / 2, radius = WAVE_BAR_WIDTH / 2;
  for (const bar of waveBars(history, { width, height, offset })) {
    context.beginPath();
    context.arc(bar.x + radius, middle - bar.height / 2 + radius, radius, Math.PI, 2 * Math.PI);
    context.arc(bar.x + radius, middle + bar.height / 2 - radius, radius, 0, Math.PI);
    context.fill();
  }
  return key;
}

/** c70588cbb Waveform: a line of bars that scrolls left, one new bar per WAVE_SAMPLE_MS. Without getLevel it is blank. */
export function DictationWaveform({ getLevel, className }) {
  const canvasRef = useRef(null);
  const reducedMotion = useCdsPrefersReducedMotion();
  useEffect(() => {
    const canvas = canvasRef.current, parent = canvas?.parentElement, view = canvas?.ownerDocument.defaultView;
    if (!getLevel || !parent || !view) return undefined;
    const history = [];
    let sampledAt = 0, hearing = false, heardUntil = 0, noChangeUntil = 0, key = "";
    const sample = (now) => {
      const capacity = waveCapacity(parent.clientWidth), level = getLevel();
      if (reducedMotion) {
        if (level > 0) heardUntil = now + WAVE_HOLD_MS;
        if (now >= noChangeUntil && hearing !== now < heardUntil) { hearing = !hearing; noChangeUntil = now + WAVE_HOLD_MS; }
        history.length = capacity;
        history.fill(hearing ? WAVE_REDUCED_LEVEL : 0);
      } else {
        history.push(level);
        history.splice(0, history.length - capacity);
      }
    };
    let frame = view.requestAnimationFrame(function draw(now) {
      if (now - sampledAt >= WAVE_SAMPLE_MS) { sampledAt = now - ((now - sampledAt) % WAVE_SAMPLE_MS); sample(now); }
      key = paintWave(canvas, parent, history, reducedMotion ? 0 : ((now - sampledAt) / WAVE_SAMPLE_MS) * WAVE_PITCH, key);
      frame = view.requestAnimationFrame(draw);
    });
    return () => view.cancelAnimationFrame(frame);
  }, [getLevel, reducedMotion]);
  return <div data-cds="Waveform" aria-hidden="true" className={cdsClassNames("relative h-5 w-full text-secondary", className)}>
    <canvas ref={canvasRef} className="pointer-events-none absolute top-0 h-full w-full" style={{ left: -8, width: "calc(100% + 8px)" }} />
  </div>;
}

function SilentLine() {
  const text = t("No sound from your microphone");
  return <p title={text} className="@container truncate text-end text-body leading-5 text-secondary">
    <span className="@[14rem]:hidden">{t("No mic sound")}</span>
    <span className="hidden @[14rem]:inline">{text}</span>
  </p>;
}

/**
 * shared-38 bu around Xl: the bar that takes the action row's free width while dictating. In the Code card only the
 * waveform (hideActions: the card's own button is the stop button); in Chat / Cowork the stop button follows it, except
 * while push-to-talk is held.
 */
export function DictationBar({ dictation, hideActions = false }) {
  if (!dictationActive(dictation)) return null;
  const recording = dictation.status === "recording";
  const stopLabel = t("Stop dictation");
  return <div data-cds="ChatComposerDictation" className="flex flex-1 items-center justify-end gap-3 ps-1.5">
    <div className="grid flex-1 grid-cols-[minmax(0,100vw)]"><div className="h-5">
      {recording && dictation.micSilent && !dictation.holding ? <SilentLine /> : <DictationWaveform getLevel={recording ? dictation.getLevel : undefined} />}
    </div></div>
    {!hideActions && !dictation.holding && <div role="group" aria-label={t("Dictation")} className="flex shrink-0 items-center gap-xs">
      <CdsTooltip content={stopLabel} side="bottom">
        <CdsButton type="button" variant="secondary" iconOnly icon="StopFilled" aria-label={stopLabel} tooltip={false} data-testid="dictation-finish"
          onMouseDown={(event) => event.preventDefault()} onClick={() => dictation.stop()} />
      </CdsTooltip>
    </div>}
  </div>;
}

/**
 * @param {object} props
 * @param {ReturnType<import('./use-composer-dictation.js').useComposerDictation>} props.dictation
 * @param {"chin" | "card" | "chat"} [props.placement] where the button sits: the Code chin, the Code card's action row (it
 *   turns into the stop button there), or Chat / Cowork (the bar brings the stop button)
 * @param {string} [props.iconSize] the glyph size (the chin: "auto", the card: "md")
 */
export function ComposerDictationButton({ dictation, placement = "chin", iconSize = placement === "card" ? "md" : autoGlyphSize }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const anchor = useRef(null);
  const contextAnchor = useRef(null);
  const ownPress = useRef(null);
  const press = dictation.press ?? ownPress; // { cleanup } while a pointer press is held
  const connectingId = useId();
  const inCard = placement === "card", chat = placement === "chat";
  const { status, holdToRecord } = dictation;
  const recording = status === "recording";
  const connecting = status === "connecting";
  const finishing = status === "finishing";
  const busy = connecting || finishing;
  const active = recording || busy;
  const error = status === "error";
  const isStop = inCard && tapRecording(dictation);

  // Dictating closes the settings menu.
  useEffect(() => { if (active) setMenuOpen(false); }, [active]);

  if (!dictation.shown) return null;

  // Disabled with its reason: a build or a Mac that cannot dictate.
  if (dictation.disabledReason) {
    return <CdsButton variant="ghost" iconOnly icon={<CdsIcon name="Microphone" size={iconSize} className="text-primary" />} aria-label={t("Dictate")}
      disabled disabledReason={disabledReasonText(dictation.disabledReason)} />;
  }

  const label = dictationButtonLabel({ status, holdToRecord, inCard });
  const icon = finishing
    ? <span className="pointer-events-none flex motion-safe:animate-[cds-placeholder-reveal_150ms_ease-out]"><CdsSpinner size="sm" inheritColor /></span>
    : <CdsIcon name={isStop ? "StopFilled" : active ? "MicrophoneFilled" : "Microphone"} size={iconSize}
      className={error ? "text-danger" : "text-primary group-aria-pressed/btn:text-accent"} />;

  // The pointer press. Mouse presses keep the editor's focus (preventDefault).
  const onPointerDown = (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    if (event.ctrlKey) return; // a ctrl-click opens the settings menu
    if (event.pointerType !== "touch") event.preventDefault();
    if (press.current || busy) return;
    if (recording) { dictation.stop(); return; }
    dictation.start();
    if (!holdToRecord) return;
    dictation.setHolding?.(true);
    const pointerId = event.pointerId;
    const at = event.nativeEvent.timeStamp;
    const doc = event.currentTarget.ownerDocument ?? document;
    const release = (up) => {
      if (up.pointerId !== pointerId) return;
      const held = up.type !== "pointercancel" && up.timeStamp - at >= HOLD_TO_RECORD_MS;
      press.current?.cleanup(); press.current = null;
      dictation.setHolding?.(false);
      if (held) dictation.stop();
    };
    doc.addEventListener("pointerup", release);
    doc.addEventListener("pointercancel", release);
    press.current = { cleanup: () => { doc.removeEventListener("pointerup", release); doc.removeEventListener("pointercancel", release); } };
  };
  // Keyboard activation (Space / Enter) toggles; pointer clicks were handled on pointerdown.
  const onClick = (event) => {
    if (event !== undefined && !keyboardClick(event.nativeEvent ?? event)) return;
    if (recording) { dictation.stop(); return; }
    if (!busy) dictation.start();
  };
  const button = <CdsButton ref={anchor} type="button" variant={isStop ? "secondary" : "ghost"} iconOnly icon={icon} aria-label={label} aria-keyshortcuts="Shift+F10"
    tooltip={false} pressed={isStop ? undefined : recording || connecting} busy={finishing} busyLabel={finishing ? label : undefined}
    aria-describedby={connecting ? connectingId : undefined} onPointerDown={onPointerDown} onClick={onClick} />;
  return <>
    <CdsContextMenu.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <CdsContextMenu.Trigger render={<span ref={contextAnchor} className={cdsClassNames("inline-flex", error && "rounded bg-danger")} />} onKeyDown={contextMenuKey}>
        <CdsTooltip content={label} detail={active || inCard ? undefined : t("Right-click for microphone settings")} side={chat ? "bottom" : undefined}
          open={menuOpen || dictation.guidance ? false : undefined}>{button}</CdsTooltip>
      </CdsContextMenu.Trigger>
      <CdsContextMenu.Popup aria-label={chat ? t("Microphone settings") : t("Dictation settings")} anchor={contextAnchor} side={inCard ? "bottom" : "top"} align={chat ? "end" : "start"}>
        <DictationMenuItems dictation={dictation} />
      </CdsContextMenu.Popup>
    </CdsContextMenu.Root>
    <span id={connectingId} hidden>{t("Connecting…")}</span>
    <MicGuidance dictation={dictation} anchor={anchor} />
  </>;
}

// Shift+F10 / the ContextMenu key on the trigger opens the context menu at the button's centre.
function contextMenuKey(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) return;
  const target = event.currentTarget, rect = target.getBoundingClientRect();
  const View = target.ownerDocument.defaultView ?? window;
  if (!target.dispatchEvent(new View.MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: -1, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }))) event.preventDefault();
}
