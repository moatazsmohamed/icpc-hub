import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconClock, IconCheck } from '../components/Icons';
import { mySubmissions, listAllProblems } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { verdictKey, whenLabel } from '../lib/adapters.js';
import { getSession } from '../lib/session.js';
import { useT } from '../i18n/index.js';
import '../styles/submissions.css';
import './SubmissionReview.css';
import { historyHeader } from '../lib/historyHeader.js';

/**
 * سجل التسليمات — كل تسليمات المستخدم بالحالة واللغة والزمن والنقاط.
 *
 * البيانات من /api/submissions/mine، وأسماء المسائل من بنك المسائل، عشان
 * السطر يقول اسم المسألة مش معرّفها.
 */

const LANGUAGE_LABELS = { cpp: 'C++17', python: 'Python 3', java: 'Java 17' };
const FILTERS = ['all', 'accepted', 'failed'];
const VERDICT_AR = {
  accepted: 'مقبول',
  wrong_answer: 'جواب غلط',
  time_limit: 'تجاوز الوقت',
  memory_limit: 'تجاوز الذاكرة',
  runtime_error: 'خطأ وقت التشغيل',
  compilation_error: 'خطأ ترجمة',
  pending: 'بيتصحح',
  internal_error: 'التصحيح مش متاح',
};

/**
 * السجل محتاج جلسة: من غير تسجيل دخول مفيش داعي نبعت طلب أصلاً، و401 معناها
 * "مش مسجّل" مش "السيرفر واقع" — فبنرجّع قايمة فاضية بدل شاشة خطأ.
 */
async function loadHistory({ signedIn }) {
  if (!signedIn) return { mine: [], problems: [] };
  try {
    const [mine, list] = await Promise.all([
      mySubmissions(100),
      listAllProblems().catch(() => ({ items: [] })),
    ]);
    // الإجمالي من السيرفر: الصفحة بترجّع ١٠٠ بس، والعدد الحقيقي أكبر.
    return { mine: mine?.items ?? [], total: mine?.total ?? null, problems: list?.items ?? [] };
  } catch (err) {
    if (err?.status === 401) return { mine: [], problems: [] };
    throw err;
  }
}

export default function Submissions() {
  const t = useT();
  const user = getSession()?.user ?? null;
  const signedIn = Boolean(user);
  const { data, loading, error } = useResource(() => loadHistory({ signedIn }), { deps: [signedIn] });
  const [filter, setFilter] = useState('all');

  const rows = useMemo(() => {
    const byId = new Map((data?.problems ?? []).map((p) => [p.id, p]));
    return (data?.mine ?? [])
      .map((s) => {
        const problem = byId.get(s.problem_id);
        return {
          id: s.id,
          accepted: s.verdict === 'accepted',
          verdict: VERDICT_AR[s.verdict] ?? verdictKey(s.verdict),
          title: problem?.title ?? t('مسألة'),
          slug: problem?.slug ?? null,
          difficulty: problem?.difficulty ?? null,
          lang: LANGUAGE_LABELS[s.language] ?? s.language ?? '—',
          runtime: Number.isFinite(s.runtime_ms) ? `${(s.runtime_ms / 1000).toFixed(2)}s` : '—',
          points: s.points ?? 0,
          when: whenLabel(s.created_at),
        };
      })
      .filter((r) => (filter === 'all' ? true : filter === 'accepted' ? r.accepted : !r.accepted));
  }, [data, filter, t]);

  const all = data?.mine ?? [];
  const accepted = all.filter((s) => s.verdict === 'accepted').length;
  const header = historyHeader({ shown: all.length, accepted, total: data?.total ?? null });

  return (
    <AppShell title={t('سجل التسليمات')} crumb={t('ملفي الشخصي')}>
      <div className="sb">
        <header className="sb-head">
          <span className="sb-head__icon">
            <IconClock width={20} height={20} />
          </span>
          <div>
            <h1 className="sb-head__title">{t('سجل التسليمات')}</h1>
            <p className="sb-head__line">
              {all.length
                ? header.truncated
                  ? t('{n} تسليم — بتعرض آخر {shown}: {a} مقبول ({p}%)', {
                      n: header.total,
                      shown: header.shown,
                      a: header.accepted,
                      p: header.acceptance,
                    })
                  : t('{n} تسليم — {a} مقبول ({p}%)', {
                      n: header.total,
                      a: header.accepted,
                      p: header.acceptance,
                    })
                : t('كل تسليم بتبعت بيظهر هنا بحالته.')}
            </p>
          </div>
        </header>

        {!user && (
          <div className="sb-note">
            <Link to="/login">{t('سجّل الدخول')}</Link> {t('عشان تشوف سجل تسليماتك.')}
          </div>
        )}

        {signedIn && (
        <div className="sb-filters" role="tablist" aria-label={t('تصفية التسليمات')}>
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`sb-filter ${filter === key ? 'sb-filter--active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {key === 'all' ? t('الكل') : key === 'accepted' ? t('مقبول') : t('مرفوض')}
            </button>
          ))}
        </div>
        )}

        {signedIn && loading && <p className="sb-empty">{t('بيحمّل…')}</p>}
        {signedIn && error && <p className="sb-empty sb-empty--error">{t('مش قادر أجيب سجل التسليمات دلوقتي.')}</p>}
        {signedIn && !loading && !error && rows.length === 0 && (
          <p className="sb-empty">{t('مفيش تسليمات في القسم ده لسه.')}</p>
        )}

        <ul className="sb-list">
          {rows.map((r) => (
            <li className="sb-row" key={r.id}>
              <span className={`sb-verdict ${r.accepted ? 'sb-verdict--ok' : 'sb-verdict--bad'}`}>
                {r.accepted && <IconCheck width={13} height={13} />}
                {t(r.verdict)}
              </span>
              <span className="sb-row__main">
                {r.slug ? (
                  <Link to={`/problem/${r.slug}`} className="sb-row__title">
                    {r.title}
                  </Link>
                ) : (
                  <span className="sb-row__title">{r.title}</span>
                )}
                <span className="sb-row__meta">
                  {r.difficulty ? `${t(r.difficulty === 'Easy' ? 'سهل' : r.difficulty === 'Medium' ? 'متوسط' : 'صعب')} · ` : ''}
                  {r.lang} · {r.runtime}
                  {r.points ? ` · ${r.points} ${t('نقطة')}` : ''}
                </span>
                <Link to={`/submissions/${r.id}`} className="btn btn--ghost btn--sm sb-row__detail">
                  التفاصيل والمراجعات
                </Link>
              </span>
              <time className="sb-row__when" dateTime={r.when}>
                {t(r.when)}
              </time>
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
