import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import Brand from './Brand';
import { IconUser, IconLogout, IconSpark } from './Icons';
import { isNavActive, navLinksFor } from '../lib/nav.js';
import { NAV_ICONS } from './navIcons.js';
import { currentUser as sessionUser, initialsOf, clearSession, setDemoMode } from '../lib/session.js';
import { roleLabel } from '../lib/roles.js';
import { logout } from '../lib/endpoints.js';
import { currentUser as mockUser } from '../data/mock';
import { useT } from '../i18n/index.js';
import ThemeSwitch from './ThemeSwitch';


export default function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const t = useT();

  // الاسم من الجلسة الحقيقية؛ ولو مفيش جلسة (وضع ديمو) من البيانات التجريبية
  const session = sessionUser();
  const user = session
    ? {
        name: session.name || session.handle || t('مستخدم'),
        initials: initialsOf(session.name || session.handle),
        role: t(roleLabel(session.role)),
        team: '',
      }
    : { name: mockUser.name, initials: mockUser.initials, role: t('طالب'), team: mockUser.team };

  // نفس روابط قائمة الموبايل — مصدرها lib/nav.js، وروابط الأدمن بتزيد للأدمن بس
  const links = navLinksFor(session?.role).map((link) => ({ ...link, icon: NAV_ICONS[link.icon] }));

  const signOut = async () => {
    await logout();
    clearSession();
    setDemoMode(false);
    navigate('/login');
  };

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div>
          <Link to="/" className="sidebar__home" aria-label={t('الصفحة الرئيسية')}>
            <Brand variant="lockup" />
          </Link>
          <span className="sidebar__brand-sub">{t('منصة تدريب ومسابقات')}</span>
        </div>
        <ThemeSwitch iconOnly className="sidebar__theme" />
      </div>

      <div className="sidebar__section">{t('المنصة')}</div>

      {links.map(({ to, label, icon: Icon, badge, live }) => (
        <NavLink
          key={to}
          to={to}
          className={`nav-item ${isNavActive(to, pathname) ? 'nav-item--active' : ''}`}
        >
          <span className="nav-item__icon">
            <Icon />
          </span>
          <span>{t(label)}</span>
          {badge && <span className="nav-item__badge num">{badge}</span>}
          {live && (
            <span className="nav-item__badge" style={{ color: 'var(--accent)' }}>
              <span className="dot dot--live" />
            </span>
          )}
        </NavLink>
      ))}

      <div className="sidebar__section">{t('قريبًا')}</div>
      <div className="nav-item" style={{ opacity: 0.55, cursor: 'default' }}>
        <span className="nav-item__icon">
          <IconSpark />
        </span>
        <span>{t('المجتمع والمراجعات')}</span>
        <span className="nav-item__badge">{t('roadmap')}</span>
      </div>

      <div className="sidebar__foot">
        <div className="user-chip">
          <span className="avatar">{user.initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="user-chip__name">{user.name}</div>
            <div className="user-chip__role">
              {user.role}
              {user.team ? ` · ${user.team}` : ''}
            </div>
          </div>
        </div>
        {session ? (
          <button
            type="button"
            className="nav-item"
            onClick={signOut}
            style={{
              marginTop: 6,
              fontSize: 12.5,
              color: 'var(--muted-2)',
              background: 'none',
              border: 0,
              width: '100%',
              cursor: 'pointer',
              textAlign: 'start',
            }}
          >
            <span className="nav-item__icon">
              <IconLogout />
            </span>
            <span>{t('تسجيل الخروج')}</span>
          </button>
        ) : (
          <NavLink
            to="/login"
            className="nav-item"
            style={{ marginTop: 6, fontSize: 12.5, color: 'var(--muted-2)' }}
          >
            <span className="nav-item__icon">
              <IconUser />
            </span>
            <span>{t('تسجيل الدخول')}</span>
          </NavLink>
        )}
      </div>
    </aside>
  );
}
