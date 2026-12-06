// Import Core (multi-core sidebar): lists the agent cores OpenClaude Desktop can run (core-groups-model.mjs
// importCoreRows over the cores list and bundled Extension Packs) and puts the picked one in the sidebar.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActionDialog } from "./source-session-actions.jsx";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { SourceBrandLogo } from "./source-brand-logo.jsx";
import { SourceExtensionDropZone, useExtensionImport } from "./source-extension-import.jsx";
import { cleanErrorReason } from "./action-error-model.mjs";
import { registerCores } from "../electron/core-registry.mjs";
import { importCoreRows } from "./core-groups-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import "./source-import-core.css";

const NESTED_LAYER = Object.freeze({ base: 200, z: 240 });
const mb = (bytes) => `${Math.max(1, Math.round((Number(bytes) || 0) / 1048576))} MB`;
const reason = (failure) => cleanErrorReason(failure?.message || String(failure));
const host = (url) => { try { return new URL(url).host; } catch { return ""; } };

function rowStatus(row) {
  if (row.state === "downloading") {
    const { phase, received, total } = row.download ?? {};
    if (phase === "download") return total ? t("Downloading… {done} of {total}", { done: mb(received), total: mb(total) }) : t("Downloading…");
    return phase === "verify" ? t("Checking the download…") : t("Installing…");
  }
  if (row.state === "download" && row.release) {
    const from = host(row.release.url);
    return from ? t("{size} download from {host}", { size: mb(row.release.size), host: from }) : t("{size} download", { size: mb(row.release.size) });
  }
  if (row.state === "pack") return t("Included with OpenClaude Desktop");
  return "";
}

export function ImportCoreDialog({ desktopCall, running = null, inSidebar = [], removable = [], onAdd, onRemove, onClose, ...dialog }) {
  const [listing, setListing] = useState(null), [bundled, setBundled] = useState([]);
  const [errors, setErrors] = useState({}), [pending, setPending] = useState("");
  const call = useCallback((action, params) => Promise.resolve(desktopCall(action, params)), [desktopCall]);
  const setError = (id, message) => setErrors((current) => ({ ...current, [id]: message || undefined }));
  const refresh = useCallback(() => call("cores", { op: "list" }).then((next) => { setListing(next); return next; }, (failure) => { setError("list", reason(failure)); return null; }), [call]);
  const refreshPacks = useCallback(() => call("extensions", { op: "list" }).then((result) => { setBundled(result?.bundled ?? []); registerCores(result?.cores); }, () => {}), [call]);
  useEffect(() => { void refresh(); void refreshPacks(); }, [refresh, refreshPacks]);
  const downloading = !!listing?.cores?.some((core) => core.download);
  useEffect(() => {
    if (!downloading) return undefined;
    const timer = setInterval(() => { void refresh(); }, 400);
    return () => clearInterval(timer);
  }, [downloading, refresh]);
  const importer = useExtensionImport({ desktopCall, layer: NESTED_LAYER, onInstalled: (id, cores) => {
    registerCores(cores); void refreshPacks();
    void refresh().then(() => { if (id) onAdd?.(id); });
  } });
  const rows = useMemo(() => importCoreRows(listing, bundled, { running, inSidebar }), [listing, bundled, running, inSidebar]);

  const install = (row) => {
    setError(row.id, ""); setPending(row.id);
    const done = call("cores", { op: "install", id: row.id });
    setTimeout(() => { void refresh(); }, 50);
    done.then((next) => { if (next?.cores) setListing(next); onAdd?.(row.id); }, (failure) => setError(row.id, reason(failure)))
      .finally(() => { setPending(""); void refresh(); });
  };
  const action = (row) => {
    const busy = !!pending;
    switch (row.state) {
      case "running": return <span className="msx-badge">{t("Running")}</span>;
      case "added": return removable.includes(row.id) ? <SourceSettingsButton size="sm" variant="ghost" data-import-core-remove={row.id} onClick={() => onRemove?.(row.id)}>{t("Remove")}</SourceSettingsButton>
        : <span className="msx-badge">{t("Has chats")}</span>;
      case "ready": return <SourceSettingsButton size="sm" data-import-core-add={row.id} onClick={() => onAdd?.(row.id)}>{t("Add")}</SourceSettingsButton>;
      case "download": return <SourceSettingsButton size="sm" icon="Download" busy={pending === row.id} disabled={busy} data-import-core-install={row.id} onClick={() => install(row)}>{t("Install")}</SourceSettingsButton>;
      case "downloading": return <SourceSettingsButton size="sm" variant="ghost" onClick={() => void call("cores", { op: "cancel", id: row.id })}>{t("Cancel")}</SourceSettingsButton>;
      case "pack": return <SourceSettingsButton size="sm" disabled={busy} data-import-core-pack={row.id} onClick={() => void importer.inspectPath(row.path)}>{t("Add")}</SourceSettingsButton>;
      default: return null;
    }
  };
  const section = (id, title, list) => list.length ? <section className="sic-section" aria-label={title} data-import-core-section={id}>
    <h3 className="sic-heading">{title}</h3>
    <ul className="sic-list">{list.map((row) => <li key={row.id} className="sic-row" data-import-core={row.id} data-state={row.state}>
      <SourceBrandLogo brand={row.brand} size={28} className="sic-logo" />
      <div className="sic-text">
        <div className="sic-name"><span>{row.name}</span>{row.vendor && <span className="sic-vendor">{row.vendor}</span>}</div>
        {row.about && <div className="sic-about">{t(row.about)}</div>}
        {rowStatus(row) && <div className="sic-status">{rowStatus(row)}</div>}
        {row.state === "downloading" && row.download?.phase === "download" && row.download.total ? <div className="sic-progress" role="progressbar" aria-label={t("Download progress")}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((100 * (row.download.received || 0)) / row.download.total)}>
          <span style={{ width: `${Math.min(100, (100 * (row.download.received || 0)) / row.download.total)}%` }} /></div> : null}
        {errors[row.id] && <p className="sic-error" role="alert">{errors[row.id]}</p>}
      </div>
      <div className="sic-action">{action(row)}</div>
    </li>)}</ul>
  </section> : null;

  return <ActionDialog {...dialog} title={t("Import Core")} size="lg" className="import-core-dialog" onClose={onClose}
    description={t("Add another agent core to the sidebar. Each core lists its own chats, and dragging a chat onto a core continues it there with its history.")}>
    <div className="sic-body">
      {!listing && !errors.list && <p className="sic-muted" role="status">{t("Loading cores…")}</p>}
      {errors.list && <p className="sic-error" role="alert">{errors.list}</p>}
      {section("sidebar", t("In the sidebar"), rows.filter((row) => row.section === "sidebar"))}
      {section("ready", t("Ready to add"), rows.filter((row) => row.section === "ready"))}
      {section("install", t("Install"), rows.filter((row) => row.section === "install"))}
      <SourceExtensionDropZone importer={importer} compact />
    </div>
    {importer.dialog}
  </ActionDialog>;
}
