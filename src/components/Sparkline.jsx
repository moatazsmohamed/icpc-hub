/** رسم صغير لاتجاه آخر 7 أيام — SVG خالص بدون مكتبات */
export default function Sparkline({ values, width = 84, height = 26, color = 'var(--accent)' }) {
  const max = Math.max(...values, 1);
  const step = width / Math.max(values.length - 1, 1);
  const points = values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - (v / max) * (height - 4) - 2).toFixed(1)}`)
    .join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={width}
        cy={height - (values[values.length - 1] / max) * (height - 4) - 2}
        r="2.4"
        fill={color}
      />
    </svg>
  );
}
