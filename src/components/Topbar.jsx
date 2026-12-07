import { IconBell } from './Icons';
import { useDataSource } from '../lib/mode.js';
import { useT } from '../i18n/index.js';
import LanguageSwitch from './LanguageSwitch';
import ThemeSwitch from './ThemeSwitch';
import Brand from './Brand';

/**
 * الشريط العلوي: بيقول للمستخدم بياناته جاية منين — API حقيقي ولا وضع ديمو.
 * نفس الشكل، الشارة بس بتتغيّر.
 */
export default function Topbar({ title, crumb }) {
  const source = useDataSource();
  const demo = source === 'demo';
  const t = useT();

  return (
    <header className="topbar">
      <div>
        <div className="topbar__crumbs">
          <Brand variant="lockup" className="topbar__brand" />
          <span>/</span>
          <span style={{ color: 'var(--muted)' }}>{crumb ? t(crumb) : t(title)}</span>
        </div>
        <div className="topbar__title">{t(title)}</div>
      </div>

      <div className="topbar__actions">
        <span className={`badge ${demo ? 'badge--warn' : 'badge--muted'}`}>
          {demo ? t('وضع الديمو · بيانات تجريبية') : t('بيانات حقيقية · API')}
        </span>
        <ThemeSwitch />
        <LanguageSwitch />
        <button className="btn btn--ghost btn--sm" type="button" aria-label={t('التنبيهات')}>
          <IconBell width={16} height={16} />
        </button>
      </div>
    </header>
  );
}
