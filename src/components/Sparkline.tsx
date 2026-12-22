import React from 'react';

/** Small line chart of recent prices. */
const Sparkline: React.FC<{ values: number[]; up: boolean; height?: number }> = ({ values, up, height = 40 }) => {
  if (values.length < 2) return <div style={{ height }} />;

  const w = 200;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    height - 3 - ((v - min) / span) * (height - 6),
  ]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const color = up ? 'rgb(var(--c-gain))' : 'rgb(var(--c-loss))';

  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full block" style={{ height }} aria-hidden="true">
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

export default Sparkline;
