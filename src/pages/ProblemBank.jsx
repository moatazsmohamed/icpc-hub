import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import ProblemCard from '../components/ProblemCard';
import Stat from '../components/Stat';
import { difficultyAr } from '../data/mock';
import { listProblems, mySubmissions, leaderboard } from '../lib/endpoints.js';
import { problemListFromApi, problemListFromMock } from '../lib/adapters.js';
import { useResource } from '../lib/hooks.js';
import { IconSearch, IconGrid, IconCheck, IconFlame, IconTrophy, IconBolt } from '../components/Icons';
import { useT } from '../i18n/index.js';

/** بنك المسائل: كل حاجة من /api/problems — ونسبة الحل محسوبة من التسليمات الفعلية. */
async function loadBank() {
  const [list, mine, board] = await Promise.all([
    listProblems(),
    mySubmissions(100).catch(() => ({ items: [] })),
    leaderboard().catch(() => null),
  ]);
  return problemListFromApi({ list, mine, board });
}

export default function ProblemBank() {
  const t = useT();
  const navigate = useNavigate();
  const { data, source, loading, error } = useResource(loadBank, { fallback: problemListFromMock });

  const [topic, setTopic] = useState('الكل');
  const [diff, setDiff] = useState('الكل');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('default');

  const items = data?.items ?? [];
  const topics = useMemo(() => [...new Set(items.map((p) => p.topic))], [items]);
  const difficulties = ['Easy', 'Medium', 'Hard'];

  const filtered = useMemo(() => {
    let list = items.filter((p) => {
      const byTopic = topic === 'الكل' || p.topic === topic;
      const byDiff = diff === 'الكل' || p.difficulty === diff;
      const q = query.trim();
      const byQuery =
        !q ||
        p.title.includes(q) ||
        String(p.en).toLowerCase().includes(q.toLowerCase()) ||
        p.tags.some((t) => String(t).toLowerCase().includes(q.toLowerCase()));
      return byTopic && byDiff && byQuery;
    });

    if (sort === 'rate') list = [...list].sort((a, b) => b.solveRate - a.solveRate);
    if (sort === 'rate-asc') list = [...list].sort((a, b) => a.solveRate - b.solveRate);
    if (sort === 'hard') {
      const order = { Easy: 0, Medium: 1, Hard: 2 };
      list = [...list].sort((a, b) => order[b.difficulty] - order[a.difficulty]);
    }
    return list;
  }, [items, topic, diff, query, sort]);

  const stats = data?.stats ?? { solved: 0, total: 0, acceptance: 0, attempts: 0, streak: 0, rank: null };

  return (
    <AppShell title={t('بنك المسائل')} crumb="بنك المسائل">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('بنك المسائل')}</h1>
          <p className="page-sub">
            {t('{n} مسألة مصنّفة بالموضوع والمستوى — من ECPC و ICPC القاهرة وتدريبات داخلية.', { n: items.length })}
          </p>
        </div>
        <div className="page-head__actions">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            disabled={!items.length}
            onClick={() => {
              const pick = items[Math.floor(Math.random() * items.length)];
              navigate(`/problem/${pick.slug}`);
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
        </div>

        <div className="filters__row">
          <span className="filters__label">{t('الموضوع')}</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${topic === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setTopic('الكل')}
            >
              {t('الكل')} <span className="chip__count">{items.length}</span>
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
                <span className="chip__count">{items.filter((p) => p.difficulty === d).length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && !items.length && <div className="card empty">{t('جاري تحميل المسائل من الـ API…')}</div>}

      {!loading && !items.length && (
        <div className="card empty">
          {t('مفيش مسائل في البنك لسه.')}
          {error ? ` ${t('الـ API مش متاح والبيانات التجريبية فاضية.')}` : ` ${t('استورد بنك المسائل بالأمر: npm run import:problems')}`}
        </div>
      )}

      {filtered.length === 0 && items.length > 0 ? (
        <div className="card empty">{t('مفيش مسائل مطابقة للفلتر ده. جرّب تشيل فلتر أو تغيّر كلمة البحث.')}</div>
      ) : (
        <div className="problem-grid">
          {filtered.map((p) => (
            <ProblemCard key={p.slug} problem={p} />
          ))}
        </div>
      )}

      <div className="pager">
        <span>
          {t('بتشوف')} <b style={{ color: 'var(--text-dim)' }}>{filtered.length}</b> {t('من {n} مسألة', { n: items.length })}
        </span>
        <span>
          {source === 'demo'
            ? t('وضع الديمو: البيانات تجريبية لأن الـ API مش متاح')
            : t('نسب الحل محسوبة من التسليمات الحقيقية على المنصة')}
        </span>
      </div>
    </AppShell>
  );
}
