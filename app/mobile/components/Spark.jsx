/* The Claude spark — twelve round-capped rays on a solid core, long and short
   alternating. Rebuilt from the shape the app draws at 36×36 (the AX tree
   reports it as custom.claude.spark; no vector ships in the bundle). */
export default function Spark({ size = 36, className = "", style }) {
  const rays = [];
  for (let i = 0; i < 12; i += 1) {
    const a = ((i * 30 + 9) * Math.PI) / 180;
    const outer = i % 2 === 0 ? 13.4 : 10.6;
    const inner = 3.2;
    rays.push(
      `M${(18 + Math.cos(a) * inner).toFixed(2)} ${(18 + Math.sin(a) * inner).toFixed(2)}` +
        `L${(18 + Math.cos(a) * outer).toFixed(2)} ${(18 + Math.sin(a) * outer).toFixed(2)}`
    );
  }

  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="18" cy="18" r="4.4" fill="currentColor" />
      <path
        d={rays.join("")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
