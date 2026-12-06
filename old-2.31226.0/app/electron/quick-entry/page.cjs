// Quick Entry's page (OpenClaude Desktop 0.1): a self-contained page drawn after the official 2.31226.0 web Quick
// Entry, reference/installed-2.31226.0-20261012/asar/.vite/renderer/quick_window/quick-window.html and its
// assets/main-Ce5wsNGE.js (the same sheet and markup as 2.42304.0's). Hand-written (0.1 has no slice of that page);
// what it follows:
//   - markup: div.container > div.app-logo (the 18px starburst, #D97757) + div.input-box > textarea#prompt-input
//     (maxlength 16384, placeholder "What can I help you with today?", S3MXlbjkax);
//   - sheet: the container's light gradient (#fff → #f5f5faf2) and dark one (#403f3ef2 → #292523), radius 16 with a
//     0.5px #0003 / #fff3 hairline at 17, the 56px logo cell and bar, the 16px / 150% prompt (8px padding, -8px start
//     margin), the #6b7280 / #a6a39b placeholder, body.darkTheme from prefers-color-scheme;
//   - load handler: the placeholder from DesktopIntl, requestSkooch(scrollWidth, scrollHeight) 750 ms after the last
//     input, a click outside the container dismisses with nothing, Enter (no Shift / Alt) submits and clears, Escape
//     (keyup) dismisses, the wheel scrolls a long prompt, drops are refused, the field is focused on load.
// Host additions (the official app draws them in its native macOS bar, for which no page exists): the target button
// ("New Chat ⌄", opening main's target menu) and the orange send button, sized to the 56px bar.
const WIDTH = 760, HEIGHT = 470;

// The app's own copies of the official fonts (prepare-ui.mjs copies them to public/assets/v1, served from dist/assets/v1).
const FONTS = Object.freeze({ roman: "cc27851ad-DDVos-BJ.woff2", italic: "c9d3a3a49-CJtkx3-S.woff2" });

const SPARK_PATH = "M52.4285 162.873L98.7844 136.879L99.5485 134.602L98.7844 133.334H96.4921L88.7237 132.862L62.2346 132.153L39.3113 131.207L17.0249 130.026L11.4214 128.844L6.2 121.873L6.7094 118.447L11.4214 115.257L18.171 115.847L33.0711 116.911L55.485 118.447L71.6586 119.392L95.728 121.873H99.5485L100.058 120.337L98.7844 119.392L97.7656 118.447L74.5877 102.732L49.4995 86.1905L36.3823 76.62L29.3779 71.7757L25.8121 67.2858L24.2839 57.3608L30.6515 50.2716L39.3113 50.8623L41.4763 51.4531L50.2636 58.1879L68.9842 72.7209L93.4357 90.6804L97.0015 93.6343L98.4374 92.6652L98.6571 91.9801L97.0015 89.2625L83.757 65.2772L69.621 40.8192L63.2534 30.6579L61.5978 24.632C60.9565 22.1032 60.579 20.0111 60.579 17.4246L67.8381 7.49965L71.9133 6.19995L81.7193 7.49965L85.7946 11.0443L91.9074 24.9865L101.714 46.8451L116.996 76.62L121.453 85.4816L123.873 93.6343L124.764 96.1155H126.292V94.6976L127.566 77.9197L129.858 57.3608L132.15 30.8942L132.915 23.4505L136.608 14.4708L143.994 9.62643L149.725 12.344L154.437 19.0788L153.8 23.4505L150.998 41.6463L145.522 70.1215L141.957 89.2625H143.994L146.414 86.7813L156.093 74.0206L172.266 53.698L179.398 45.6635L187.803 36.802L193.152 32.5484H203.34L210.726 43.6549L207.415 55.1159L196.972 68.3492L188.312 79.5739L175.896 96.2095L168.191 109.585L168.882 110.689L170.738 110.53L198.755 104.504L213.91 101.787L231.994 98.7149L240.144 102.496L241.036 106.395L237.852 114.311L218.495 119.037L195.826 123.645L162.07 131.592L161.696 131.893L162.137 132.547L177.36 133.925L183.855 134.279H199.774L229.447 136.524L237.215 141.605L241.8 147.867L241.036 152.711L229.065 158.737L213.019 154.956L175.45 145.977L162.587 142.787H160.805V143.85L171.502 154.366L191.242 172.089L215.82 195.011L217.094 200.682L213.91 205.172L210.599 204.699L188.949 188.394L180.544 181.069L161.696 165.118H160.422V166.772L164.752 173.152L187.803 207.771L188.949 218.405L187.294 221.832L181.308 223.959L174.813 222.777L161.187 203.754L147.305 182.486L136.098 163.345L134.745 164.2L128.075 235.42L125.019 239.082L117.887 241.8L111.902 237.31L108.718 229.984L111.902 215.452L115.722 196.547L118.779 181.541L121.58 162.873L123.291 156.636L123.14 156.219L121.773 156.449L107.699 175.752L86.304 204.699L69.3663 222.777L65.291 224.431L58.2867 220.768L58.9235 214.27L62.8713 208.48L86.304 178.705L100.44 160.155L109.551 149.507L109.462 147.967L108.959 147.924L46.6977 188.512L35.6182 189.93L30.7788 185.44L31.4156 178.115L33.7079 175.752L52.4285 162.873Z";

const STYLE = String.raw`
:root { --qe-fg: black; --qe-muted: #6b7280; color-scheme: light dark;
  --font-anthropic-sans: "anthropic-sans", ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans", sans-serif; }
body.darkTheme { --qe-fg: white; --qe-muted: #a6a39b; }
html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: transparent; color: var(--qe-fg);
  -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
body { -webkit-app-region: no-drag; }
*, *::before, *::after { box-sizing: border-box; }
.container { -webkit-app-region: drag; position: relative; display: flex; flex-direction: row; align-items: flex-start; width: 100%;
  min-height: 56px; font-family: var(--font-anthropic-sans); border-radius: 16px; background: linear-gradient(#fff, #f5f5faf2); }
.container::before { content: ""; pointer-events: none; position: absolute; inset: 0; border: 0.5px solid #0003; border-radius: 17px; }
body.darkTheme .container { background: linear-gradient(#403f3ef2, #292523); }
body.darkTheme .container::before { border-color: #fff3; }
.app-logo { flex: none; display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; }
.input-box { display: flex; flex: 1; flex-direction: row; align-items: center; min-width: 0; min-height: 56px; }
.input-box textarea { -webkit-app-region: no-drag; display: block; flex: auto; width: 100%; min-height: 24px; max-height: calc(100vh - 100px);
  margin: 0 12px 0 -8px; padding: 8px; border: none; outline: none; resize: none; overflow-y: auto; field-sizing: content; background: transparent;
  color: var(--qe-fg); font: normal 400 16px/150% var(--font-anthropic-sans); box-shadow: none; }
.input-box textarea::placeholder { color: var(--qe-muted); opacity: 1; }
.qe-target, .qe-send { -webkit-app-region: no-drag; flex: none; appearance: none; border: 0; margin: 0; padding: 0; cursor: default;
  font-family: var(--font-anthropic-sans); }
.qe-target { display: flex; align-items: center; gap: 6px; max-width: 220px; height: 32px; margin: 12px 8px 0 0; padding: 0 8px;
  border-radius: 8px; background: transparent; color: var(--qe-muted); font-size: 13px; line-height: 20px; }
.qe-target:hover, .qe-target[aria-expanded="true"] { background: rgba(0, 0, 0, 0.05); }
body.darkTheme .qe-target:hover, body.darkTheme .qe-target[aria-expanded="true"] { background: rgba(255, 255, 255, 0.08); }
.qe-target-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.qe-target svg { flex: none; width: 8px; height: 4.5px; }
.qe-send { display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; margin: 12px 12px 0 0; border-radius: 8px;
  background: #d97757; color: #fff; }
.qe-send:hover { background: #c6613f; }
.qe-send:disabled { opacity: 0.5; }
.qe-send svg { width: 16px; height: 16px; }
.qe-target:focus-visible, .qe-send:focus-visible { outline: 2px solid rgba(217, 119, 87, 0.6); outline-offset: 2px; }
`;

// The official load handler's behaviour over the bridges the preload exposes (claude.internal.ui QuickWindow,
// claude.hybrid DesktopIntl), then the host's target and send buttons (quickEntryHost).
const SCRIPT = String.raw`
(() => {
  const quick = globalThis["claude.internal.ui"]?.QuickWindow;
  const intl = globalThis["claude.hybrid"]?.DesktopIntl;
  const host = globalThis.quickEntryHost;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const theme = () => { document.body.className = dark.matches ? "darkTheme" : ""; };
  theme(); dark.addEventListener("change", theme);

  const input = document.getElementById("prompt-input"), container = document.querySelector(".container");
  let newChatPlaceholder = input.placeholder, state = null;
  const applyLocale = (locale, messages) => {
    if (locale) document.documentElement.lang = locale;
    newChatPlaceholder = messages && typeof messages.S3MXlbjkax === "string" ? messages.S3MXlbjkax : "What can I help you with today?";
    if (!state?.target) input.placeholder = newChatPlaceholder;
  };
  Promise.resolve(intl?.getInitialLocale?.()).then((value) => applyLocale(value?.locale, value?.messages), () => {});
  intl?.onLocaleChanged?.(applyLocale);

  const send = document.createElement("button");
  let skooch = 0;
  const sync = () => { send.disabled = input.value.trim().length < 3; };
  input.addEventListener("input", () => {
    sync();
    clearTimeout(skooch);
    skooch = setTimeout(() => quick?.requestSkooch?.(container.scrollWidth, container.scrollHeight), 750);
  });
  const submit = () => { quick?.requestDismiss?.(input.value); input.value = ""; sync(); };
  document.body.addEventListener("click", (event) => {
    if (container && event.target instanceof Node && container.contains(event.target)) return;
    input.focus(); quick?.requestDismiss?.(null);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.isComposing && event.target === input) { event.preventDefault(); submit(); }
  });
  document.addEventListener("keyup", (event) => { if (event.key === "Escape") quick?.requestDismiss?.(null); });
  input.addEventListener("wheel", (event) => { if (input.scrollHeight > input.clientHeight) { event.preventDefault(); input.scrollTop += event.deltaY; } }, { passive: false });
  for (const type of ["dragenter", "dragover", "dragleave", "drop"]) input.addEventListener(type, (event) => {
    event.preventDefault(); event.stopPropagation();
    if (event.dataTransfer) { event.dataTransfer.effectAllowed = "none"; event.dataTransfer.dropEffect = "none"; }
  }, { passive: false });

  const svg = (markup) => { const holder = document.createElement("span"); holder.innerHTML = markup; return holder.firstElementChild; };
  const target = document.createElement("button");
  target.type = "button"; target.className = "qe-target"; target.id = "qe-target";
  target.setAttribute("aria-haspopup", "menu"); target.setAttribute("aria-expanded", "false");
  const label = document.createElement("span");
  label.className = "qe-target-label";
  target.append(label, svg('<svg viewBox="0 0 8 4.5" fill="none" aria-hidden="true"><path d="M0.75 0.75L4 3.75 7.25 0.75" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
  send.type = "button"; send.className = "qe-send"; send.id = "qe-send";
  send.append(svg('<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 13V3.5M3.8 7.7L8 3.5l4.2 4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
  container.append(target, send);
  sync();

  const render = (next) => {
    if (!next || typeof next !== "object" || !next.labels) return;
    state = next;
    const chat = next.target;
    label.textContent = chat ? chat.chatName : next.labels.newChat;
    target.title = chat ? chat.chatName : "";
    send.setAttribute("aria-label", next.labels.send);
    input.placeholder = chat ? next.labels.existingChatPlaceholder : newChatPlaceholder;
  };
  Promise.resolve(host?.getState?.()).then(render, () => {});
  host?.onState?.(render);
  target.addEventListener("click", () => {
    const box = target.getBoundingClientRect();
    target.setAttribute("aria-expanded", "true");
    Promise.resolve(host?.openTargetMenu?.({ x: Math.round(box.left), y: Math.round(box.bottom + 6) }))
      .catch(() => {}).then(() => { target.setAttribute("aria-expanded", "false"); input.focus(); });
  });
  send.addEventListener("click", () => { submit(); input.focus(); });
  setTimeout(() => input.focus(), 0);
})();
`;

/** The page's HTML. `fontBase` is the URL (with a trailing slash) of the folder holding the app's font copies. */
function quickEntryPage({ fontBase = "" } = {}) {
  const fonts = fontBase ? `@font-face { font-family: anthropic-sans; font-style: normal; font-weight: 300 800; font-display: swap; src: url(${fontBase}${FONTS.roman}) format("woff2"); }
@font-face { font-family: anthropic-sans; font-style: italic; font-weight: 300 800; font-display: swap; src: url(${fontBase}${FONTS.italic}) format("woff2"); }` : "";
  return [
    "<!doctype html>",
    '<html style="background-color: transparent">',
    '<head><meta charset="utf-8">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src file: app:; img-src data:\">",
    `<style>${fonts}\n${STYLE}</style>`,
    "</head>",
    '<body id="body" style="background-color: transparent">',
    '<div class="container">',
    `<div class="app-logo"><svg width="18px" height="18px" viewBox="0 0 248 248" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${SPARK_PATH}" fill="#D97757"/></svg></div>`,
    '<div class="input-box"><textarea id="prompt-input" placeholder="What can I help you with today?" maxlength="16384"></textarea></div>',
    "</div>",
    `<script>${SCRIPT}</script>`,
    "</body></html>",
  ].join("\n");
}

module.exports = { quickEntryPage, WIDTH, HEIGHT, FONTS, STYLE, SCRIPT };
