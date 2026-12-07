import { NavLink, useLocation } from 'react-router-dom';
import Logo from './Logo';
import {
  IconGrid,
  IconTrophy,
  IconUsers,
  IconUser,
  IconLogout,
  IconSpark,
} from './Icons';
import { currentUser } from '../data/mock';

const links = [
  { to: '/problems', label: 'بنك المسائل', icon: IconGrid, badge: '20' },
  { to: '/contest', label: 'المحاكاة الحية', icon: IconTrophy, live: true },
  { to: '/coach', label: 'لوحة المدرب', icon: IconUsers },
  { to: '/profile', label: 'ملفي الشخصي', icon: IconUser },
];

export default function Sidebar() {
  const { pathname } = useLocation();

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <Logo size={34} />
        <div>
          <div className="sidebar__brand-name">ICPC Hub</div>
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
          <span className="avatar">{currentUser.initials}</span>
          <div style={{ minWidth: 0 }}>
            <div className="user-chip__name">{currentUser.name}</div>
            <div className="user-chip__role">طالب · {currentUser.team}</div>
          </div>
        </div>
        <NavLink
          to="/login"
          className="nav-item"
          style={{ marginTop: 6, fontSize: 12.5, color: 'var(--muted-2)' }}
        >
          <span className="nav-item__icon">
            <IconLogout />
          </span>
          <span>تسجيل الخروج</span>
        </NavLink>
      </div>
    </aside>
  );
}
