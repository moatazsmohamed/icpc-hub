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
    <AppShell title="بنك المسائل" crumb="بنك المسائل">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">بنك المسائل</h1>
          <p className="page-sub">
            {items.length} مسألة مصنّفة بالموضوع والمستوى — من ECPC و ICPC القاهرة وتدريبات داخلية.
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
            مسألة عشوائية
          </button>
          <select
            className="select"
            style={{ width: 178, height: 33, fontSize: 12.5 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="ترتيب المسائل"
          >
            <option value="default">الترتيب الافتراضي</option>
            <option value="rate">الأعلى نسبة حل</option>
            <option value="rate-asc">الأقل نسبة حل</option>
            <option value="hard">الأصعب أولًا</option>
          </select>
        </div>
      </div>

      <div className="stat-row">
        <Stat
          label="مسائل محلولة"
          value={`${stats.solved} من ${stats.total}`}
          hint={<span>{stats.attempts || 0} تسليم على حسابك</span>}
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label="نسبة القبول"
          value={`${stats.acceptance}%`}
          hint={<span>محسوبة من تسليماتك الفعلية</span>}
          icon={<IconGrid width={14} height={14} />}
        />
        <Stat
          label="سلسلة التدريب"
          value={`${stats.streak} يوم`}
          hint={<span>أيام متتالية فيها حل مقبول</span>}
          icon={<IconFlame width={14} height={14} />}
        />
        <Stat
          label="ترتيبك"
          value={stats.rank ? `#${stats.rank}` : '—'}
          hint={
            stats.rankTotal ? (
              <span>
                من <b>{stats.rankTotal}</b> طالب
              </span>
            ) : (
              <span>بيظهر بعد أول حل</span>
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
              placeholder="ابحث بعنوان المسألة أو التاج…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <span className="filters__label" style={{ marginInlineStart: 'auto' }}>
            {filtered.length} مسألة
          </span>
        </div>

        <div className="filters__row">
          <span className="filters__label">الموضوع</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${topic === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setTopic('الكل')}
            >
              الكل <span className="chip__count">{items.length}</span>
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
          <span className="filters__label">المستوى</span>
          <div className="chips">
            <button
              type="button"
              className={`chip ${diff === 'الكل' ? 'chip--active' : ''}`}
              onClick={() => setDiff('الكل')}
            >
              الكل
            </button>
            {difficulties.map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${diff === d ? 'chip--active' : ''}`}
                onClick={() => setDiff(d)}
              >
                {difficultyAr[d]}
                <span className="chip__count">{items.filter((p) => p.difficulty === d).length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && !items.length && <div className="card empty">جاري تحميل المسائل من الـ API…</div>}

      {!loading && !items.length && (
        <div className="card empty">
          مفيش مسائل في البنك لسه.
          {error ? ' الـ API مش متاح والبيانات التجريبية فاضية.' : ' استورد بنك المسائل بالأمر: npm run import:problems'}
        </div>
      )}

      {filtered.length === 0 && items.length > 0 ? (
        <div className="card empty">مفيش مسائل مطابقة للفلتر ده. جرّب تشيل فلتر أو تغيّر كلمة البحث.</div>
      ) : (
        <div className="problem-grid">
          {filtered.map((p) => (
            <ProblemCard key={p.slug} problem={p} />
          ))}
        </div>
      )}

      <div className="pager">
        <span>
          بتشوف <b style={{ color: 'var(--text-dim)' }}>{filtered.length}</b> من {items.length} مسألة
        </span>
        <span>
          {source === 'demo'
            ? 'وضع الديمو: البيانات تجريبية لأن الـ API مش متاح'
            : 'نسب الحل محسوبة من التسليمات الحقيقية على المنصة'}
        </span>
      </div>
    </AppShell>
  );
}
