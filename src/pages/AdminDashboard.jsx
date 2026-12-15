import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import { useT } from '../i18n/index.js';
import { IconCheck, IconEye, IconLock, IconPlus, IconShield } from '../components/Icons';
import {
  adminCreateContest,
  adminGetProblem,
  adminListContests,
  adminListProblems,
  adminListUsers,
  adminSetContestProblems,
  adminSetUserRole,
  adminVerifyUserEmail,
  adminUpdateContest,
  adminUpdateProblem,
} from '../lib/endpoints.js';
import { currentUser } from '../lib/session.js';
import {
  contestFormError,
  contestRowsFromApi,
  contestSavePlan,
  contestSelectionPreview,
  linkedProblemIds,
  problemPatchBody,
  problemRowsFromApi,
  sortProblemsForAdmin,
  toDateTimeLocal,
  toggleSelection,
} from '../lib/adminAdapters.js';

const DIFFICULTY_LABEL = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

const emptyContestForm = () => ({
  slug: '',
  name: '',
  start_time: '',
  end_time: '',
  freeze_minutes: 60,
  is_public: true,
});

/**
 * لوحة الإدارة: مسائل ومسابقات.
 *
 * كل نداء بيروح للسيرفر (/api/admin/…) بمفتاح المستخدم — المتصفح عمره ما
 * بيكلم قاعدة البيانات مباشرة. لو الدور مش أدمن، الحارس في AdminRoute بيمنع
 * الصفحة، والسيرفر كمان بيرد 403 على كل نداء.
 */
export default function AdminDashboard() {
  const t = useT();
  const [tab, setTab] = useState('problems');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState({ items: [], totals: {} });
  const [contests, setContests] = useState([]);
  const [users, setUsers] = useState({ items: [], pending: 0 });
  const [usersQuery, setUsersQuery] = useState('');
  const meId = currentUser()?.id;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState(null);
  const [inspect, setInspect] = useState(null);
  const [contestDraft, setContestDraft] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [problemPayload, contestPayload] = await Promise.all([adminListProblems(), adminListContests()]);
      setProblems(problemRowsFromApi(problemPayload));
      setContests(contestRowsFromApi(contestPayload));
      // المستخدمون لوحدهم: فشلهم مايوقعش باقي اللوحة
      const userPayload = await adminListUsers().catch(() => ({ items: [], pending_coach_requests: 0 }));
      setUsers({ items: userPayload?.items ?? [], pending: userPayload?.pending_coach_requests ?? 0 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, successMessage) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await action();
      setNotice(successMessage);
      await load();
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortProblemsForAdmin(
      problems.items.filter((p) => {
        const byStatus = status === 'all' || (status === 'published' ? p.published : !p.published);
        const byQuery = !q || p.title.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q);
        return byStatus && byQuery;
      }),
    );
  }, [problems.items, query, status]);

  const totals = problems.totals ?? {};
  // المسائل اللي مربوطة بمسابقة. القفل بيبدأ من لحظة الربط، فلازم نحذّر لو
  // الأدمن بينشر مسألة لسه مش مربوطة بأي مسابقة.
  const linkedIds = useMemo(() => linkedProblemIds(contests), [contests]);

  const startEdit = async (row) => {
    setInspect(null);
    setError(null);
    try {
      const data = await adminGetProblem(row.id);
      const p = data.problem ?? {};
      setEditing({
        id: row.id,
        form: {
          title: p.title ?? '',
          topic: p.topic ?? '',
          difficulty: p.difficulty ?? 'Easy',
          points: p.points ?? 100,
          time_limit_ms: p.time_limit_ms ?? 2000,
          memory_limit_mb: p.memory_limit_mb ?? 256,
          statement_ar: p.statement_ar ?? '',
          is_published: Boolean(p.is_published),
        },
      });
    } catch (err) {
      setError(err);
    }
  };

  const openInspect = async (row) => {
    setEditing(null);
    setInspect({ id: row.id, loading: true });
    try {
      const data = await adminGetProblem(row.id);
      setInspect({ id: row.id, loading: false, ...data });
    } catch (err) {
      setInspect(null);
      setError(err);
    }
  };

  const saveEdit = () =>
    run(async () => {
      await adminUpdateProblem(editing.id, problemPatchBody(editing.form));
      setEditing(null);
    }, t('اتحفظت التعديلات'));

  const togglePublish = (row) =>
    run(
      () => adminUpdateProblem(row.id, { is_published: !row.published }),
      row.published
        ? t('المسألة بقت مسودة')
        : linkedIds.has(row.id)
          ? t('المسألة اتنشرت')
          : t('المسألة اتنشرت — بس لو هتحطها في مسابقة لسه مابدأتش، اربطها بالمسابقة الأول.'),
    );

  const openContestCreate = () =>
    setContestDraft({ mode: 'create', id: null, form: emptyContestForm(), selected: [] });

  const openContestEdit = (contest) =>
    setContestDraft({
      mode: 'edit',
      id: contest.id,
      form: {
        slug: contest.slug,
        name: contest.name,
        start_time: toDateTimeLocal(contest.startTime),
        end_time: toDateTimeLocal(contest.endTime),
        freeze_minutes: contest.freezeMinutes,
        is_public: contest.isPublic,
      },
      selected: contest.problems.map((p) => p.problem_id),
    });

  const saveContest = () =>
    run(async () => {
      const plan = contestSavePlan(contestDraft);
      // المسائل بتربط بعد الحفظ في الحالتين: الإنشاء ما بياخدش مسائل معاه،
      // والتعديل بيحدّث بيانات المسابقة وبعدها قائمة المسائل.
      const contestId =
        plan.mode === 'create'
          ? (await adminCreateContest(plan.payload)).contest.id
          : plan.id;
      if (plan.mode === 'edit') await adminUpdateContest(plan.id, plan.patch);
      await adminSetContestProblems(contestId, plan.problemIds);
      setContestDraft(null);
    }, t('المسابقة اتحفظت'));

  const contestError = contestDraft ? contestFormError(contestDraft.form) : null;

  return (
    <AppShell title={t('لوحة الإدارة')} crumb="لوحة الإدارة">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('لوحة الإدارة')}</h1>
          <p className="page-sub">
            {t('إدارة كاملة للمسائل والمسابقات والأدوار: نشر وإلغاء نشر، تعديل، وترقية مدربين.')}
          </p>
        </div>
        <div className="page-head__actions">
          <span className="badge badge--live admin-role-badge">
            <IconShield width={13} height={13} />
            {t('أدمن')}
          </span>
          <button className="btn btn--secondary btn--sm" type="button" onClick={load} disabled={loading || busy}>
            {t('تحديث')}
          </button>
        </div>
      </div>

      {notice && (
        <div className="alert alert--ok admin-alert" role="status">
          <IconCheck width={15} height={15} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="alert alert--danger admin-alert" role="alert">
          <IconLock width={15} height={15} />
          <span>{error.message || t('حصل خطأ')}</span>
        </div>
      )}

      <div className="stat-row">
        <Stat label={t('كل المسائل')} value={String(totals.problems ?? problems.items.length)} hint={<span>{t('منها مسودات')}</span>} icon={<IconShield width={14} height={14} />} />
        <Stat label={t('منشورة')} value={String(totals.published ?? 0)} hint={<span>{t('ظاهرة للطلاب')}</span>} icon={<IconCheck width={14} height={14} />} />
        <Stat label={t('مسودات')} value={String(totals.drafts ?? 0)} hint={<span>{t('مخفية لحد النشر')}</span>} icon={<IconEye width={14} height={14} />} />
        <Stat label={t('تستات')} value={String(totals.tests ?? 0)} hint={<span>{t('في كل المسائل')}</span>} icon={<IconPlus width={14} height={14} />} />
      </div>

      <div className="admin-tabs" role="tablist" aria-label={t('أقسام لوحة الإدارة')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'problems'}
          className={`admin-tab ${tab === 'problems' ? 'admin-tab--active' : ''}`}
          onClick={() => setTab('problems')}
        >
          {t('المسائل')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'contests'}
          className={`admin-tab ${tab === 'contests' ? 'admin-tab--active' : ''}`}
          onClick={() => setTab('contests')}
        >
          {t('المسابقات')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'users'}
          className={`admin-tab ${tab === 'users' ? 'admin-tab--active' : ''}`}
          onClick={() => setTab('users')}
        >
          {t('المستخدمون')}
          {users.pending > 0 && <span className="chip__count">({users.pending})</span>}
        </button>
        {/* كشف الغش كان موجود في الكود بس مفيش أي حاجة بتوصله من اللايف. */}
        <Link to="/admin/integrity" className="admin-tab" style={{ textDecoration: 'none' }}>
          {t('كشف الغش')}
        </Link>
      </div>

      {tab === 'problems' && (
        <>
          <div className="card">
            <div className="card__head">
              <h2 className="card__title">{t('المسائل')}</h2>
              <div className="admin-filters">
                <input
                  className="input"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('دوّر بالاسم أو الـ slug')}
                  aria-label={t('بحث في المسائل')}
                />
                <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('فلتر الحالة')}>
                  <option value="all">{t('الكل')}</option>
                  <option value="published">{t('منشورة')}</option>
                  <option value="draft">{t('مسودات')}</option>
                </select>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table admin-table">
                <thead>
                  <tr>
                    <th>{t('المسألة')}</th>
                    <th className="admin-col-hide">{t('الموضوع')}</th>
                    <th>{t('المستوى')}</th>
                    <th className="admin-col-hide">{t('النقاط')}</th>
                    <th>{t('تستات')}</th>
                    <th>{t('الحالة')}</th>
                    <th>{t('إجراءات')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <div className="admin-problem-title">{row.title}</div>
                        <div className="admin-slug">{row.slug}</div>
                      </td>
                      <td className="admin-col-hide" data-label={t('الموضوع')}>{row.topic}</td>
                      <td data-label={t('المستوى')}>
                        <span className={`badge badge--${row.difficulty.toLowerCase()}`}>{t(DIFFICULTY_LABEL[row.difficulty])}</span>
                      </td>
                      <td className="admin-col-hide num" data-label={t('النقاط')}>{row.points}</td>
                      <td className="num" data-label={t('تستات')}>{row.tests}</td>
                      <td data-label={t('الحالة')}>
                        <span className={`badge ${row.published ? 'badge--live' : 'badge--warn'}`}>
                          {row.published ? t('منشورة') : t('مسودة')}
                        </span>
                      </td>
                      <td>
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            disabled={busy}
                            onClick={() => togglePublish(row)}
                          >
                            {row.published ? t('إلغاء النشر') : t('نشر')}
                          </button>
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => startEdit(row)}>
                            {t('تعديل')}
                          </button>
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => openInspect(row)}>
                            {t('التستات')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && !loading && (
                    <tr>
                      <td colSpan={7} className="admin-empty">
                        {t('مفيش مسائل مطابقة للفلتر ده')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {loading && <div className="admin-empty">{t('جاري التحميل…')}</div>}
          </div>

          {editing && (
            <div className="card admin-panel">
              <div className="card__head">
                <h2 className="card__title">{t('تعديل المسألة')}</h2>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
                  {t('إغلاق')}
                </button>
              </div>
              <div className="admin-form">
                <label className="field">
                  <span className="field__label">{t('العنوان')}</span>
                  <input
                    className="input"
                    value={editing.form.title}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, title: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('الموضوع')}</span>
                  <input
                    className="input"
                    value={editing.form.topic}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, topic: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('المستوى')}</span>
                  <select
                    className="select"
                    value={editing.form.difficulty}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, difficulty: e.target.value } })}
                  >
                    <option value="Easy">{t('سهل')}</option>
                    <option value="Medium">{t('متوسط')}</option>
                    <option value="Hard">{t('صعب')}</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">{t('النقاط')}</span>
                  <input
                    className="input num"
                    type="number"
                    min="0"
                    max="10000"
                    value={editing.form.points}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, points: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('حد الوقت (ms)')}</span>
                  <input
                    className="input num"
                    type="number"
                    min="100"
                    max="15000"
                    value={editing.form.time_limit_ms}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, time_limit_ms: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('حد الذاكرة (MB)')}</span>
                  <input
                    className="input num"
                    type="number"
                    min="16"
                    max="1024"
                    value={editing.form.memory_limit_mb}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, memory_limit_mb: e.target.value } })}
                  />
                </label>
                <label className="field admin-form__wide">
                  <span className="field__label">{t('نص المسألة (Markdown)')}</span>
                  <textarea
                    className="input admin-textarea"
                    rows={8}
                    dir="auto"
                    value={editing.form.statement_ar}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, statement_ar: e.target.value } })}
                  />
                </label>
                <label className="field admin-check">
                  <input
                    type="checkbox"
                    checked={editing.form.is_published}
                    onChange={(e) => setEditing({ ...editing, form: { ...editing.form, is_published: e.target.checked } })}
                  />
                  <span>{t('منشورة (ظاهرة للطلاب)')}</span>
                </label>
                {editing.form.is_published && !linkedIds.has(editing.id) && (
                  <p className="cm-note admin-form__wide" role="status">
                    {t(
                      'المسألة دي مش مربوطة بأي مسابقة. لو هتستخدمها في مسابقة لسه مابدأتش، اربطها بالمسابقة الأول — القفل بيبدأ من لحظة الربط.',
                    )}
                  </p>
                )}
              </div>
              <div className="admin-panel__foot">
                <button type="button" className="btn btn--primary" onClick={saveEdit} disabled={busy}>
                  {t('حفظ')}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>
                  {t('إلغاء')}
                </button>
              </div>
            </div>
          )}

          {inspect && (
            <div className="card admin-panel">
              <div className="card__head">
                <h2 className="card__title">
                  {t('تستات وتلميحات')} · {inspect.problem?.title ?? ''}
                </h2>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setInspect(null)}>
                  {t('إغلاق')}
                </button>
              </div>
              {inspect.loading && <div className="admin-empty">{t('جاري التحميل…')}</div>}
              {!inspect.loading && (
                <div className="admin-inspect">
                  <div>
                    <div className="admin-subtitle">{t('التستات ({n})', { n: inspect.tests?.length ?? 0 })}</div>
                    <div className="admin-tests">
                      {(inspect.tests ?? []).map((test) => (
                        <details key={test.id} className="admin-test">
                          <summary>
                            <span className="num">#{test.ordinal}</span>
                            {test.is_sample ? (
                              <span className="badge badge--live">{t('عينة')}</span>
                            ) : (
                              <span className="badge badge--muted">{t('مخفي')}</span>
                            )}
                          </summary>
                          <div className="admin-test__body">
                            <div>
                              <div className="admin-subtitle">{t('المدخلات')}</div>
                              <pre className="admin-code" dir="ltr">{test.input || '—'}</pre>
                            </div>
                            <div>
                              <div className="admin-subtitle">{t('المخرجات المتوقعة')}</div>
                              <pre className="admin-code" dir="ltr">{test.expected_output || '—'}</pre>
                            </div>
                          </div>
                        </details>
                      ))}
                      {!(inspect.tests ?? []).length && <div className="admin-empty">{t('مفيش تستات للمسألة دي')}</div>}
                    </div>
                  </div>
                  <div>
                    <div className="admin-subtitle">{t('التلميحات ({n})', { n: inspect.hints?.length ?? 0 })}</div>
                    {(inspect.hints ?? []).map((hint) => (
                      <div key={hint.id} className="admin-hint">
                        <div className="admin-hint__head">
                          <span className="badge badge--muted">{t('مستوى {n}', { n: hint.level })}</span>
                          <span className="admin-slug">{t('خصم {n}%', { n: hint.penalty_pct })}</span>
                        </div>
                        <p className="admin-hint__text" dir="auto">{hint.text}</p>
                      </div>
                    ))}
                    {!(inspect.hints ?? []).length && <div className="admin-empty">{t('مفيش تلميحات')}</div>}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'contests' && (
        <>
          <div className="card">
            <div className="card__head">
              <h2 className="card__title">{t('المسابقات')}</h2>
              <button type="button" className="btn btn--primary btn--sm" onClick={openContestCreate}>
                <IconPlus width={14} height={14} />
                {t('مسابقة جديدة')}
              </button>
            </div>
            <div className="admin-contests">
              {contests.map((contest) => (
                <div key={contest.id} className="admin-contest">
                  <div className="admin-contest__head">
                    <div>
                      <div className="admin-problem-title">{contest.name}</div>
                      <div className="admin-slug">{contest.slug}</div>
                    </div>
                    <span className={`badge ${contest.isPublic ? 'badge--live' : 'badge--muted'}`}>
                      {contest.isPublic ? t('عامة') : t('خاصة')}
                    </span>
                  </div>
                  <div className="admin-contest__meta">
                    <span>{t('من {a}', { a: formatWhen(contest.startTime) })}</span>
                    <span>{t('لـ {a}', { a: formatWhen(contest.endTime) })}</span>
                    <span>{t('تجميد {n} دقيقة', { n: contest.freezeMinutes })}</span>
                  </div>
                  <div className="badge-list">
                    {contest.problems.map((p) => (
                      <span key={p.problem_id} className="chip">
                        <b className="num">{p.code}</b> {p.title ?? p.slug}
                      </span>
                    ))}
                    {!contest.problems.length && <span className="admin-slug">{t('مفيش مسائل مربوطة')}</span>}
                  </div>
                  <div className="admin-actions">
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => openContestEdit(contest)}>
                      {t('تعديل')}
                    </button>
                  </div>
                </div>
              ))}
              {!contests.length && !loading && <div className="admin-empty">{t('مفيش مسابقات لسه')}</div>}
            </div>
          </div>

          {contestDraft && (
            <div className="card admin-panel">
              <div className="card__head">
                <h2 className="card__title">
                  {contestDraft.mode === 'create' ? t('مسابقة جديدة') : t('تعديل المسابقة')}
                </h2>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setContestDraft(null)}>
                  {t('إغلاق')}
                </button>
              </div>
              <div className="admin-form">
                {contestDraft.mode === 'create' && (
                  <label className="field">
                    <span className="field__label">{t('الـ slug')}</span>
                    <input
                      className="input"
                      dir="ltr"
                      value={contestDraft.form.slug}
                      onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, slug: e.target.value } })}
                      placeholder="judgecraft-2026"
                    />
                  </label>
                )}
                <label className="field">
                  <span className="field__label">{t('اسم المسابقة')}</span>
                  <input
                    className="input"
                    value={contestDraft.form.name}
                    onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, name: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('وقت البداية')}</span>
                  <input
                    className="input"
                    type="datetime-local"
                    value={contestDraft.form.start_time}
                    onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, start_time: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('وقت النهاية')}</span>
                  <input
                    className="input"
                    type="datetime-local"
                    value={contestDraft.form.end_time}
                    onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, end_time: e.target.value } })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('دقايق التجميد')}</span>
                  <input
                    className="input num"
                    type="number"
                    min="0"
                    max="1440"
                    value={contestDraft.form.freeze_minutes}
                    onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, freeze_minutes: e.target.value } })}
                  />
                </label>
                <label className="field admin-check">
                  <input
                    type="checkbox"
                    checked={contestDraft.form.is_public}
                    onChange={(e) => setContestDraft({ ...contestDraft, form: { ...contestDraft.form, is_public: e.target.checked } })}
                  />
                  <span>{t('مسابقة عامة')}</span>
                </label>
              </div>

              <div className="admin-attach">
                <div className="admin-subtitle">{t('مسائل المسابقة (الترتيب = ترتيب الاختيار)')}</div>
                <div className="admin-selected">
                  {contestSelectionPreview(contestDraft.selected).map((item) => {
                    const problem = problems.items.find((p) => p.id === item.problem_id);
                    return (
                      <span key={item.problem_id} className="chip">
                        <b className="num">{item.code}</b> {problem?.title ?? item.problem_id}
                      </span>
                    );
                  })}
                  {!contestDraft.selected.length && <span className="admin-slug">{t('مفيش مسائل مختارة')}</span>}
                </div>
                <div className="admin-pick-list">
                  {problems.items.map((p) => (
                    <label key={p.id} className="admin-pick">
                      <input
                        type="checkbox"
                        checked={contestDraft.selected.includes(p.id)}
                        onChange={() =>
                          setContestDraft({ ...contestDraft, selected: toggleSelection(contestDraft.selected, p.id) })
                        }
                      />
                      <span>{p.title}</span>
                      {!p.published && <span className="badge badge--warn">{t('مسودة')}</span>}
                    </label>
                  ))}
                </div>
              </div>

              {contestError && <div className="admin-empty admin-empty--warn">{contestError}</div>}

              <div className="admin-panel__foot">
                <button type="button" className="btn btn--primary" onClick={saveContest} disabled={busy || Boolean(contestError)}>
                  {contestDraft.mode === 'create' ? t('إنشاء المسابقة') : t('حفظ المسابقة')}
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => setContestDraft(null)}>
                  {t('إلغاء')}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'users' && (
        <div className="card">
          <div className="card__head">
            <h2 className="card__title">{t('المستخدمون والأدوار')}</h2>
            <input
              className="input"
              type="search"
              value={usersQuery}
              onChange={(e) => setUsersQuery(e.target.value)}
              placeholder={t('دوّر بالاسم أو الـ handle')}
              aria-label={t('بحث في المستخدمين')}
              style={{ maxWidth: 260 }}
            />
          </div>
          <div className="table-wrap">
            <table className="table admin-table">
              <thead>
                <tr>
                  <th>{t('المستخدم')}</th>
                  <th>{t('الجامعة')}</th>
                  <th>{t('الدور')}</th>
                  <th>{t('طلب مدرب')}</th>
                  <th>{t('انضم')}</th>
                </tr>
              </thead>
              <tbody>
                {users.items
                  .filter((u) => {
                    const q = usersQuery.trim().toLowerCase();
                    return !q || u.name?.toLowerCase().includes(q) || u.handle?.toLowerCase().includes(q);
                  })
                  .map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="admin-problem-title">{u.name}</div>
                        <div className="admin-slug" dir="ltr">@{u.handle}</div>
                      </td>
                      <td>{u.university || '—'}</td>
                      <td>
                        <select
                          className="select"
                          value={u.role}
                          disabled={busy || u.id === meId}
                          aria-label={t('دور المستخدم')}
                          style={{ width: 150, height: 33, fontSize: 12.5 }}
                          onChange={(e) =>
                            run(() => adminSetUserRole(u.id, e.target.value), t('الدور اتغيّر'))
                          }
                        >
                          <option value="student">{t('طالب')}</option>
                          <option value="coach">{t('مدرب')}</option>
                          <option value="admin">{t('أدمن')}</option>
                        </select>
                        {u.id === meId && <div className="admin-slug">{t('ده حسابك — الدور بيتغيّر لحساب تاني بس')}</div>}
                      </td>
                      <td>
                        {u.email_confirmed === false && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="badge badge--warn">{t('إيميل غير مؤكد')}</span>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              disabled={busy}
                              onClick={() => run(() => adminVerifyUserEmail(u.id), t('الإيميل اتأكد'))}
                            >
                              {t('أكّد الإيميل')}
                            </button>
                          </div>
                        )}
                        {u.coach_requested && u.role === 'student' && (
                          <span className="badge badge--warn" style={{ marginInlineStart: 8 }}>
                            {t('طلب مدرب معلّق')}
                          </span>
                        )}
                        {u.email_confirmed !== false && !(u.coach_requested && u.role === 'student') && (
                          <span style={{ color: 'var(--muted-2)' }}>—</span>
                        )}
                      </td>
                      <td className="num">{u.created_at ? String(u.created_at).slice(0, 10) : '—'}</td>
                    </tr>
                  ))}
                {!users.items.length && !loading && (
                  <tr>
                    <td colSpan={5} className="admin-empty">
                      {t('مفيش مستخدمين')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {loading && <div className="admin-empty">{t('جاري التحميل…')}</div>}
        </div>
      )}
    </AppShell>
  );
}

function formatWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
