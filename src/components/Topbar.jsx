import { IconBell } from './Icons';

export default function Topbar({ title, crumb }) {
  return (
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
        <span className="badge badge--muted">بيانات تجريبية · المرحلة 1</span>
        <button className="btn btn--ghost btn--sm" type="button" aria-label="التنبيهات">
          <IconBell width={16} height={16} />
        </button>
      </div>
    </header>
  );
}
