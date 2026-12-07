import { useRef, useState } from 'react';
import { IconBell, IconMenu } from './Icons';
import MobileNav from './MobileNav';
import { useDataSource } from '../lib/mode.js';

/**
 * الشريط العلوي: بيقول للمستخدم بياناته جاية منين — API حقيقي ولا وضع ديمو.
 * نفس الشكل، الشارة بس بتتغيّر. على الموبايل فيه زر قائمة بيفتح نفس روابط
 * السايدبار (السايدبار نفسه مخفي تحت 900px).
 */
export default function Topbar({ title, crumb }) {
  const source = useDataSource();
  const demo = source === 'demo';
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef(null);

  return (
    <>
      <header className="topbar">
        <div>
          <div className="topbar__crumbs">
            <span>ICPC Hub</span>
            <span>/</span>
            <span style={{ color: 'var(--muted)' }}>{crumb || title}</span>
          </div>
          <div className="topbar__title">{title}</div>
        </div>

        <div className="topbar__actions">
          <button
            ref={menuRef}
            className="topbar__menu btn btn--ghost btn--sm"
            type="button"
            aria-label="فتح قائمة التنقل"
            aria-expanded={navOpen}
            aria-controls="mobile-nav"
            aria-haspopup="dialog"
            onClick={() => setNavOpen(true)}
          >
            <IconMenu width={18} height={18} />
          </button>
          <span
            className={`badge ${demo ? 'badge--warn' : 'badge--muted'} topbar__source`}
            title={demo ? 'وضع الديمو · بيانات تجريبية' : 'بيانات حقيقية · API'}
          >
            <span className="topbar__source-full">
              {demo ? 'وضع الديمو · بيانات تجريبية' : 'بيانات حقيقية · API'}
            </span>
            <span className="topbar__source-short">{demo ? 'ديمو' : 'API'}</span>
          </span>
          <button className="btn btn--ghost btn--sm" type="button" aria-label="التنبيهات">
            <IconBell width={16} height={16} />
          </button>
        </div>
      </header>

      <MobileNav open={navOpen} onClose={() => setNavOpen(false)} triggerRef={menuRef} />
    </>
  );
}
