import { useT } from '../i18n/index.js';
import { useTheme, toggleTheme } from '../theme/index.js';

function SunIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/**
 * زرار تبديل الوضع (فاتح / داكن) بنفس شكل زرار اللغة.
 * بيعرض الوضع اللي هيتفعّل عند الضغط، والاختيار بيتحفظ في localStorage.
 * iconOnly للأماكن الضيقة (هيدر القائمة الجانبية).
 */
export default function ThemeSwitch({ className = '', iconOnly = false }) {
  const theme = useTheme();
  const t = useT();
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? t('فاتح') : t('داكن');
  const aria = next === 'light' ? t('التبديل إلى الوضع الفاتح') : t('التبديل إلى الوضع الداكن');

  return (
    <button
      type="button"
      className={`btn btn--ghost btn--sm theme-switch ${iconOnly ? 'theme-switch--icon' : ''} ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={aria}
      title={aria}
    >
      {next === 'light' ? <SunIcon /> : <MoonIcon />}
      {!iconOnly && <span>{label}</span>}
    </button>
  );
}
