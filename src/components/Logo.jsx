/**
 * علامة ICPC Hub — الصورة الرسمية من `public/brand`.
 *
 * `variant="light"` (الافتراضي) = الأيقونة البيضا للثيم الغامق،
 * و`variant="dark"` = الأيقونة الكحلي للخلفيات الفاتحة.
 * الاسم الكامل (wordmark) بييجي من صورة اللوجو نفسها، مش نص مكتوب بخط تاني.
 */
export default function Logo({ size = 34, variant = 'light', title = 'ICPC Hub' }) {
  const src = variant === 'dark' ? '/brand/icpc-hub-mark.png' : '/brand/icpc-hub-mark-light.png';
  return (
    <img
      className="brand-mark"
      src={src}
      alt={title}
      style={{ height: size, width: 'auto' }}
      decoding="async"
    />
  );
}
