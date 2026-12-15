import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconBolt, IconClock, IconPlus, IconTrophy, IconUsers } from '../components/Icons';
import { createDuel, duelLeaderboard, joinDuel, listDuels, listProblems } from '../lib/endpoints.js';
import { getSession } from '../lib/session.js';
import { useResource } from '../lib/hooks.js';
import { DUEL_DURATIONS } from '../lib/duel.js';
import { useT } from '../i18n/index.js';
import '../styles/duel.css';

/**
 * التحدي المباشر — الصفحة الرئيسية للميزة.
 *
 * تلات حاجات: تفتح تحدي (بمسألة ومدة، وخصم اختياري بالـ handle)، تدخل تحدي
 * مفتوح، وتشوف تحدياتك والمتصدرين. صفحة التحدي نفسها (/duel/:id) هي اللي
 * بتعرض اللوحة اللحظية.
 *
 * التحديث هنا هادي: القوايم بتتحدث كل 15 ثانية، واللوحة اللحظية جوه الغرفة
 * كل ثانيتين وبتقف لوحدها أول ما التحدي يخلص.
 */

const STATUS_LABEL = {
  waiting: 'مستني خصم',
  active: 'شغال دلوقتي',
  finished: 'خلص',
  cancelled: 'اتلغى',
  expired: 'انتهت مدة الدعوة',
};

const STATUS_TONE = {
  waiting: 'badge--warn',
  active: 'badge--live',
  finished: 'badge--muted',
  cancelled: 'badge--muted',
  expired: 'badge--muted',
};

function StatusBadge({ status }) {
  const t = useT();
  return <span className={`badge ${STATUS_TONE[status] ?? 'badge--muted'}`}>{t(STATUS_LABEL[status] ?? 'غير معروف')}</span>;
}

/** اسم المسألة كما هي (عربي في الأساس، وإنجليزي لو المستخدم محوّل). */
function problemTitle(problem) {
  if (!problem) return '';
  return problem.title || problem.slug || '';
}

export default function Duel() {
  const t = useT();
  const navigate = useNavigate();
  const me = getSession()?.user ?? null;

  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(null);
  const [duration, setDuration] = useState(900);
  const [opponent, setOpponent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // بحث المسائل: مهلة قصيرة عشان ما نبعتش طلب مع كل حرف
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) {
      setResults([]);
      return undefined;
    }
    let alive = true;
    const timer = setTimeout(() => {
      listProblems({ q: term, limit: 8 })
        .then((data) => {
          if (alive) setResults(data?.items ?? []);
        })
        .catch(() => {
          if (alive) setResults([]);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [search]);

  const open = useResource(() => listDuels({ scope: 'open', limit: 12 }), { pollMs: 15000 });
  const mine = useResource(() => (me ? listDuels({ scope: 'mine', limit: 12 }) : Promise.resolve({ items: [] })), {
    deps: [me?.id],
    pollMs: 15000,
  });
  const board = useResource(() => duelLeaderboard(), { pollMs: 60000 });

  const openItems = useMemo(() => open.data?.items ?? [], [open.data]);
  const myItems = useMemo(() => mine.data?.items ?? [], [mine.data]);
  const boardRows = useMemo(() => board.data?.rows ?? [], [board.data]);

  async function onCreate(event) {
    event.preventDefault();
    setError(null);
    if (!picked) {
      setError(t('اختار مسألة الأول'));
      return;
    }
    setBusy(true);
    try {
      const data = await createDuel({
        problemId: picked.id,
        durationSeconds: duration,
        opponentHandle: opponent.trim() || undefined,
      });
      navigate(`/duel/${data.duel.id}`);
    } catch (err) {
      setError(err?.message || t('مش قادر أفتح التحدي دلوقتي. جرّب تاني.'));
    } finally {
      setBusy(false);
    }
  }

  async function onJoin(id) {
    setError(null);
    try {
      await joinDuel(id);
      navigate(`/duel/${id}`);
    } catch (err) {
      setError(err?.message || t('مش قادر أدخل التحدي دلوقتي.'));
      open.reload();
    }
  }

  return (
    <AppShell title={t('التحدي المباشر')} crumb="التحدي المباشر">
      <div className="duel-head">
        <div>
          <h1 className="duel-title">
            <IconBolt width={22} height={22} /> {t('التحدي المباشر')}
          </h1>
          <p className="duel-sub">
            {t('اتنين على نفس المسألة في نفس الوقت — أول حل صحيح بيكسب. اللوحة بتتحدث لحظيًا.')}
          </p>
        </div>
        <div className="duel-head__stats">
          <div className="duel-stat">
            <span className="duel-stat__label">{t('تحديات مفتوحة')}</span>
            <strong className="duel-stat__value">{openItems.length}</strong>
          </div>
          <div className="duel-stat">
            <span className="duel-stat__label">{t('تحدياتي')}</span>
            <strong className="duel-stat__value">{myItems.filter((row) => row.status === 'active' || row.status === 'waiting').length}</strong>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert--danger" role="alert">
          <span className="alert__text">{error}</span>
        </div>
      )}

      <div className="duel-grid">
        {/* ---------------- فتح تحدي ---------------- */}
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">
              <IconPlus width={18} height={18} /> {t('افتح تحدي')}
            </h2>
            <p className="card__hint">
              {t('اختار مسألة منشورة، حدد المدة، وسيب الخصم فاضي لو عايز أي حد يدخل.')}
            </p>
          </div>

          {!me ? (
            <div className="card__body">
              <p className="muted" style={{ margin: '0 0 12px' }}>
                {t('محتاج تسجيل دخول عشان تفتح تحدي أو تدخل واحد.')}
              </p>
              <Link className="btn btn--primary btn--sm" to="/login">
                {t('تسجيل الدخول')}
              </Link>
            </div>
          ) : (
            <form className="card__body duel-form" onSubmit={onCreate}>
              <label className="field">
                <span className="field__label">{t('المسألة')}</span>
                {picked ? (
                  <div className="duel-picked">
                    <div>
                      <strong>{problemTitle(picked)}</strong>
                      <span className="muted"> · {picked.difficulty}</span>
                    </div>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPicked(null)}>
                      {t('غيّر')}
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      className="input"
                      type="search"
                      value={search}
                      placeholder={t('دوّر على مسألة بالاسم…')}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                    {results.length > 0 && (
                      <ul className="duel-results" role="listbox" aria-label={t('نتايج البحث')}>
                        {results.map((problem) => (
                          <li key={problem.id}>
                            <button
                              type="button"
                              className="duel-results__item"
                              onClick={() => {
                                setPicked(problem);
                                setResults([]);
                                setSearch('');
                              }}
                            >
                              <span>{problemTitle(problem)}</span>
                              <span className="muted">
                                {problem.code ? `${problem.code} · ` : ''}
                                {problem.difficulty}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </label>

              <div className="field">
                <span className="field__label">{t('المدة')}</span>
                <div className="chips">
                  {DUEL_DURATIONS.map((seconds) => (
                    <button
                      key={seconds}
                      type="button"
                      className={`chip${duration === seconds ? ' chip--active' : ''}`}
                      aria-pressed={duration === seconds}
                      onClick={() => setDuration(seconds)}
                    >
                      {seconds >= 3600 ? t('ساعة') : t('{n} دقيقة', { n: Math.round(seconds / 60) })}
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="field__label">{t('الخصم (اختياري)')}</span>
                <input
                  className="input"
                  type="text"
                  value={opponent}
                  placeholder={t('handle الخصم — سيبها فاضية لتحدي مفتوح')}
                  onChange={(event) => setOpponent(event.target.value)}
                  autoComplete="off"
                />
              </label>

              <button className="btn btn--primary" type="submit" disabled={busy}>
                {busy ? t('جاري الفتح…') : t('افتح التحدي')}
              </button>
            </form>
          )}
        </section>

        {/* ---------------- تحدياتي ---------------- */}
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">
              <IconClock width={18} height={18} /> {t('تحدياتي')}
            </h2>
          </div>
          <div className="card__body">
            {!me ? (
              <p className="muted" style={{ margin: 0 }}>
                {t('سجّل دخول عشان تشوف تحدياتك.')}
              </p>
            ) : myItems.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                {t('مفيش تحديات لسه. افتح واحد من الشمال.')}
              </p>
            ) : (
              <ul className="duel-list">
                {myItems.map((row) => (
                  <li key={row.id} className="duel-list__row">
                    <Link to={`/duel/${row.id}`} className="duel-list__main">
                      <strong>{problemTitle(row.problem)}</strong>
                      <span className="muted">
                        {row.host?.handle === me.handle ? t('انت صاحب التحدي') : t('انت الخصم')}
                        {row.guest ? ` · ${row.guest.handle}` : ` · ${t('مستني خصم')}`}
                      </span>
                    </Link>
                    <StatusBadge status={row.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* ---------------- تحديات مفتوحة ---------------- */}
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">
              <IconUsers width={18} height={18} /> {t('تحديات مفتوحة')}
            </h2>
            <p className="card__hint">{t('أي حد يقدر يدخل. أول واحد يضغط «دخول» بيبدأ التايمر للاتنين.')}</p>
          </div>
          <div className="card__body">
            {openItems.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                {t('مفيش تحدي مفتوح دلوقتي — افتح انت واحد.')}
              </p>
            ) : (
              <ul className="duel-list">
                {openItems.map((row) => (
                  <li key={row.id} className="duel-list__row">
                    <div className="duel-list__main">
                      <strong>{problemTitle(row.problem)}</strong>
                      <span className="muted">
                        {row.host?.handle ?? '—'} · {t('{n} دقيقة', { n: Math.round((row.duration_seconds ?? 0) / 60) })}
                      </span>
                    </div>
                    {me && row.host?.handle !== me.handle ? (
                      <button className="btn btn--primary btn--sm" type="button" onClick={() => onJoin(row.id)}>
                        {t('دخول')}
                      </button>
                    ) : (
                      <Link className="btn btn--ghost btn--sm" to={`/duel/${row.id}`}>
                        {t('شوف')}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* ---------------- المتصدرين ---------------- */}
        <section className="card">
          <div className="card__head">
            <h2 className="card__title">
              <IconTrophy width={18} height={18} /> {t('متصدرو التحدي')}
            </h2>
            <p className="card__hint">{t('فوز = 3 نقاط، تعادل = نقطة. محسوب من التحديات اللي خلصت.')}</p>
          </div>
          <div className="card__body">
            {boardRows.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                {t('لسه مفيش تحديات خلصت — كن أول واحد على اللوحة.')}
              </p>
            ) : (
              <table className="duel-board">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">{t('اللاعب')}</th>
                    <th scope="col">{t('فوز')}</th>
                    <th scope="col">{t('تعادل')}</th>
                    <th scope="col">{t('خسارة')}</th>
                    <th scope="col">{t('نقاط')}</th>
                  </tr>
                </thead>
                <tbody>
                  {boardRows.map((row, index) => (
                    <tr key={row.handle ?? index}>
                      <td className="duel-board__rank">{index + 1}</td>
                      <td>
                        <Link to={`/u/${row.handle}`}>{row.name || row.handle}</Link>
                        <span className="muted"> @{row.handle}</span>
                      </td>
                      <td>{row.wins}</td>
                      <td>{row.draws}</td>
                      <td>{row.losses}</td>
                      <td>
                        <strong>{row.points}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      <p className="duel-foot muted">
        {t('التايمر بيتحسب على السيرفر، وأول تسليم صحيح جوه وقت التحدي هو اللي بيكسب — مفيش أي حاجة بتتحسب من المتصفح.')}
      </p>
    </AppShell>
  );
}
