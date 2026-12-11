import icons from "../src/generated/icons.json";

/* The official glyph set: 371 named codepoints in the private-use area,
   rendered through the anthropicons font. Names match the iOS
   `AnthropiconName` enum, so a name taken from the shipped app resolves here. */

const warned = new Set();

export function codepointFor(name) {
  const cp = icons[name];
  if (typeof cp === "number") return cp;
  // tolerate the lowercase / dotted forms found in Assets.car ("anthropicon.add")
  const alt = name.replace(/^anthropicon\./, "");
  const upper = alt.charAt(0).toUpperCase() + alt.slice(1);
  if (typeof icons[upper] === "number") return icons[upper];
  if (!warned.has(name)) {
    warned.add(name);
    console.warn(`[icons] unknown glyph "${name}", falling back to Add`);
  }
  return icons.Add;
}

export function Icon({ name, size, className = "", style, title }) {
  const ch = String.fromCodePoint(codepointFor(name));
  return (
    <i
      className={`ai ${className}`.trim()}
      data-cp={ch}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      role={title ? "img" : undefined}
      style={{ ...(size ? { fontSize: size } : null), ...style }}
    />
  );
}

export default Icon;
