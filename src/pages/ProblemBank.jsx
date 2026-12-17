import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import ProblemCard from '../components/ProblemCard';
import Stat from '../components/Stat';
import { difficultyAr } from '../lib/uiMaps.js';
import { listAllProblems, mySubmissions, publicLeaderboard } from '../lib/endpoints.js';
import { ApiUnavailable } from '../lib/api.js';

import { problemListFromApi } from '../lib/adapters.js';
import { useResource } from '../lib/hooks.js';
import {
  activeFilterCount,
  clearFilters,
  countStatuses,
  countsBy,
  filterProblems,
  readFilters,
  writeFilters,
} from '../lib/bankFilter.js';
import { getSession } from '../lib/session.js';
import { IconSearch, IconGrid, IconCheck, IconFlame, IconTrophy, IconBolt, IconClose } from '../components/Icons';
import { useT } from '../i18n/index.js';
import { pickRandomProblem } from '../lib/randomPick.js';

/**
 * نداء واحد، وبإعادة محاولة واحدة لو الـ API وقع أو الشبكة قطعت.
 * من غير كده أول تحميل فاشل بيسيب الصفحة على أصفار وسبينر ما بيخلصش.
 */
async function fetchWithRetry(fn, delayMs = 700) {
  try {
    return await fn();
  } catch (err) {
    if (!(err instanceof ApiUnavailable)) throw err;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return fn();
  }
}

/** بنك المسائل: كل حاجة من /api/problems — ونسبة الحل محسوبة من التسليمات الفعلية. */
async function loadBank() {
  // الزائر مش مسجّل: مش بنبعت نداءات محتاجة توكن (401) من غير داعي.
  const signedIn = Boolean(getSession()?.user);
  const [list, mine, board] = await Promise.all([
    fetchWithRetry(() => listAllProblems()),
    signedIn ? mySubmissions(100).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
    publicLeaderboard().catch(() => null),
  ]);
  return problemListFromApi({ list, mine, board });
}

export default function ProblemBank() {
  const t = useT();
  const navigate = useNavigate();

  // مفيش fallback لبيانات تجريبية هنا: بنك المسائل لازم يوري الحقيقة، ولو الـ API
  // وقع بنطلع خطأ واضح بزر «حاول تاني» بدل ما نعرض مسائل ديمو كأنها حقيقية.
  const { data, source, loading, error, reload } = useResource(loadBank);


  // الفلاتر بتتقرأ من الرابط الأول (?topic=&level=&status=&q=&sort=) عشان
  // الطالب يبعت رابط الفلتر لزميله، وبعدها بتتزامن مع الرابط مع كل تغيير.
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => readFilters(searchParams));
  const { topic, difficulty: diff, status, query, sort } = filters;
  const setTopic = (value) => setFilters((f) => ({ ...f, topic: value }));
  const setDiff = (value) => setFilters((f) => ({ ...f, difficulty: value }));
  const setStatus = (value) => setFilters((f) => ({ ...f, status: value }));
  const setQuery = (value) => setFilters((f) => ({ ...f, query: value }));
  const setSort = (value) => setFilters((f) => ({ ...f, sort: value }));

  useEffect(() => {
    setSearchParams(writeFilters(filters), { replace: true });
  }, [filters, setSearchParams]);

  // تصفّح عملي: البنك بيوصل لمئات المسائل، وتصييرهم كلهم مرة واحدة تقيل
  // وبيطوّل الصفحة بلا نهاية. 24 في الصفحة، والصفحة بترجع للأولى مع أي فلتر.
  const PAGE_SIZE = 24;
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [topic, diff, status, query, sort]);

  const items = data?.items ?? [];
  const topics = useMemo(() => [...new Set(items.map((p) => p.topic))], [items]);
  const difficulties = ['Easy', 'Medium', 'Hard'];

  const filtered = useMemo(() => filterProblems(items, filters), [items, filters]);
  const diffCounts = useMemo(() => countsBy(items, 'difficulty'), [items]);
  const statusCounts = useMemo(() => countStatuses(items), [items]);
  const activeCount = activeFilterCount(filters);
  const canFilterStatus = Boolean(getSession()?.user) || items.some((p) => p.solved);

  const stats = data?.stats ?? { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null };

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const pageNumbers = useMemo(() => {
    if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
    const near = [safePage - 1, safePage, safePage + 1].filter((n) => n >= 1 && n <= pageCount);
    return [...new Set([1, pageCount, ...near])].sort((a, b) => a - b);
  }, [pageCount, safePage]);

  const goToPage = (next) => {
    const target = Math.min(Math.max(1, next), pageCount);
    setPage(target);
    const grid = document.querySelector('.problem-grid');
    if (grid) {
      const y = grid.getBoundingClientRect().top + window.scrollY - 86;
      window.scrollTo({ top: Math.max(0, y) });
    }
  };

  return (
    <AppShell title={t('بنك المسائل')} crumb="بنك المسائل">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('بنك المسائل')}</h1>
          <p className="page-sub">
            {loading && !items.length
              ? t('جاري تحميل المسائل من الـ API…')
              : t('{n} مسألة مصنّفة بالموضوع والمستوى — كلها تأليف أصلي لفريق ICPC Hub.', { n: items.length })}
          </p>
        </div>
        <div className="page-head__actions">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            disabled={!filtered.length}
            title={t('من المسائل الظاهرة بعد الفلترة، ويفضّل اللي لسه ماتحلتش')}
            onClick={() => {
              const pick = pickRandomProblem(filtered);
              if (pick) navigate(`/problem/${pick.slug}`);
            }}
          >
            <IconBolt width={15} height={15} />
            {t('مسألة عشوائية')}
          </button>
          <select
            className="select"
            style={{ width: 178, height: 33, fontSize: 12.5 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label={t('ترتيب المسائل')}
          >
            <option value="default">{t('الترتيب الافتراضي')}</option>
            <option value="rate">{t('الأعلى نسبة حل')}</option>
            <option value="rate-asc">{t('الأقل نسبة حل')}</option>
            <option value="hard">{t('الأصعب أولًا')}</option>
          </select>
        </div>
      </div>

      {/* أرقام شخصية: للزائر بتظهر أصفار مضللة، فبنخفي الصف كله */}
      {Boolean(getSession()?.user) && (
      <div className="stat-row">
        <Stat
          label={t('مسائل محلولة')}
          value={t('{a} من {b}', { a: stats.solved, b: stats.total })}
          hint={<span>{t('{n} تسليم على حسابك', { n: stats.attempts || 0 })}</span>}
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label={t('نسبة القبول')}
          value={`${stats.acceptance}%`}
          hint={<span>{t('محسوبة من تسليماتك الفعلية')}</span>}
          icon={<IconGrid width={14} height={14} />}
        />
        <Stat
          label={t('سلسلة التدريب')}
          value={t('{n} يوم', { n: stats.streak })}
          hint={<span>{t('أيام متتالية فيها حل مقبول')}</span>}
          icon={<IconFlame width={14} height={14} />}
        />
        <Stat
          label={t('ترتيبك')}
          value={stats.rank ? `#${stats.rank}` : '—'}
          hint={
            stats.rankTotal ? (
              <span>
                {t('من')} <b>{stats.rankTotal}</b> {t('طالب')}
              </span>
            ) : (
              <span>{t('بيظهر بعد أول حل')}</span>
            )
          }
          icon={<IconTrophy width={14} height={14} />}
        />
      </div>
      )}

      <div className="filters">
        <div className="filters__row">
          <div className="search">
            <span className="search__icon">
              <IconSearch width={16} height={16} />
            </span>
            <input
              className="input"
              placeholder={t('ابحث بعنوان المسألة أو التاج…')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <span className="filters__label" style={{ marginInlineStart: 'auto' }}>
            {t('{n} مسألة', { n: filtered.length })}
          </span>
          {activeCount > 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setFilters(clearFilters())}
            >
              <IconClose width={14} height={14} />
              {t('امسح الفلاتر ({n})', { n: activeCount })}
            </button>
          )}
        </div>

        <div className="filters__row">
          <span className="filters__label">{t('الموضوع')}</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${topic === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setTopic('الكل')}
            >
              {t('الكل')} <span className="chip__count">{data?.total ?? items.length}</span>
            </button>
            {topics.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${topic === t ? 'chip--active' : ''}`}
                onClick={() => setTopic(t)}
              >
                {t}
                <span className="chip__count">{items.filter((p) => p.topic === t).length}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="filters__row">
          <span className="filters__label">{t('المستوى')}</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${diff === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setDiff('الكل')}
            >
              {t('الكل')}
            </button>
            {difficulties.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${diff === d ? 'chip--active' : ''}`}
                onClick={() => setDiff(d)}
              >
                {t(difficultyAr[d])}
                <span className="chip__count">{diffCounts[d] ?? 0}</span>
              </button>
            ))}
          </div>
        </div>

        {canFilterStatus && (
          <div className="filters__row">
            <span className="filters__label">{t('حالة الحل')}</span>
            <div className="chips">
              <button
                type="button"
                className={`chip ${status === 'all' ? 'chip--active' : ''}`}
                onClick={() => setStatus('all')}
              >
                {t('الكل')} <span className="chip__count">{statusCounts.all}</span>
              </button>
              <button
                type="button"
                className={`chip ${status === 'solved' ? 'chip--active' : ''}`}
                onClick={() => setStatus('solved')}
              >
                {t('محلولة')} <span className="chip__count">{statusCounts.solved}</span>
              </button>
              <button
                type="button"
                className={`chip ${status === 'unsolved' ? 'chip--active' : ''}`}
                onClick={() => setStatus('unsolved')}
              >
                {t('مش محلولة')} <span className="chip__count">{statusCounts.unsolved}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {loading && !items.length && (
        <>
          <div className="problem-grid" aria-busy="true" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="skel-card" key={i}>
                <span className="skel-bar skel-bar--short" />
                <span className="skel-bar skel-bar--title" />
                <span className="skel-bar" style={{ width: '78%' }} />
                <span className="skel-bar skel-bar--short" />
              </div>
            ))}
          </div>
          <p className="muted" role="status" style={{ margin: 0, fontSize: 13 }}>
            {t('جاري تحميل المسائل من الـ API…')}
          </p>
        </>
      )}

      {!loading && !items.length && error && (
        <div className="card empty">
          {t('معرفناش نحمّل المسائل من الـ API. اتأكد من الاتصال وجرّب تاني.')}{' '}
          <button className="btn btn--secondary btn--sm" type="button" onClick={() => reload()}>
            {t('حاول تاني')}
          </button>
        </div>
      )}

      {!loading && !items.length && !error && (
        <div className="card empty">
          {t('مفيش مسائل في البنك لسه.')}
          {` ${t('استورد بنك المسائل بالأمر: npm run import:problems')}`}
        </div>
      )}

      {filtered.length === 0 && items.length > 0 ? (
        <div className="card empty">{t('مفيش مسائل مطابقة للفلتر ده. جرّب تشيل فلتر أو تغيّر كلمة البحث.')}</div>
      ) : (
        <div className="problem-grid">
          {visible.map((p) => (
            <ProblemCard key={p.slug} problem={p} />
          ))}
        </div>
      )}

      <div className="pager">
        <span>
          {t('بتشوف')}{' '}
          <b style={{ color: 'var(--text-dim)' }}>
            {filtered.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(safePage * PAGE_SIZE, filtered.length)}
          </b>{' '}
          {t('من {n} مسألة', { n: items.length })}
        </span>
        {pageCount > 1 && (
          <nav className="pager__pages" aria-label={t('صفحات المسائل')}>
            <button type="button" className="pager__page" disabled={safePage <= 1} onClick={() => goToPage(safePage - 1)}>
              {t('السابق')}
            </button>
            {pageNumbers.map((n, i) =>
              n === pageNumbers[i - 1] + 1 || i === 0 ? (
                <button
                  key={n}
                  type="button"
                  className={`pager__page${n === safePage ? ' pager__page--active' : ''}`}
                  aria-current={n === safePage ? 'page' : undefined}
                  onClick={() => goToPage(n)}
                >
                  {n}
                </button>
              ) : (
                <span key={`gap-${n}`} aria-hidden="true" style={{ color: 'var(--muted-2)', alignSelf: 'center' }}>
                  …
                </span>
              ),
            )}
            <button type="button" className="pager__page" disabled={safePage >= pageCount} onClick={() => goToPage(safePage + 1)}>
              {t('التالي')}
            </button>
          </nav>
        )}
        <span>{t('نسب الحل محسوبة من التسليمات الحقيقية على المنصة')}</span>
      </div>
    </AppShell>
  );
}
