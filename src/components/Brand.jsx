/**
 * اللوجو الرسمي — بيختار النسخة الصح حسب الوضع.
 *
 * الوضع الداكن (الافتراضي): النسخة البيضا + تركواز.
 * الوضع الفاتح (`data-theme="light"`): النسخة الكحلي + تركواز.
 * الاختيار في CSS مش في JS، فمفيش وميض ولا إعادة رسم.
 *
 * variant:
 *   'lockup'  — أيقونة + الاسم جنب بعض (الهيدر واللاندنج)
 *   'stacked' — الأيقونة فوق الاسم (شاشة الدخول)
 *   'mark'    — الأيقونة لوحدها
 *   'logo'    — اللوجو الكامل بسطر PROGRAMMING • COMPETITION • HUB
 */
const FILES = {
  lockup: ['icpc-hub-lockup-light.png', 'icpc-hub-lockup.png'],
  stacked: ['icpc-hub-stacked-light.png', 'icpc-hub-stacked.png'],
  mark: ['icpc-hub-mark-light.png', 'icpc-hub-mark.png'],
  logo: ['icpc-hub-logo-light.png', 'icpc-hub-logo.png'],
};

export default function Brand({ variant = 'lockup', className = '', alt = 'ICPC Hub' }) {
  const [onDark, onLight] = FILES[variant] ?? FILES.lockup;
  return (
    <span className={`brand ${className}`.trim()}>
      <img className="brand__img" src={`/brand/${onDark}`} alt={alt} decoding="async" />
      <img
        className="brand__img brand__img--light"
        src={`/brand/${onLight}`}
        alt=""
        aria-hidden="true"
        decoding="async"
      />
    </span>
  );
}
