import { IconBell } from './Icons';
import { useDataSource } from '../lib/mode.js';

/**
 * الشريط العلوي: بيقول للمستخدم بياناته جاية منين — API حقيقي ولا وضع ديمو.
 * نفس الشكل، الشارة بس بتتغيّر.
 */
export default function Topbar({ title, crumb }) {
  const source = useDataSource();
  const demo = source === 'demo';

  return (
    <header className="topbar">
      <div>
        <div className="topbar__crumbs">
          <img className="topbar__logo" src="/brand/icpc-hub-lockup-light.png" alt="ICPC Hub" />
          <span>/</span>
          <span style={{ color: 'var(--muted)' }}>{crumb || title}</span>
        </div>
        <div className="topbar__title">{title}</div>
      </div>

      <div className="topbar__actions">
        <span className={`badge ${demo ? 'badge--warn' : 'badge--muted'}`}>
          {demo ? 'وضع الديمو · بيانات تجريبية' : 'بيانات حقيقية · API'}
        </span>
        <button className="btn btn--ghost btn--sm" type="button" aria-label="التنبيهات">
          <IconBell width={16} height={16} />
        </button>
      </div>
    </header>
  );
}
