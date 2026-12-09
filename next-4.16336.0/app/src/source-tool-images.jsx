import React, { useRef, useState } from "react";
import { SourceImageViewer } from "./source-image-viewer.jsx";
import { SourceMenu } from "./source-menu.jsx";
import { useSourceToasts } from "./source-toast.jsx";
import { copyableImage, isLocalMediaUrl } from "./local-media-url.mjs";
import { imagePng } from "./response-image-model.mjs";
import { contextMenuOrigin } from "./transcript-context-menu-model.mjs";
import "./source-generic-tool.css";
import { t } from "../electron/i18n/index.mjs";

// QO (approval-current.js:7398-7445): a tool's output images as a "flex flex-col items-start
// gap-1 pt-md" column of buttons ('View screenshot', cursor-zoom-in, rounded-sm, focus shadow),
// each holding the $oe thumbnail img (:7389-7397, "max-w-full max-h-[360px] w-auto rounded-[5px]
// border", alt ''). A press opens the image viewer on it ('Screenshot'). RN hoists the column out of a
// standalone row's collapsible body but keeps it in the row's own root, after the body (:17093,
// :17302; SourceStep's `after` slot), so the row stays one transcript item; FN puts it in the body of
// a row inside a group (:17324). Right-clicking a thumbnail offers Copy image / Save image over the
// host's image IPC (using copyableImage / media:data-url for U-2 claude-media:// URLs).
export function SourceToolImages({ images, itemId }) {
  const [open, setOpen] = useState(null);
  const [menu, setMenu] = useState(null);
  const buttons = useRef([]);
  const toasts = useSourceToasts();
  if (!images?.length) return null;

  const runAction = async (kind, index) => {
    const call = globalThis.desktop?.call;
    const url = images[index];
    const button = buttons.current[index];
    const img = button?.querySelector?.("img") ?? null;
    try {
      if (typeof call !== "function" || !url) throw new Error("Image actions unavailable.");
      if (kind === "copy") {
        const ready = await copyableImage(img ?? { src: url }, { call });
        const result = await call("image:copy", { dataUrl: imagePng(ready), name: "screenshot.png" });
        if (result?.copied) toasts?.add?.(t("Image copied to clipboard."), { variant: "neutral" });
      } else {
        let dataUrl = url, name = "screenshot";
        if (isLocalMediaUrl(url)) {
          const loaded = await call("media:data-url", { url });
          if (typeof loaded?.dataUrl !== "string" || !loaded.dataUrl.startsWith("data:image/")) throw new Error("Image bytes unavailable.");
          dataUrl = loaded.dataUrl;
          if (loaded.name) name = loaded.name;
        }
        const result = await call("image:save", { dataUrl, name });
        if (result?.saved) toasts?.add?.(t("Image saved."), { variant: "neutral" });
      }
    } catch (error) {
      const text = kind === "copy" ? t("Couldn’t copy image.") : t("Couldn’t save image.");
      console.warn(text, error);
      toasts?.add?.(text, { variant: "danger" });
    }
  };

  return (
    <div className="stimg" data-tool-images-for={itemId}>
      {images.map((url, index) => (
        <button key={index} ref={(node) => { buttons.current[index] = node; }} type="button" className="stimg-button"
          aria-label={t("View screenshot")} onClick={() => setOpen(index)}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const origin = contextMenuOrigin(event);
            setMenu({ index, point: origin.point, byKeyboard: origin.byKeyboard });
          }}>
          <img src={url} alt="" className="stimg-img" draggable={false} />
        </button>
      ))}
      {menu !== null && images[menu.index] ? (
        <SourceMenu.Popup anchor={buttons.current[menu.index]} trigger={buttons.current[menu.index]} point={menu.point}
          dataCds="ContextMenu" layer="contextmenu" label={t("Image actions")}
          initialHighlight={menu.byKeyboard ? "first" : undefined} onClose={() => setMenu(null)}>
          <SourceMenu.Item onClick={() => { void runAction("copy", menu.index); }}>{t("Copy image")}</SourceMenu.Item>
          <SourceMenu.Item onClick={() => { void runAction("save", menu.index); }}>{t("Save image")}</SourceMenu.Item>
        </SourceMenu.Popup>
      ) : null}
      {open !== null && images[open] ? (
        <SourceImageViewer src={images[open]} alt={t("Screenshot")} originRef={{ current: buttons.current[open] }} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}
