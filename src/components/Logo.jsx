/**
 * شعار ICPC Hub — نفس علامة صفحة الهوية البصرية:
 * عقدة في النص وأربع أطراف حواليها (فكرة الـ hub-and-spoke).
 */
export default function Logo({ size = 34, title = 'ICPC Hub' }) {
  return (
    <svg
      viewBox="0 0 72 72"
      width={size}
      height={size}
      role="img"
      aria-label={title}
      style={{ flex: `0 0 ${size}px` }}
    >
      <line x1="36" y1="36" x2="14" y2="14" stroke="#22D3AE" strokeWidth="2.5" />
      <line x1="36" y1="36" x2="58" y2="14" stroke="#22D3AE" strokeWidth="2.5" />
      <line x1="36" y1="36" x2="14" y2="58" stroke="#22D3AE" strokeWidth="2.5" />
      <line x1="36" y1="36" x2="58" y2="58" stroke="#22D3AE" strokeWidth="2.5" />
      <circle cx="14" cy="14" r="6" fill="#0B0F14" stroke="#22D3AE" strokeWidth="2.5" />
      <circle cx="58" cy="14" r="6" fill="#0B0F14" stroke="#22D3AE" strokeWidth="2.5" />
      <circle cx="14" cy="58" r="6" fill="#0B0F14" stroke="#22D3AE" strokeWidth="2.5" />
      <circle cx="58" cy="58" r="6" fill="#0B0F14" stroke="#22D3AE" strokeWidth="2.5" />
      <circle cx="36" cy="36" r="11" fill="#22D3AE" />
    </svg>
  );
}
