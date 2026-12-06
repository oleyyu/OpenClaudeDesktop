import React, { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { SourceMenu } from "./source-menu";
import { SourcePopover, SourcePopoverTitle } from "./source-popover.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { SourceSwitch } from "./source-switch.jsx";
import { SourceTooltip } from "./source-tooltip";
import { t } from "../electron/i18n/index.mjs";
import { HOLD_TO_RECORD_MS, dictationButtonLabel, disabledReasonText, guidanceFor, languageHint, microphoneRows } from "./composer-dictation-model.mjs";
import "./source-composer-dictation.css";

const keyboardClick = (event) => event?.detail === 0 && !("pointerType" in event && event.pointerType);

function DictationMenuItems({ dictation }) {
  const rows = microphoneRows(dictation.devices, dictation.deviceUid);
  const auto = t("Auto");
  return <>
    {rows.length > 0 && <>
      <SourceMenu.Group>
        <SourceMenu.GroupLabel>{t("Microphone")}</SourceMenu.GroupLabel>
        {rows.map((row) => <SourceMenu.Item key={row.uid} checkedRole="radio" checked={row.checked}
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
      trailing={<SourceSwitch size="xs" decorative checked={dictation.holdToRecord} />}
      onClick={() => dictation.setHoldToRecord(!dictation.holdToRecord)}>{t("Hold to record")}</SourceMenu.Item>
  </>;
}

function MicGuidance({ dictation, anchor }) {
  const reason = dictation.guidance?.reason ?? null;
  const copy = reason ? guidanceFor(reason, { languageLabel: dictation.languages.find((entry) => entry.value === dictation.locale)?.label }) : null;
  if (!copy || !anchor.current) return null;
  return <SourcePopover anchor={anchor.current} side="top" align="center" onClose={() => dictation.closeGuidance()} className="scd-guidance-popover">
    <div className="scd-guidance" data-mic-guidance="">
      <SourcePopoverTitle className="scd-guidance-title">{copy.title}</SourcePopoverTitle>
      <p className="scd-guidance-body">{copy.body}</p>
      {copy.settings && <div className="scd-guidance-actions">
        <SourceSettingsButton size="sm" onClick={() => dictation.openSettings(copy.settings)}>{t("Open System Settings")}</SourceSettingsButton>
      </div>}
    </div>
  </SourcePopover>;
}

/** Native 0.1 dictation button with push-to-talk / tap-toggle, settings menu, and mic-guidance popover. */
export function ComposerDictationButton({ dictation, iconSize = 16, showCaret = true, className = "" }) {
  const [menuAnchor, setMenuAnchor] = useState(null);
  const anchor = useRef(null);
  const press = useRef(null);
  const connectingId = useId();
  const { status, holdToRecord } = dictation;
  const recording = status === "recording";
  const connecting = status === "connecting";
  const finishing = status === "finishing";
  const busy = connecting || finishing;
  const pressed = recording || busy;
  const error = status === "error";

  useEffect(() => { if (pressed) setMenuAnchor(null); }, [pressed]);
  useEffect(() => () => { press.current?.cleanup(); press.current = null; }, []);

  if (!dictation.shown) return null;

  if (dictation.disabledReason) {
    return <SourceTooltip content={disabledReasonText(dictation.disabledReason)}>
      <span className={`scd-group ${className}`.trim()}>
        <button type="button" className="sc-button sc-icon-button scd-btn" data-cds="Button" aria-label={t("Dictate")} disabled>
          <Icon name="Microphone" size={iconSize} />
        </button>
      </span>
    </SourceTooltip>;
  }

  const label = dictationButtonLabel({ status, holdToRecord });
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
  const onContextMenu = (event) => {
    event.preventDefault();
    setMenuAnchor((prev) => prev ? null : event.currentTarget);
  };
  const connectingLabel = t("Connecting…");

  return <>
    <span className={`scd-group ${className}`.trim()}>
      <SourceTooltip content={label} open={menuAnchor || dictation.guidance ? false : undefined}>
        <button ref={anchor} type="button" className="sc-button sc-icon-button scd-btn" data-cds="Button"
          data-dictation-button="" data-recording={pressed ? "true" : undefined} data-error={error ? "true" : undefined}
          aria-label={label} aria-pressed={pressed} aria-busy={busy || undefined} aria-describedby={connecting ? connectingId : undefined}
          onPointerDown={onPointerDown} onClick={onClick} onContextMenu={onContextMenu}>
          {busy ? <span className="sc-spinner" aria-hidden="true" /> : <Icon name={pressed ? "MicrophoneFilled" : "Microphone"} size={iconSize} />}
        </button>
      </SourceTooltip>
      {showCaret && <button type="button" className="scd-caret" aria-label={t("Dictation settings")} aria-haspopup="menu" aria-expanded={!!menuAnchor}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => setMenuAnchor((prev) => prev ? null : event.currentTarget)}>
        <Icon name="CaretDown" size={12} />
      </button>}
    </span>
    <span id={connectingId} hidden>{connectingLabel}</span>
    {menuAnchor && <SourceMenu.Popup anchor={menuAnchor} side="top" align="end" label={t("Dictation settings")} onClose={() => setMenuAnchor(null)}>
      <DictationMenuItems dictation={dictation} />
    </SourceMenu.Popup>}
    <MicGuidance dictation={dictation} anchor={anchor} />
  </>;
}
