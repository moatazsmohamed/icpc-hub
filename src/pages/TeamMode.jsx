import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import {
  IconAlert,
  IconBolt,
  IconClock,
  IconLock,
  IconPlay,
  IconPlus,
  IconSearch,
  IconTarget,
  IconTrophy,
  IconUsers,
} from '../components/Icons';
import { getLanguage, useT } from '../i18n/index.js';
import {
  cancelTeamContest,
  createTeamContest,
  getTeamContest,
  listProblems,
  myTeamContests,
} from '../lib/endpoints.js';
import { verdictKey } from '../lib/adapters.js';
import { difficultyAr, verdictStyle } from '../lib/uiMaps.js';
import {
  DURATION_OPTIONS,
  STATUS_LABEL,
  boardCellText,
  clockText,
  countdownParts,
  dayText,
  penaltyText,
  problemCode,
  suggestedStart,
  teamContestForm,
  toggleProblem,
} from '../lib/teamMode.js';
import '../styles/teammode.css';

const STATUS_CLASS = {
  upcoming: 'badge badge--muted',
  live: 'badge badge--live',
  ended: 'badge badge--warn',
};

const emptyForm = () => ({ name: '', start: suggestedStart(), duration: 90 });

/** نص العدّاد بلغة الواجهة: أيام / ساعات ودقايق / دقايق. */
function countdownLabel(t, contest) {
  const parts = countdownParts(contest);
  if (!parts) return '';
  if (parts.unit === 'days') return t('{n} يوم', { n: parts.days });
  if (parts.unit === 'hours') return t('{h} س {m} د', { h: parts.hours, m: parts.minutes });
  return t('{m} دقيقة', { m: parts.minutes });
}

/**
 * وضع الفريق: مسابقة داخلية بين أعضاء فريق واحد.
 *
 * المدرب بيختار المسائل والوقت، واللاعبين بيحلوا من صفحة المسألة العادية
 * (?contest=<slug>)، والترتيب هنا — بين أعضاء الفريق بس. قبل البداية
 * المسائل مقفولة على اللاعبين زي أي مسابقة، والمدرب بيشوفها عشان يدير الجولة.
 */
export default function TeamMode() {
  const t = useT();
  const [list, setList] = useState({ loading: true, error: null, team: null, items: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState({ loading: false, error: null, data: null });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ loading: false, items: [], error: null });
  const [formError, setFormError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  const loadList = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setList((prev) => ({ ...prev, loading: true }));
    try {
      const data = await myTeamContests();
      setList({ loading: false, error: null, team: data.team ?? null, items: data.items ?? [] });
    } catch (error) {
      setList((prev) => ({ ...prev, loading: false, error }));
    }
  }, []);

  const loadDetail = useCallback(async (id, { silent = false } = {}) => {
    if (!silent) setDetail({ loading: true, error: null, data: null });
    try {
      const data = await getTeamContest(id);
      setDetail({ loading: false, error: null, data });
    } catch (error) {
      setDetail((prev) => ({ ...prev, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // المسابقة الشغالة: الترتيب بيتحدث لوحده كل ٣٠ ثانية. مش polling سريع،
  // ومفيش أي طلب وهو على غير المسابقة.
  const liveStatus = detail.data?.contest?.status;
  useEffect(() => {
    if (!selectedId || liveStatus !== 'live') return undefined;
    const timer = setInterval(() => loadDetail(selectedId, { silent: true }), 30000);
    return () => clearInterval(timer);
  }, [selectedId, liveStatus, loadDetail]);

  // بحث المسائل في البنك — من السيرفر مش تحميل الـ1000 مسألة كلها.
  useEffect(() => {
    if (!showForm) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      setResults((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const params = { limit: 24 };
        const term = query.trim();
        if (term) params.q = term;
        const data = await listProblems(params);
        if (!alive) return;
        setResults({ loading: false, items: data.items ?? [], error: null });
      } catch (error) {
        if (!alive) return;
        setResults({ loading: false, items: [], error });
      }
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, showForm]);

  const lang = getLanguage();
  const role = list.team?.role ?? null;
  const canCreate = role === 'coach' || role === 'admin';
  const noTeam = list.error?.status === 404;
  const selectedIds = useMemo(() => selected.map((problem) => problem.id), [selected]);

  function toggle(problem) {
    const { ids, error } = toggleProblem(selectedIds, problem.id);
    if (error) {
      setFormError(error);
      return;
    }
    const byId = new Map([...selected, problem].map((item) => [item.id, item]));
    setSelected(ids.map((id) => byId.get(id)).filter(Boolean));
    setFormError(null);
  }

  async function submit(event) {
    event.preventDefault();
    setFormError(null);
    const { body, error } = teamContestForm({
      name: form.name,
      start: form.start,
      duration: form.duration,
      problemIds: selectedIds,
    });
    if (error) {
      setFormError(error);
      return;
    }
    setCreating(true);
    try {
      const data = await createTeamContest(body);
      setShowForm(false);
      setForm(emptyForm());
      setSelected([]);
      setQuery('');
      await loadList({ silent: true });
      setSelectedId(data.contest.id);
      await loadDetail(data.contest.id);
    } catch (err) {
      setFormError(err?.message ?? t('حصل خطأ وإحنا بنعمل المسابقة'));
    } finally {
      setCreating(false);
    }
  }

  async function cancel(id) {
    setCancelError(null);
    try {
      await cancelTeamContest(id);
      setSelectedId(null);
      setDetail({ loading: false, error: null, data: null });
      await loadList({ silent: true });
    } catch (err) {
      setCancelError(err?.message ?? t('مش قادرين نلغي المسابقة'));
    }
  }

  function open(id) {
    setCancelError(null);
    setSelectedId(id);
    loadDetail(id);
  }

  return (
    <AppShell title={t('وضع الفريق')} crumb={t('وضع الفريق')}>
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('وضع الفريق')}</h1>
          <p className="page-sub">
            {t('مسابقة داخلية بين أعضاء فريقك: المدرب بيختار المسائل، والترتيب يفضل جوّه الفريق، ومقارنة المواضيع بتوري مين قوي في إيه.')}
          </p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadList({ silent: true })}>
            {t('تحديث')}
          </button>
        </div>
      </div>

      {list.loading && (
        <div className="tm-skeleton" role="status">
          <span /><span /><span />
          <p className="tm-note">{t('بنجهّز مسابقات الفريق…')}</p>
        </div>
      )}

      {!list.loading && noTeam && (
        <div className="card tm-empty">
          <IconUsers width={20} height={20} />
          <div>
            <strong>{t('إنت مش عضو في فريق لحد دلوقتي')}</strong>
            <p>
              {t('وضع الفريق بيفتح لما تكون في فريق: المدرب بيعمل الفريق وأنت بتنضم بكود الدعوة.')}
            </p>
            <div className="tm-empty__actions">
              <Link to="/team" className="btn btn--secondary btn--sm">
                {t('تدريب الفريق')}
              </Link>
              <Link to="/coach" className="btn btn--ghost btn--sm">
                {t('لوحة المدرب')}
              </Link>
            </div>
          </div>
        </div>
      )}

      {!list.loading && list.error && !noTeam && (
        <div className="tm-error" role="alert">
          <IconAlert width={18} height={18} />
          <div>
            <strong>{t('مش قادرين نحمّل مسابقات الفريق')}</strong>
            <p>{list.error.message}</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadList()}>
              {t('جرّب تاني')}
            </button>
          </div>
        </div>
      )}

      {!list.loading && list.team && (
        <>
          <div className="tm-team">
            <div>
              <span className="tm-team__label">{t('الفريق')}</span>
              <strong className="tm-team__name">{list.team.name}</strong>
            </div>
            <span className="badge badge--muted">
              {role === 'coach' || role === 'admin' ? t('مدرب') : t('عضو')}
            </span>
            {canCreate && !showForm && (
              <button
                type="button"
                className="btn btn--primary btn--sm tm-team__cta"
                onClick={() => {
                  setShowForm(true);
                  setFormError(null);
                }}
              >
                <IconPlus width={15} height={15} />
                {t('مسابقة جديدة')}
              </button>
            )}
          </div>

          {showForm && canCreate && (
            <form className="card tm-form" onSubmit={submit}>
              <div className="card__head">
                <h2 className="card__title">{t('مسابقة جديدة')}</h2>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setShowForm(false);
                    setFormError(null);
                  }}
                >
                  {t('إلغاء')}
                </button>
              </div>
              <div className="card__body">
                <div className="tm-form__grid">
                  <label className="field">
                    <span className="field__label">{t('اسم المسابقة')}</span>
                    <input
                      className="input"
                      value={form.name}
                      onChange={(event) => setForm({ ...form, name: event.target.value })}
                      placeholder={t('جولة الفريق')}
                      maxLength={80}
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">{t('وقت البداية')}</span>
                    <input
                      className="input"
                      type="datetime-local"
                      value={form.start}
                      onChange={(event) => setForm({ ...form, start: event.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">{t('المدة')}</span>
                    <select
                      className="input"
                      value={form.duration}
                      onChange={(event) => setForm({ ...form, duration: Number(event.target.value) })}
                    >
                      {DURATION_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {t('{n} دقيقة', { n: minutes })}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="tm-picker">
                  <div className="tm-picker__head">
                    <span className="field__label">{t('المسائل')}</span>
                    <span className="tm-picker__count">{t('مختارة {n} من 12', { n: selected.length })}</span>
                  </div>

                  {selected.length > 0 && (
                    <div className="tm-chosen">
                      {selected.map((problem, index) => (
                        <button
                          type="button"
                          key={problem.id}
                          className="chip chip--active tm-chosen__chip"
                          onClick={() => toggle(problem)}
                          title={t('شيل من المسابقة')}
                        >
                          <b className="num">{problemCode(index)}</b> {problem.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {selected.length === 0 && <p className="tm-note">{t('مفيش مسائل مختارة لسه.')}</p>}

                  <label className="tm-search">
                    <IconSearch width={15} height={15} />
                    <input
                      className="input"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={t('دوّر في بنك المسائل')}
                    />
                  </label>

                  <div className="tm-results">
                    {results.loading && <p className="tm-note">{t('بندوّر…')}</p>}
                    {!results.loading && results.error && <p className="tm-note">{t('مش قادرين نجيب المسائل دلوقتي.')}</p>}
                    {!results.loading &&
                      !results.error &&
                      results.items.map((problem) => {
                        const picked = selectedIds.includes(problem.id);
                        return (
                          <button
                            type="button"
                            key={problem.id}
                            className={`tm-result${picked ? ' tm-result--picked' : ''}`}
                            aria-pressed={picked}
                            onClick={() => toggle(problem)}
                          >
                            <span className="tm-result__title">{problem.title}</span>
                            <span className="tm-result__meta">
                              <span>{problem.topic}</span>
                              <span className={`badge badge--${String(problem.difficulty ?? '').toLowerCase()}`}>
                                {t(difficultyAr[problem.difficulty] ?? 'متوسط')}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    {!results.loading && !results.error && results.items.length === 0 && (
                      <p className="tm-note">{t('مفيش مسائل مطابقة.')}</p>
                    )}
                  </div>
                </div>

                {formError && (
                  <p className="tm-formerror" role="alert">
                    {t(formError)}
                  </p>
                )}

                <div className="tm-form__actions">
                  <button type="submit" className="btn btn--primary btn--sm" disabled={creating}>
                    <IconPlay width={14} height={14} />
                    {creating ? t('بنجهّز المسابقة…') : t('اعمل المسابقة')}
                  </button>
                  <span className="tm-note">{t('المسائل بتتقفل على اللاعبين قبل البداية، والمدرب بيشوفها عادي.')}</span>
                </div>
              </div>
            </form>
          )}

          <section className="tm-list" aria-label={t('مسابقات الفريق')}>
            {list.items.length === 0 && (
              <div className="card tm-empty tm-empty--soft">
                <IconTrophy width={20} height={20} />
                <div>
                  <strong>{t('مفيش مسابقات لسه')}</strong>
                  <p>
                    {canCreate
                      ? t('اعمل أول مسابقة داخلية: اختار مسائل من البنك ووقت يناسب الفريق.')
                      : t('أول ما المدرب يعمل مسابقة داخلية هتظهر هنا.')}
                  </p>
                </div>
              </div>
            )}
            {list.items.map((contest) => (
              <button
                type="button"
                key={contest.id}
                className={`tm-item${selectedId === contest.id ? ' tm-item--active' : ''}`}
                onClick={() => open(contest.id)}
              >
                <div className="tm-item__main">
                  <strong className="tm-item__name">{contest.name}</strong>
                  <span className="tm-item__meta">
                    {dayText(contest.start_time, lang)} · {clockText(contest.start_time, lang)} · {t('{n} مسائل', { n: contest.problem_count })}
                  </span>
                </div>
                <span className={STATUS_CLASS[contest.status] ?? 'badge badge--muted'}>
                  {t(STATUS_LABEL[contest.status] ?? STATUS_LABEL.ended)}
                </span>
              </button>
            ))}
          </section>

          {selectedId && detail.loading && (
            <div className="tm-skeleton" role="status">
              <span /><span /><span />
              <p className="tm-note">{t('بنجيب المسابقة…')}</p>
            </div>
          )}

          {selectedId && detail.error && (
            <div className="tm-error" role="alert">
              <IconAlert width={18} height={18} />
              <div>
                <strong>{t('مش قادرين نحمّل المسابقة')}</strong>
                <p>{detail.error.message}</p>
              </div>
            </div>
          )}

          {selectedId && detail.data && (
            <ContestDetail
              t={t}
              lang={lang}
              data={detail.data}
              onCancel={canCreate ? cancel : null}
              cancelError={cancelError}
            />
          )}
        </>
      )}
    </AppShell>
  );
}

function ContestDetail({ t, lang, data, onCancel, cancelError }) {
  const { contest, board, topics, problems, sealed, sealed_message: sealedMessage } = data;
  const live = contest.status === 'live';
  // الإلغاء خطوتين: مسابقة اتلغت مش بترجع، فالضغطة التانية هي التأكيد.
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="tm-detail" aria-label={contest.name}>
      <div className="card tm-detail__head">
        <div>
          <div className="tm-detail__top">
            <h2 className="card__title">{contest.name}</h2>
            <span className={STATUS_CLASS[contest.status] ?? 'badge badge--muted'}>
              {t(STATUS_LABEL[contest.status] ?? STATUS_LABEL.ended)}
            </span>
          </div>
          <p className="tm-detail__meta">
            <IconClock width={14} height={14} />
            {dayText(contest.start_time, lang)} · {clockText(contest.start_time, lang)} — {clockText(contest.end_time, lang)}
            {live && (
              <span className="tm-detail__left">
                {t('الوقت المتبقي {v}', { v: countdownLabel(t, contest) })}
              </span>
            )}
            {contest.status === 'upcoming' && (
              <span className="tm-detail__left">
                {t('البداية بعد {v}', { v: countdownLabel(t, contest) })}
              </span>
            )}
          </p>
          {data.my_rank && contest.status !== 'upcoming' && (
            <p className="tm-detail__mine">
              {t('مركزك: {r} · {s} محلولة · عقوبة {p}', {
                r: data.my_rank.rank,
                s: data.my_rank.solved,
                p: penaltyText(data.my_rank.penalty),
              })}
            </p>
          )}
        </div>
        {onCancel && contest.status === 'upcoming' && (
          <div className="tm-cancel">
            {confirming ? (
              <>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => onCancel(contest.id)}>
                  {t('أيوه، الغيها')}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(false)}>
                  {t('رجوع')}
                </button>
              </>
            ) : (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(true)}>
                {t('إلغاء المسابقة')}
              </button>
            )}
          </div>
        )}
      </div>

      {cancelError && (
        <p className="tm-formerror" role="alert">
          {t(cancelError)}
        </p>
      )}

      {sealed ? (
        <div className="card tm-sealed">
          <IconLock width={18} height={18} />
          <div>
            <strong>{t('المسائل لسه مقفولة')}</strong>
            <p>{t(sealedMessage ?? 'المسائل بتفتح مع ميعاد البداية.')}</p>
            <p className="tm-note">{t('عدد المسائل: {n}', { n: contest.problem_count })}</p>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card__head">
            <h3 className="card__title">
              <IconBolt width={16} height={16} /> {t('مسائل المسابقة')}
            </h3>
            <span className="card__hint">{t('افتح المسألة وسلّم من صفحتها العادية.')}</span>
          </div>
          <div className="card__body">
            <div className="tm-problems">
              {problems.length === 0 && <p className="tm-note">{t('مفيش مسائل معروضة في المسابقة دي.')}</p>}
              {problems.map((problem) => (
                <Link
                  key={problem.problem_id}
                  className="tm-problem"
                  to={`/problem/${problem.slug}?contest=${encodeURIComponent(contest.slug)}`}
                >
                  <span className="tm-problem__code num">{problem.code}</span>
                  <span className="tm-problem__body">
                    <span className="tm-problem__title">{problem.title}</span>
                    <span className="tm-problem__meta">
                      {problem.topic}
                      <span className={`badge badge--${String(problem.difficulty ?? '').toLowerCase()}`}>
                        {t(difficultyAr[problem.difficulty] ?? 'متوسط')}
                      </span>
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card__head">
          <h3 className="card__title">
            <IconTrophy width={16} height={16} /> {t('ترتيب الفريق')}
          </h3>
          <span className="card__hint">
            {live ? t('بيتحدث كل ٣٠ ثانية والمسابقة شغالة.') : t('الترتيب النهائي.')}
          </span>
        </div>
        <div className="card__body">
          <div className="tm-scroll">
            <table className="tm-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('العضو')}</th>
                  <th scope="col">{t('محلولة')}</th>
                  <th scope="col">{t('العقوبة')}</th>
                  {board.columns.map((code) => (
                    <th scope="col" key={code} className="num">
                      {code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.rows.map((row) => (
                  <tr key={row.user_id} className={row.is_me ? 'tm-table__me' : undefined}>
                    <td className="num">{row.rank}</td>
                    <td className="tm-table__name">
                      {row.name}
                      {row.is_me && <span className="badge badge--muted">{t('إنت')}</span>}
                    </td>
                    <td className="num">{row.solved}</td>
                    <td className="num">{penaltyText(row.penalty)}</td>
                    {board.columns.map((code) => {
                      const cell = row.cells?.[code];
                      const text = boardCellText(cell);
                      const cls =
                        cell?.status === 'solved'
                          ? 'tm-cell tm-cell--solved'
                          : cell?.status === 'tried'
                            ? 'tm-cell tm-cell--tried'
                            : 'tm-cell';
                      return (
                        <td key={code} className={cls}>
                          {text}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {board.rows.length === 0 && (
                  <tr>
                    <td colSpan={4 + board.columns.length} className="tm-note">
                      {t('مفيش أعضاء في الفريق لسه.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <h3 className="card__title">
            <IconTarget width={16} height={16} /> {t('مقارنة المواضيع')}
          </h3>
          <span className="card__hint">{t('كل موضوع: مين حلّ فيه كام مسألة من كام محاولة.')}</span>
        </div>
        <div className="card__body">
          {topics.rows.length === 0 ? (
            <p className="tm-note">{t('مفيش بيانات كفاية لسه — المقارنة بتظهر أول ما تبدأ محاولات.')}</p>
          ) : (
            <div className="tm-scroll">
              <table className="tm-table tm-table--topics">
                <thead>
                  <tr>
                    <th scope="col">{t('الموضوع')}</th>
                    {board.rows.map((row) => (
                      <th scope="col" key={row.user_id}>
                        {row.name}
                      </th>
                    ))}
                    <th scope="col">{t('التغطية')}</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.rows.map((row) => (
                    <tr key={row.topic}>
                      <td className="tm-table__name">{row.topic}</td>
                      {board.rows.map((member) => {
                        // الخلية بتتطابق بالـ user_id مش بالترتيب: ترتيب اللوحة
                        // (بالمركز) ممكن يختلف عن ترتيب العضوية.
                        const cell = row.cells.find((item) => item.user_id === member.user_id) ?? {
                          solved: 0,
                          attempts: 0,
                        };
                        return (
                          <td
                            key={`${row.topic}-${member.user_id}`}
                            className={`tm-cell${cell.solved ? ' tm-cell--solved' : cell.attempts ? ' tm-cell--tried' : ''}`}
                            title={t('{s} من {a} محاولة', { s: cell.solved, a: cell.attempts })}
                          >
                            {cell.solved}/{cell.attempts}
                          </td>
                        );
                      })}
                      <td className="num">
                        {row.coverage}%
                        {row.gap && <span className="badge badge--hard">{t('مفيش حد حلّ')}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {topics.gaps.length > 0 && (
            <p className="tm-note">
              {t('مواضيع مفيهاش حد حلّ: {list}. دي أولوية التدريب الجاي.', {
                list: topics.gaps.slice(0, 5).join('، '),
              })}
            </p>
          )}
        </div>
      </div>

      {data.my_submissions?.length > 0 && (
        <div className="card">
          <div className="card__head">
            <h3 className="card__title">
              <IconUsers width={16} height={16} /> {t('آخر محاولاتك')}
            </h3>
          </div>
          <div className="card__body">
            <ul className="tm-mine">
              {data.my_submissions.slice(0, 8).map((submission, index) => {
                const style = verdictStyle[verdictKey(submission.verdict)] ?? verdictStyle.Pending;
                return (
                  <li key={`${submission.problem_id}-${submission.created_at}-${index}`}>
                    <span className="num">{submission.code ?? '•'}</span>
                    <span className={style.cls}>{t(style.label)}</span>
                    <span className="tm-note">{clockText(submission.created_at, lang)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      <p className="tm-note tm-note--foot">
        {t('مسابقة الفريق بتفضل جوّه الفريق: مفيش ظهور في الترتيب العام ولا في قايمة المسابقات العامة.')}
      </p>
    </section>
  );
}
