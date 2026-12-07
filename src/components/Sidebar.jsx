import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import Logo from './Logo';
import {
  IconGrid,
  IconTrophy,
  IconUsers,
  IconUser,
  IconLogout,
  IconSpark,
} from './Icons';
import { currentUser as sessionUser, initialsOf, clearSession, setDemoMode } from '../lib/session.js';
import { logout } from '../lib/endpoints.js';
import { currentUser as mockUser } from '../data/mock';

const links = [
  { to: '/problems', label: 'بنك المسائل', icon: IconGrid, badge: '20' },
  { to: '/contest', label: 'المحاكاة الحية', icon: IconTrophy, live: true },
  { to: '/coach', label: 'لوحة المدرب', icon: IconUsers },
  { to: '/profile', label: 'ملفي الشخصي', icon: IconUser },
];

export default function Sidebar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // الاسم من الجلسة الحقيقية؛ ولو مفيش جلسة (وضع ديمو) من البيانات التجريبية
  const session = sessionUser();
  const user = session
    ? {
        name: session.name || session.handle || 'مستخدم',
        initials: initialsOf(session.name || session.handle),
        role: session.role === 'coach' ? 'مدرب' : 'طالب',
        team: '',
      }
    : { name: mockUser.name, initials: mockUser.initials, role: 'طالب', team: mockUser.team };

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
          <img
            className="brand-lockup"
            src="/brand/icpc-hub-lockup-light.png"
            alt="ICPC Hub"
            decoding="async"
          />
          <span className="sidebar__brand-sub">منصة تدريب ومسابقات</span>
        </div>
      </div>

      <div className="sidebar__section">المنصة</div>

      {links.map(({ to, label, icon: Icon, badge, live }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `nav-item ${
              isActive || (to === '/problems' && pathname.startsWith('/problem/'))
                ? 'nav-item--active'
                : ''
            }`
          }
        >
          <span className="nav-item__icon">
            <Icon />
          </span>
          <span>{label}</span>
          {badge && <span className="nav-item__badge num">{badge}</span>}
          {live && (
            <span className="nav-item__badge" style={{ color: 'var(--accent)' }}>
              <span className="dot dot--live" />
            </span>
          )}
        </NavLink>
      ))}

      <div className="sidebar__section">قريبًا</div>
      <div className="nav-item" style={{ opacity: 0.55, cursor: 'default' }}>
        <span className="nav-item__icon">
          <IconSpark />
        </span>
        <span>المجتمع والمراجعات</span>
        <span className="nav-item__badge">roadmap</span>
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
            <span>تسجيل الخروج</span>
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
            <span>تسجيل الدخول</span>
          </NavLink>
        )}
      </div>
    </aside>
  );
}
