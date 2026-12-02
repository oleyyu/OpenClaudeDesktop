// Composer Dictation button (v0.3.1 feature port onto 0.2 native controls):
// Microphone button with push-to-talk / tap-to-toggle, right-click settings menu (Microphone, Language, Hold to record),
// and mic-guidance popover with Open System Settings. Uses 0.2's native SourceSettingsButton, SourceMenu, SourcePopover,
// SourceSwitch, SourceTooltip, and Icon — no v0.3 cds-core slices.
import React, { useEffect, useId, useRef, useState } from "react";
import { SourceSettingsButton as Button } from "./source-settings-button.jsx";
import { SourceMenu } from "./source-menu.jsx";
import { SourcePopover, SourcePopoverTitle } from "./source-popover.jsx";
import { SourceSwitch } from "./source-switch.jsx";
import { SourceTooltip } from "./source-tooltip.jsx";
import { Icon } from "./icons";
import { t } from "../electron/i18n/index.mjs";
import { HOLD_TO_RECORD_MS, dictationButtonLabel, disabledReasonText, guidanceFor, languageHint, microphoneRows } from "./composer-dictation-model.mjs";

const keyboardClick = (event) => event?.detail === 0 && !("pointerType" in event && event.pointerType);

function DictationMenu({ dictation, anchor, point, onClose }) {
  const rows = microphoneRows(dictation.devices, dictation.deviceUid);
  const auto = t("Auto");
  return <SourceMenu.Popup anchor={anchor} point={point} side="top" align="end" label={t("Dictation settings")} onClose={onClose}>
    {rows.length > 0 && <>
      <SourceMenu.Header>{t("Microphone")}</SourceMenu.Header>
      <SourceMenu.Group>
        {rows.map((row) => <SourceMenu.Item key={row.uid} checked={row.checked} checkedRole="radio"
          onClick={() => dictation.selectDevice(row.uid)}>{row.label}</SourceMenu.Item>)}
      </SourceMenu.Group>
      <SourceMenu.Separator />
    </>}
    <SourceMenu.Submenu>
      <SourceMenu.SubmenuTrigger label={t("Language")} hint={languageHint(dictation.language)}>{t("Language")}</SourceMenu.SubmenuTrigger>
      <SourceMenu.Popup label={t("Language")}>
        <SourceMenu.Group>
          <SourceMenu.Item checked={dictation.language === null} checkedRole="radio" onClick={() => dictation.selectLanguage(null)}>{auto}</SourceMenu.Item>
          {dictation.languages.map((entry) => <SourceMenu.Item key={entry.value} checked={entry.value === dictation.language} checkedRole="radio"
            onClick={() => dictation.selectLanguage(entry.value)}>{entry.label}</SourceMenu.Item>)}
        </SourceMenu.Group>
      </SourceMenu.Popup>
    </SourceMenu.Submenu>
    <SourceMenu.Separator />
    <SourceMenu.Item role="menuitemcheckbox" aria-checked={dictation.holdToRecord} keepOpen
      trailing={<SourceSwitch decorative size="xs" checked={dictation.holdToRecord} />}
      onClick={() => dictation.setHoldToRecord(!dictation.holdToRecord)}>{t("Hold to record")}</SourceMenu.Item>
  </SourceMenu.Popup>;
}

function MicGuidance({ dictation, anchor }) {
  const reason = dictation.guidance?.reason ?? null;
  const copy = reason ? guidanceFor(reason, { languageLabel: dictation.languages.find((entry) => entry.value === dictation.locale)?.label }) : null;
  if (!copy || !anchor) return null;
  return <SourcePopover anchor={anchor} side="top" align="center" onClose={() => dictation.closeGuidance()} className="flex flex-col gap-2">
    <SourcePopoverTitle className="text-body font-medium">{copy.title}</SourcePopoverTitle>
    <p className="m-0 text-caption text-secondary">{copy.body}</p>
    {copy.settings && <div className="flex justify-end mt-1">
      <Button size="sm" variant="secondary" onClick={() => dictation.openSettings(copy.settings)}>{t("Open System Settings")}</Button>
    </div>}
  </SourcePopover>;
}

export function ComposerDictationButton({ dictation, iconSize = 18, size }) {
  const [menuState, setMenuState] = useState(null);
  const anchorRef = useRef(null);
  const press = useRef(null);
  const connectingId = useId();
  const { status, holdToRecord } = dictation;
  const recording = status === "recording";
  const connecting = status === "connecting";
  const finishing = status === "finishing";
  const busy = connecting || finishing;
  const pressed = recording || busy;
  const error = status === "error";

  useEffect(() => { if (pressed) setMenuState(null); }, [pressed]);
  useEffect(() => () => { press.current?.cleanup(); press.current = null; }, []);

  if (!dictation.shown) return null;

  if (dictation.disabledReason) {
    const label = t("Dictate");
    return <SourceTooltip content={disabledReasonText(dictation.disabledReason)} side="top">
      <span className="inline-flex">
        <Button variant="ghost" size={size} iconOnly icon="Microphone" iconSize={iconSize} aria-label={label} disabled />
      </span>
    </SourceTooltip>;
  }

  const label = dictationButtonLabel({ status, holdToRecord });
  const connectingLabel = t("Connecting…");

  const onPointerDown = (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    if (event.ctrlKey) return;
    const touch = event.pointerType === "touch";
    if (!touch) event.preventDefault();
    if (press.current !== null || busy) return;
    if (recording) { dictation.stop(); return; }
    dictation.start();
    if (!holdToRecord) return;
    const pointerId = event.pointerId;
    const at = event.nativeEvent.timeStamp;
    const doc = event.currentTarget.ownerDocument ?? document;
    const release = (up) => {
      if (up.pointerId !== pointerId) return;
      const held = up.type !== "pointercancel" && up.timeStamp - at >= HOLD_TO_RECORD_MS;
      press.current?.cleanup(); press.current = null;
      if (held) dictation.stop();
    };
    doc.addEventListener("pointerup", release);
    doc.addEventListener("pointercancel", release);
    press.current = { cleanup: () => { doc.removeEventListener("pointerup", release); doc.removeEventListener("pointercancel", release); } };
  };

  const onClick = (event) => {
    if (event !== undefined && !keyboardClick(event.nativeEvent ?? event)) return;
    if (recording) { dictation.stop(); return; }
    if (!busy) dictation.start();
  };

  const openMenu = (event) => {
    event.preventDefault();
    setMenuState({ anchor: anchorRef.current, point: event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : null });
  };

  const onKeyDown = (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
      event.preventDefault();
      setMenuState({ anchor: anchorRef.current, point: null });
    }
  };

  return <>
    <SourceTooltip content={label} detail={pressed ? undefined : t("Right-click for microphone settings")} open={menuState || dictation.guidance ? false : undefined}>
      <span ref={anchorRef} className={`inline-flex${error ? " rounded bg-danger" : ""}`} onContextMenu={openMenu} onKeyDown={onKeyDown}>
        <Button variant="ghost" size={size} iconOnly icon={pressed ? "MicrophoneFilled" : "Microphone"} iconSize={iconSize}
          aria-label={label} aria-pressed={pressed} aria-keyshortcuts="Shift+F10" aria-describedby={connecting ? connectingId : undefined}
          busy={busy} className={error ? "text-danger" : pressed ? "text-accent" : undefined}
          data-dictation-status={status}
          onPointerDown={onPointerDown} onClick={onClick} />
      </span>
    </SourceTooltip>
    <span id={connectingId} hidden>{connectingLabel}</span>
    {menuState && <DictationMenu dictation={dictation} anchor={menuState.anchor} point={menuState.point} onClose={() => setMenuState(null)} />}
    <MicGuidance dictation={dictation} anchor={anchorRef.current} />
  </>;
}
