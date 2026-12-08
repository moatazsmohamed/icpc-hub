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
  pending: 'قيد التشغيل',
  internal_error: 'التصحيح مش متاح',
};

async function loadHistory() {
  const [mine, list] = await Promise.all([
    mySubmissions(100),
    listAllProblems().catch(() => ({ items: [] })),
  ]);
  return { mine: mine?.items ?? [], problems: list?.items ?? [] };
}

export default function Submissions() {
  const t = useT();
  const user = getSession()?.user ?? null;
  const { data, loading, error } = useResource(loadHistory, { fallback: () => ({ mine: [], problems: [] }) });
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
  const acceptance = all.length ? Math.round((accepted / all.length) * 100) : 0;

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
                ? t('{n} تسليم — {a} مقبول ({p}%)', { n: all.length, a: accepted, p: acceptance })
                : t('كل تسليم بتبعت بيظهر هنا بحالته.')}
            </p>
          </div>
        </header>

        {!user && (
          <div className="sb-note">
            <Link to="/login">{t('سجّل الدخول')}</Link> {t('عشان تشوف سجل تسليماتك.')}
          </div>
        )}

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

        {loading && <p className="sb-empty">{t('بيحمّل…')}</p>}
        {error && <p className="sb-empty sb-empty--error">{t('مش قادر أجيب سجل التسليمات دلوقتي.')}</p>}
        {!loading && !error && rows.length === 0 && (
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
