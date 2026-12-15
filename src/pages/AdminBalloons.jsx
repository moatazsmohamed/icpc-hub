import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useT } from '../i18n/index.js';
import { adminContestBalloons, adminListContests } from '../lib/endpoints.js';
import '../styles/adminintegrity.css';

/**
 * شاشة البالونات — أول قبول لكل فريق/مسألة، بلون ثابت لكل مسألة.
 * للأدمن/المنظمين: قائمة مستحق واتسلّم، وكل بالون جنبه التسليم اللي جابه.
 */
export default function AdminBalloons() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const [contests, setContests] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const contestId = params.get('contest') ?? '';

  useEffect(() => {
    adminListContests()
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : rows?.items ?? rows?.contests ?? [];
        setContests(list);
      })
      .catch(() => setContests([]));
  }, []);

  const load = useCallback((id) => {
    if (!id) return;
    setLoading(true);
    adminContestBalloons(id)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(contestId);
  }, [contestId, load]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <AppShell>
      <main className="wrap ai-page" dir="rtl">
        <header className="ai-head">
          <div>
            <h1>{t('البالونات')}</h1>
            <p className="muted">
              {t('كل بالون = أول قبول لفريق على مسألة. اللون ثابت لكل مسألة عشان اللي بيوزّع في القاعة يلاقيها بسرعة.')}
            </p>
          </div>
          <Link className="btn btn-ghost" to="/admin">
            {t('رجوع للوحة الإدارة')}
          </Link>
        </header>

        <div className="ai-controls">
          <label className="ai-field">
            <span>{t('المسابقة')}</span>
            <select value={contestId} onChange={(e) => setParam('contest', e.target.value)}>
              <option value="">{t('اختار مسابقة')}</option>
              {contests.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name ?? c.title ?? c.slug ?? c.id}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading && <p className="muted">{t('جاري التحميل…')}</p>}

        {data && (
          <>
            <section className="ai-summary">
              <div className="ai-stat ai-stat--medium">
                <b>{data.pending?.length ?? 0}</b>
                <span>{t('مستحق')}</span>
              </div>
              <div className="ai-stat ai-stat--low">
                <b>{data.delivered?.length ?? 0}</b>
                <span>{t('اتسلّم')}</span>
              </div>
              <div className="ai-stat">
                <b>{data.total ?? 0}</b>
                <span>{t('إجمالي')}</span>
              </div>
            </section>

            {(data.pending?.length ?? 0) === 0 ? (
              <p className="muted">{t('مفيش بالونات مستحقة دلوقتي.')}</p>
            ) : (
              <ul className="ai-list">
                {data.pending.map((b) => (
                  <li key={b.key} className="ai-case">
                    <div className="ai-case-head">
                      <span className="ai-balloon" style={{ background: b.color }} aria-hidden="true" />
                      <span className="ai-case-kind">{b.team_id?.slice(0, 8)}</span>
                      <span className="ai-badge">{b.problem_id?.slice(0, 8)}</span>
                    </div>
                    <div className="ai-case-meta">
                      <span>{new Date(b.accepted_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</span>
                      <Link to={`/submissions/${b.submission_id}`}>{t('افتح التسليم')}</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {!contestId && !loading && <p className="muted">{t('اختار مسابقة عشان تظهر البالونات.')}</p>}
      </main>
    </AppShell>
  );
}
