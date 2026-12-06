// Import Core (multi-core sidebar): the sidebar's "Import Core" row (frame-sidebar-nav-import-row.jsx) opens this dialog.
// It lists the agent cores OpenClaude Desktop can run (core-groups-model.mjs importCoreRows over the cores list and the
// bundled Extension Packs) and puts the one the user picks in the sidebar: a core already set up here is added at once, a
// release is downloaded first (core-manager.cjs, progress from polling the list as Settings › Cores does), a bundled or
// dropped pack goes through the Extension Pack confirmation (source-extension-import.jsx). An added core gets its own
// section in the Code list (Group by › Core), where a chat of another core can be dropped to continue in it;
// non-running cores in the sidebar also offer Switch and a More menu (Hide / Delete).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActionDialog } from "./source-session-actions.jsx";
import { CdsBadge, CdsButton, CdsDropdown } from "./cds-core.mjs";
import { SourceConfirmationDialog } from "./source-dialog.jsx";
import { SourceBrandLogo } from "./source-brand-logo.jsx";
import { SourceExtensionDropZone, useExtensionImport } from "./source-extension-import.jsx";
import { useAfterMenuClose } from "./source-row-menu-6.jsx";
import { cleanErrorReason } from "./action-error-model.mjs";
import { registerCores } from "../electron/core-registry.mjs";
import { importCoreRows } from "./core-groups-model.mjs";
import { t, tn } from "../electron/i18n/index.mjs";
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
 * @param {string[]} [props.removable] legacy prop for manually added sidebar cores
 * @param {Record<string, number>} [props.chatCounts] number of Code chats recorded per core id
 * @param {(id: string) => void} props.onAdd puts a core in the sidebar
 * @param {(id: string) => void} [props.onRemove] legacy remove callback
 * @param {(id: string) => void} [props.onSwitch] switches the running core to this one
 * @param {(id: string) => void} [props.onHide] hides this core (and its chats) from the sidebar
 * @param {(id: string) => Promise<any> | void} [props.onDelete] removes this core and deletes its sidebar chats
 */
export function ImportCoreDialog({ desktopCall, running = null, inSidebar = [], removable = [], chatCounts = {}, onAdd, onRemove, onSwitch, onHide, onDelete, onClose, ...dialog }) {
  void removable;
  const [listing, setListing] = useState(null), [bundled, setBundled] = useState([]);
  const [errors, setErrors] = useState({}), [pending, setPending] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null), [deleting, setDeleting] = useState(false);
  const afterClose = useAfterMenuClose();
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
  const runDelete = async (id) => {
    setError(id, ""); setDeleting(true);
    try {
      await Promise.resolve(onDelete ? onDelete(id) : onRemove?.(id));
      setConfirmDelete(null);
    } catch (failure) {
      setError(id, reason(failure));
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };
  const requestDelete = (row) => {
    const count = Number(chatCounts?.[row.id]) || 0;
    if (count === 0) { void runDelete(row.id); return; }
    afterClose(() => setConfirmDelete({ row, count }));
  };
  const action = (row) => {
    const busy = !!pending || deleting;
    switch (row.state) {
      case "running": return <CdsBadge variant="neutral" size="sm">{t("Running")}</CdsBadge>;
      case "added": return <div className="sic-actions">
        <CdsButton size="sm" variant="secondary" disabled={busy} data-import-core-switch={row.id} onClick={() => onSwitch?.(row.id)}>{t("Switch")}</CdsButton>
        <CdsDropdown.Root>
          <CdsDropdown.Trigger render={<CdsButton size="sm" variant="ghost" iconOnly icon="DotsHorizontal" tooltip={false} disabled={busy}
            data-import-core-more={row.id} aria-label={t("More options for {label}", { label: row.name })} />} />
          <CdsDropdown.Popup align="end">
            <CdsDropdown.Item icon="EyeSlash" data-import-core-hide={row.id} onClick={() => onHide?.(row.id)}>{t("Hide")}</CdsDropdown.Item>
            <CdsDropdown.Item variant="danger" icon="Trash" data-import-core-delete={row.id} onClick={() => requestDelete(row)}>{t("Delete")}</CdsDropdown.Item>
          </CdsDropdown.Popup>
        </CdsDropdown.Root>
      </div>;
      case "ready": return <CdsButton size="sm" variant="secondary" disabled={busy} data-import-core-add={row.id} onClick={() => onAdd?.(row.id)}>{t("Add")}</CdsButton>;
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
    {confirmDelete && <SourceConfirmationDialog open layer={NESTED_LAYER} confirmVariant="danger" pending={deleting}
      title={t("Delete {core}’s chats?", { core: confirmDelete.row.name })}
      body={tn(confirmDelete.count, "This removes {core} from the sidebar and deletes its {count} chat from OpenClaude Desktop.",
        "This removes {core} from the sidebar and deletes its {count} chats from OpenClaude Desktop.", { core: confirmDelete.row.name, count: confirmDelete.count })}
      confirmLabel={t("Delete")} onCancel={() => setConfirmDelete(null)} onConfirm={() => void runDelete(confirmDelete.row.id)} />}
  </ActionDialog>;
}
