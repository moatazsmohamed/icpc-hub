import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { useT } from '../i18n/index.js';
import { myTeam, teamLive } from '../lib/endpoints.js';
import '../styles/adminintegrity.css';

/**
 * لوحة قائد الفريق أثناء المسابقة: مين واقف على إيه، المسألة المصيدة،
 * واقتراح إعادة توزيع. أعضاء الفريق بس (السيرفر بيرفض غيرهم).
 */
export default function TeamLive() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const [team, setTeam] = useState(null);
  const [board, setBoard] = useState(null);
  const [loading, setLoading] = useState(true);
  const contestId = params.get('contest') ?? '';

  useEffect(() => {
    myTeam()
      .then((res) => setTeam(res?.team ?? res ?? null))
      .catch(() => setTeam(null))
      .finally(() => setLoading(false));
  }, []);

  const load = useCallback(
    (id) => {
      if (!id || !team?.id) return;
      setLoading(true);
      teamLive(team.id, id)
        .then((res) => setBoard(res))
        .catch(() => setBoard(null))
        .finally(() => setLoading(false));
    },
    [team],
  );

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
            <h1>{t('لوحة القائد')}</h1>
            <p className="muted">
              {t('مين واقف على إيه دلوقتي، فين المسألة المصيدة، وإزاي توزّع الشغل من جديد.')}
            </p>
          </div>
          <Link className="btn btn-ghost" to="/team">
            {t('رجوع لتدريب الفريق')}
          </Link>
        </header>

        <div className="ai-controls">
          <label className="ai-field">
            <span>{t('رقم المسابقة')}</span>
            <input
              type="text"
              defaultValue={contestId}
              placeholder={t('الصق رقم المسابقة')}
              onBlur={(e) => setParam('contest', e.target.value.trim())}
            />
          </label>
        </div>

        {loading && <p className="muted">{t('جاري التحميل…')}</p>}
        {!loading && !team && <p className="muted">{t('محتاج تكون في فريق عشان اللوحة تفتح.')}</p>}

        {board && (
          <>
            <ul className="ai-list">
              {(board.members ?? []).map((m) => (
                <li key={m.member_id} className="ai-case">
                  <div className="ai-case-head">
                    <span className={m.active ? 'ai-pill ai-pill--on' : 'ai-pill'} style={m.active ? { borderColor: '#3ddc97', color: '#3ddc97' } : { borderColor: '#5b6472', color: '#9aa4b2' }}>
                      {m.active ? t('شغال') : t('واقف')}
                    </span>
                    <span className="ai-case-kind">{m.name}</span>
                  </div>
                  <div className="ai-case-meta">
                    <span>{m.on ? `${t('على مسألة')} ${String(m.on).slice(0, 8)}` : t('مش على مسألة')}</span>
                    {m.idle_minutes != null && <span>{m.idle_minutes} {t('دقيقة ساكت')}</span>}
                    <span>{m.accepted} {t('مقبول')} / {m.attempts} {t('محاولة')}</span>
                  </div>
                </li>
              ))}
            </ul>

            {board.trap && (
              <p className="ai-summary-line">
                {t('المسألة المصيدة')}: {String(board.trap.problem_id).slice(0, 8)} — {board.trap.attempts} {t('محاولة')} ·{' '}
                {Math.round((board.trap.solve_rate ?? 0) * 100)}% {t('نسبة الحل')}
              </p>
            )}

            <ul className="ai-list">
              {(board.advice ?? []).map((line) => (
                <li key={line} className="ai-case">
                  <p className="ai-case-detail">{line}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </AppShell>
  );
}
