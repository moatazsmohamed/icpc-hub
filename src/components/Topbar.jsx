import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconBell, IconMenu } from './Icons';
import MobileNav from './MobileNav';
import { useDataSource } from '../lib/mode.js';
import { useT } from '../i18n/index.js';
import LanguageSwitch from './LanguageSwitch';
import ThemeSwitch from './ThemeSwitch';
import Brand from './Brand';

/**
 * الشريط العلوي: بيقول للمستخدم بياناته جاية منين — API حقيقي ولا وضع ديمو.
 * نفس الشكل، الشارة بس بتتغيّر. على الموبايل فيه زر قائمة بيفتح نفس روابط
 * السايدبار (السايدبار نفسه مخفي تحت 900px).
 */
export default function Topbar({ title, crumb }) {
  const source = useDataSource();
  const demo = source === 'demo';
  const t = useT();
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef(null);

  return (
    <>
      <header className="topbar">
        <div>
          <div className="topbar__crumbs">
            <Link to="/" className="topbar__home" aria-label={t('الصفحة الرئيسية')}>
              <Brand variant="lockup" className="topbar__brand" />
            </Link>
            <span className="topbar__sep">/</span>
            <span className="topbar__crumb" style={{ color: 'var(--muted)' }}>
              {crumb ? t(crumb) : t(title)}
            </span>
          </div>
          <div className="topbar__title">{t(title)}</div>
        </div>

        <div className="topbar__actions">
          <button
            ref={menuRef}
            className="topbar__menu btn btn--ghost btn--sm"
            type="button"
            aria-label={t('فتح قائمة التنقل')}
            aria-expanded={navOpen}
            aria-controls="mobile-nav"
            aria-haspopup="dialog"
            onClick={() => setNavOpen(true)}
          >
            <IconMenu width={18} height={18} />
          </button>
          <span
            className={`badge ${demo ? 'badge--warn' : 'badge--muted'} topbar__source`}
            title={demo ? t('وضع الديمو · بيانات تجريبية') : t('بيانات حقيقية · API')}
          >
            <span className="topbar__source-full">
              {demo ? t('وضع الديمو · بيانات تجريبية') : t('بيانات حقيقية · API')}
            </span>
            <span className="topbar__source-short">{demo ? t('ديمو') : 'API'}</span>
          </span>
          <div className="topbar__switches">
            <ThemeSwitch />
            <LanguageSwitch />
          </div>
          <button
            className="btn btn--ghost btn--sm topbar__bell"
            type="button"
            aria-label={t('التنبيهات')}
          >
            <IconBell width={16} height={16} />
          </button>
        </div>
      </header>

      <MobileNav open={navOpen} onClose={() => setNavOpen(false)} triggerRef={menuRef} />
    </>
  );
}
