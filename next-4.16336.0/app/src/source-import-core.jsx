// Import Core (multi-core sidebar): the sidebar's "Import Core" row (frame-sidebar-nav-import-row.jsx) opens this dialog.
// It lists the agent cores OpenClaude Desktop can run (core-groups-model.mjs importCoreRows over the cores list and the
// bundled Extension Packs) and puts the one the user picks in the sidebar: a core already set up here is added at once, a
// release is downloaded first (core-manager.cjs, progress from polling the list as Settings › Cores does), a bundled or
// dropped pack goes through the Extension Pack confirmation (source-extension-import.jsx). An added core gets its own
// section in the Code list (Group by › Core), where a chat of another core can be dropped to continue in it.
// Nothing here switches the running core: adding is not choosing.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActionDialog } from "./source-session-actions.jsx";
import { CdsBadge, CdsButton } from "./cds-core.mjs";
import { SourceBrandLogo } from "./source-brand-logo.jsx";
import { SourceExtensionDropZone, useExtensionImport } from "./source-extension-import.jsx";
import { cleanErrorReason } from "./action-error-model.mjs";
import { registerCores } from "../electron/core-registry.mjs";
import { importCoreRows } from "./core-groups-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import "./source-import-core.css";

// The pack confirmation opens over this dialog (source-dialog.jsx MODAL_LAYER is {base: 100, z: 140}).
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

/**
 * @param {object} props
 * @param {(action: string, params: object) => Promise<any>} props.desktopCall
 * @param {string | null} props.running the core that runs now
 * @param {string[]} props.inSidebar the cores the sidebar shows a section for (running, with chats, added)
 * @param {string[]} props.removable the ones added with this dialog (only those can be taken out again)
 * @param {(id: string) => void} props.onAdd puts a core in the sidebar
 * @param {(id: string) => void} props.onRemove takes it out again (its sessions stay where they are)
 */
export function ImportCoreDialog({ desktopCall, running = null, inSidebar = [], removable = [], onAdd, onRemove, onClose, ...dialog }) {
  const [listing, setListing] = useState(null), [bundled, setBundled] = useState([]);
  const [errors, setErrors] = useState({}), [pending, setPending] = useState("");
  const call = useCallback((action, params) => Promise.resolve(desktopCall(action, params)), [desktopCall]);
  const setError = (id, message) => setErrors((current) => ({ ...current, [id]: message || undefined }));
  const refresh = useCallback(() => call("cores", { op: "list" }).then((next) => { setListing(next); return next; }, (failure) => { setError("list", reason(failure)); return null; }), [call]);
  const refreshPacks = useCallback(() => call("extensions", { op: "list" }).then((result) => { setBundled(result?.bundled ?? []); registerCores(result?.cores); }, () => {}), [call]);
  useEffect(() => { void refresh(); void refreshPacks(); }, [refresh, refreshPacks]);
  // A download in progress: the list carries its progress.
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
      case "running": return <CdsBadge variant="neutral" size="sm">{t("Running")}</CdsBadge>;
      case "added": return removable.includes(row.id) ? <CdsButton size="sm" variant="ghost" data-import-core-remove={row.id} onClick={() => onRemove?.(row.id)}>{t("Remove")}</CdsButton>
        : <CdsBadge variant="neutral" size="sm">{t("Has chats")}</CdsBadge>;
      case "ready": return <CdsButton size="sm" variant="secondary" data-import-core-add={row.id} onClick={() => onAdd?.(row.id)}>{t("Add")}</CdsButton>;
      case "download": return <CdsButton size="sm" variant="secondary" icon="Download" busy={pending === row.id} disabled={busy} data-import-core-install={row.id} onClick={() => install(row)}>{t("Install")}</CdsButton>;
      case "downloading": return <CdsButton size="sm" variant="ghost" onClick={() => void call("cores", { op: "cancel", id: row.id })}>{t("Cancel")}</CdsButton>;
      case "pack": return <CdsButton size="sm" variant="secondary" disabled={busy} data-import-core-pack={row.id} onClick={() => void importer.inspectPath(row.path)}>{t("Add")}</CdsButton>;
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
