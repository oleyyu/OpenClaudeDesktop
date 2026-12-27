import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CdsButton } from "./cds-core.mjs";
import { Icon } from "./icons.jsx";
import { SourceDialog, SourceDialogFooter } from "./source-dialog.jsx";
import { appUpdateStore } from "./app-update-store.mjs";
import { formatUpdateBytes, shouldShowUpdateCard } from "../electron/app-update-model.mjs";
import { getLocale, t } from "../electron/i18n/index.mjs";
import "./source-app-update.css";

function formatPublishedDate(iso) {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  try {
    return new Intl.DateTimeFormat(getLocale(), { year: "numeric", month: "short", day: "numeric" }).format(new Date(time));
  } catch {
    return "";
  }
}

function summarizeNotes(notes) {
  if (typeof notes !== "string" || !notes.trim()) return "";
  const lines = notes
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").trim())
    .filter(Boolean);
  return lines.slice(0, 2).join(" · ");
}

function UpdateProgress({ status, progress }) {
  const percent = Number.isFinite(progress?.percent) ? progress.percent : null;
  const indeterminate = status === "verifying" || percent === null;
  const downloaded = formatUpdateBytes(progress?.downloadedBytes);
  const total = formatUpdateBytes(progress?.totalBytes);
  const label = status === "verifying"
    ? t("Verifying and preparing update…")
    : percent !== null
      ? t("Downloading update… {percent}%", { percent: String(percent) })
      : t("Downloading update…");

  return (
    <div className="flex flex-col gap-1.5">
      <div className="app-update-progress-track" role="progressbar" aria-valuenow={percent ?? undefined} aria-valuemin={0} aria-valuemax={100}>
        <div
          className="app-update-progress-fill"
          data-indeterminate={indeterminate ? "true" : undefined}
          style={indeterminate ? undefined : { width: `${Math.max(2, Math.min(100, percent))}%` }}
        />
      </div>
      <div className="app-update-progress-meta">
        <span>{label}</span>
        {status === "downloading" && downloaded && (
          <span>{total ? `${downloaded} / ${total}` : downloaded}</span>
        )}
      </div>
    </div>
  );
}

function FloatingUpdateCard({ state }) {
  const [busy, setBusy] = useState(false);
  const available = state.available;
  if (!available) return null;

  const isDownloading = state.status === "downloading" || state.status === "verifying";
  const isReady = state.status === "ready";
  const summary = summarizeNotes(available.notes);

  const runAction = async (fn) => {
    setBusy(true);
    try { await fn(); }
    catch {}
    finally { setBusy(false); }
  };

  return createPortal(
    <div className="cds-root app-update-card-scope" data-cds-portal="" role="region" aria-label={t("Software update")}>
      <div className="app-update-card" data-testid="app-update-card" data-status={state.status}>
        <div className="app-update-card-header">
          <div className="app-update-card-title-row">
            <Icon name={isReady ? "CheckCircle" : "Download"} size={16} />
            <span className="app-update-card-title">
              {isReady
                ? t("Update ready to install")
                : isDownloading
                  ? t("Updating OpenClaude Desktop")
                  : t("Update available")}
            </span>
            <span className="app-update-version-pill">{`v${available.version}`}</span>
          </div>
          {!isDownloading && (
            <button
              type="button"
              className="app-update-card-close"
              aria-label={t("Dismiss")}
              onClick={() => void appUpdateStore.dismiss()}
            >
              <Icon name="X" size={14} />
            </button>
          )}
        </div>

        {isDownloading ? (
          <UpdateProgress status={state.status} progress={state.progress} />
        ) : isReady ? (
          <p className="app-update-card-summary">
            {state.canAutoReplace
              ? t("OpenClaude Desktop {version} is ready. Restart to automatically replace the app.", { version: `v${available.version}` })
              : t("OpenClaude Desktop {version} is downloaded and ready to open.", { version: `v${available.version}` })}
          </p>
        ) : (
          <p className="app-update-card-summary">
            {summary || t("OpenClaude Desktop {version} is available on GitHub.", { version: `v${available.version}` })}
          </p>
        )}

        <div className="app-update-card-actions">
          {isDownloading ? (
            <>
              <CdsButton size="sm" variant="secondary" onClick={() => void appUpdateStore.openDialog()}>
                {t("Details")}
              </CdsButton>
              <CdsButton size="sm" variant="ghost" onClick={() => void appUpdateStore.cancelDownload()}>
                {t("Cancel")}
              </CdsButton>
            </>
          ) : isReady ? (
            <>
              <CdsButton size="sm" variant="primary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.install())}>
                {state.canAutoReplace ? t("Restart to update") : t("Reveal app")}
              </CdsButton>
              <CdsButton size="sm" variant="secondary" disabled={busy} onClick={() => void appUpdateStore.dismiss()}>
                {t("Later")}
              </CdsButton>
            </>
          ) : (
            <>
              <CdsButton size="sm" variant="primary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.download())}>
                {t("Update now")}
              </CdsButton>
              <CdsButton size="sm" variant="secondary" disabled={busy} onClick={() => void appUpdateStore.dismiss()}>
                {t("Not now")}
              </CdsButton>
            </>
          )}
        </div>

        {!isDownloading && !isReady && (
          <div className="app-update-card-links">
            <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.openDialog()}>
              {t("Release notes")}
            </button>
            <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.skip()}>
              {t("Skip this version")}
            </button>
            <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.setNotifications(false)}>
              {t("Turn off update notifications")}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function UpdateDialog({ state }) {
  const [busy, setBusy] = useState(false);
  const available = state.available;
  const isChecking = state.status === "checking";
  const isDownloading = state.status === "downloading" || state.status === "verifying";
  const isReady = state.status === "ready";
  const isInstalling = state.status === "installing";
  const isError = state.status === "error";
  const isUpToDate = state.status === "up-to-date" || (!available && !isChecking && !isError);

  const runAction = async (fn) => {
    setBusy(true);
    try { await fn(); }
    catch {}
    finally { setBusy(false); }
  };

  const title = isChecking
    ? t("Checking for updates…")
    : isReady
      ? t("Update ready to install")
      : isInstalling
        ? t("Restarting to install update…")
        : isDownloading
          ? t("Downloading update")
          : available
            ? t("Update available")
            : isError
              ? t("Update check failed")
              : t("You’re up to date");

  const sizeLabel = formatUpdateBytes(available?.asset?.size);
  const dateLabel = formatPublishedDate(available?.publishedAt);

  return (
    <SourceDialog
      open={state.promptOpen === true}
      size="md"
      title={title}
      onClose={() => void appUpdateStore.closeDialog()}
      className="app-update-dialog"
    >
      {isChecking && (
        <div>
          <p className="app-update-dialog-hint">
            {t("Checking GitHub Releases for a newer version of OpenClaude Desktop (current: {version})…", {
              version: `v${state.currentVersion || "0.3"}`,
            })}
          </p>
          <div className="app-update-progress-track">
            <div className="app-update-progress-fill" data-indeterminate="true" />
          </div>
          <SourceDialogFooter>
            <CdsButton variant="secondary" onClick={() => void appUpdateStore.closeDialog()}>{t("Close")}</CdsButton>
          </SourceDialogFooter>
        </div>
      )}

      {!isChecking && isUpToDate && (
        <div>
          <p className="app-update-dialog-hint">
            {t("OpenClaude Desktop {version} is the latest available version.", {
              version: `v${state.currentVersion || "0.3"}`,
            })}
          </p>
          <SourceDialogFooter>
            <CdsButton variant="secondary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.check({ manual: true, openDialog: true }))}>
              {t("Check again")}
            </CdsButton>
            <CdsButton variant="primary" onClick={() => void appUpdateStore.closeDialog()}>{t("Done")}</CdsButton>
          </SourceDialogFooter>
        </div>
      )}

      {!isChecking && isError && (
        <div>
          <div className="app-update-dialog-error" role="alert">
            {state.error || t("Couldn’t check for updates.")}
          </div>
          <SourceDialogFooter>
            <CdsButton variant="ghost" onClick={() => void appUpdateStore.openRelease()}>
              {t("Open GitHub Releases")}
            </CdsButton>
            <CdsButton variant="secondary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.check({ manual: true, openDialog: true }))}>
              {t("Try again")}
            </CdsButton>
            <CdsButton variant="primary" onClick={() => void appUpdateStore.closeDialog()}>{t("Close")}</CdsButton>
          </SourceDialogFooter>
        </div>
      )}

      {!isChecking && !isError && available && (
        <div>
          <div className="app-update-dialog-meta">
            <span>{`v${state.currentVersion} → v${available.version}`}</span>
            {dateLabel && <span>· {dateLabel}</span>}
            {sizeLabel && <span>· {sizeLabel}</span>}
          </div>

          {available.notes ? (
            <div className="app-update-dialog-notes">{available.notes}</div>
          ) : (
            <p className="app-update-dialog-hint">
              {t("A new release ({name}) is available on GitHub.", { name: available.name || `v${available.version}` })}
            </p>
          )}

          {(isDownloading || isInstalling) && (
            <div className="mb-3">
              <UpdateProgress status={isInstalling ? "verifying" : state.status} progress={state.progress} />
            </div>
          )}

          {!isDownloading && !isReady && !isInstalling && (
            <p className="app-update-dialog-hint">
              {state.canAutoReplace
                ? t("OpenClaude Desktop will download the update and automatically replace {target} when you restart.", {
                  target: state.targetAppPath || "/Applications/OpenClaude Desktop.app",
                })
                : t("This build cannot self-replace automatically. You can download the update and install it manually.")}
            </p>
          )}

          {isReady && (
            <p className="app-update-dialog-hint">
              {state.canAutoReplace
                ? t("The new app bundle has been verified. Restart now to replace {target} and reopen OpenClaude Desktop.", {
                  target: state.targetAppPath || "/Applications/OpenClaude Desktop.app",
                })
                : t("The new app bundle is ready in your updates folder. Reveal it in Finder to replace manually.")}
            </p>
          )}

          <div className="app-update-dialog-footer-bar">
            <div className="app-update-dialog-footer-left">
              {!isDownloading && !isInstalling && (
                <>
                  {!isReady && (
                    <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.skip()}>
                      {t("Skip this version")}
                    </button>
                  )}
                  {state.notificationsEnabled && (
                    <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.setNotifications(false)}>
                      {t("Turn off update notifications")}
                    </button>
                  )}
                  <button type="button" className="app-update-text-link" onClick={() => void appUpdateStore.openRelease()}>
                    {t("View on GitHub")}
                  </button>
                </>
              )}
            </div>

            <div className="app-update-dialog-footer-right">
              {isDownloading ? (
                <>
                  <CdsButton variant="secondary" onClick={() => void appUpdateStore.closeDialog()}>
                    {t("Keep in background")}
                  </CdsButton>
                  <CdsButton variant="ghost" onClick={() => void appUpdateStore.cancelDownload()}>
                    {t("Cancel")}
                  </CdsButton>
                </>
              ) : isReady ? (
                <>
                  <CdsButton variant="secondary" disabled={busy} onClick={() => void appUpdateStore.closeDialog()}>
                    {t("Later")}
                  </CdsButton>
                  <CdsButton variant="primary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.install())}>
                    {state.canAutoReplace ? t("Restart to update") : t("Reveal app")}
                  </CdsButton>
                </>
              ) : isInstalling ? (
                <CdsButton variant="secondary" disabled>{t("Restarting…")}</CdsButton>
              ) : (
                <>
                  <CdsButton variant="secondary" disabled={busy} onClick={() => void appUpdateStore.dismiss()}>
                    {t("Not now")}
                  </CdsButton>
                  <CdsButton variant="primary" disabled={busy} onClick={() => void runAction(() => appUpdateStore.download())}>
                    {t("Update now")}
                  </CdsButton>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </SourceDialog>
  );
}

export function AppUpdateHost({ ready = true }) {
  const state = useSyncExternalStore(appUpdateStore.subscribe, appUpdateStore.getState, appUpdateStore.getState);

  useEffect(() => {
    if (ready) void appUpdateStore.refresh();
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      {shouldShowUpdateCard(state) && <FloatingUpdateCard state={state} />}
      <UpdateDialog state={state} />
    </>
  );
}
