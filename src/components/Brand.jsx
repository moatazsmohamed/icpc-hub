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
  // ملحوظة موثقة: صور الـ lockup/stacked/logo الأصلية مكتوب فيها «hup» مش «hub»
  // (حرف الـ b مرسوم p بنازل تحت السطر) في كل النسخ — اتفحصت على الطبيعة.
  // عشان كده الـ lockup والـ stacked بيتركبوا من أيقونة mark السليمة + اسم
  // مكتوب حيّ بـ Poppins (نفس خط الورد-مارك الأصلي). الـ logo الكامل لسه
  // صورة لحد ما الأصول تتولّد من جديد (مش مستخدم في الواجهة حاليًا).
  const isLockup = variant === 'lockup';
  const isStacked = variant === 'stacked';
  const useMark = isLockup || isStacked;
  const [markDark, markLight] = FILES.mark;
  return (
    <span className={`brand${isStacked ? ' brand--stacked' : ''} ${className}`.trim()}>
      <img className="brand__img" src={`/brand/${useMark ? markDark : onDark}`} alt={alt} decoding="async" />
      <img
        className="brand__img brand__img--light"
        src={`/brand/${useMark ? markLight : onLight}`}
        alt=""
        aria-hidden="true"
        decoding="async"
      />
      {useMark && (
        <span className="brand__wordmark" aria-hidden="true" dir="ltr">
          icpc<span className="brand__wordmark-b">hub</span>
        </span>
      )}
    </span>
  );
}
