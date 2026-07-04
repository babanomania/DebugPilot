/** Minimal inline SVG sparkline — no charting library needed for a row of daily counts. */
export function Sparkline({ counts }: { counts: number[] }) {
  const width = 80;
  const height = 24;
  const max = Math.max(1, ...counts);

  const points = counts
    .map((count, index) => {
      const x = (index / Math.max(1, counts.length - 1)) * width;
      const y = height - (count / max) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="text-indigo-500 dark:text-indigo-400"
      aria-label={`Report frequency over the last ${counts.length} days`}
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
