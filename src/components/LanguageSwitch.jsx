import { useLanguage, setLanguage } from '../i18n/index.js';

/**
 * زرار تبديل اللغة: بيعرض اللغة اللي هتتفعّل عند الضغط (EN أو عربي).
 * بيحفظ الاختيار في sessionStorage من خلال setLanguage (يعني للزيارة الحالية بس،
 * والعربي هو الافتراضي مع كل فتح جديد للمنصة).
 */
export default function LanguageSwitch({ className = '' }) {
  const lang = useLanguage();
  const next = lang === 'ar' ? 'en' : 'ar';
  const label = next === 'en' ? 'English' : 'العربية';
  const aria = next === 'en' ? 'Switch to English' : 'التبديل إلى العربية';

  return (
    <button
      type="button"
      className={`btn btn--ghost btn--sm lang-switch ${className}`.trim()}
      onClick={() => setLanguage(next)}
      aria-label={aria}
      title={aria}
      lang={next}
    >
      <span className="lang-switch__code" aria-hidden="true">{next.toUpperCase()}</span>
      <span lang={next}>{label}</span>
    </button>
  );
}
