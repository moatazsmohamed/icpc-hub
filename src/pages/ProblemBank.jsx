import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import ProblemCard from '../components/ProblemCard';
import Stat from '../components/Stat';
import { problems, topics, difficulties, difficultyAr, currentUser } from '../data/mock';
import { IconSearch, IconGrid, IconCheck, IconFlame, IconTrophy, IconBolt } from '../components/Icons';

export default function ProblemBank() {
  const navigate = useNavigate();
  const [topic, setTopic] = useState('الكل');
  const [diff, setDiff] = useState('الكل');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('default');

  const filtered = useMemo(() => {
    let list = problems.filter((p) => {
      const byTopic = topic === 'الكل' || p.topic === topic;
      const byDiff = diff === 'الكل' || p.difficulty === diff;
      const q = query.trim();
      const byQuery =
        !q ||
        p.title.includes(q) ||
        p.en.toLowerCase().includes(q.toLowerCase()) ||
        p.tags.some((t) => t.toLowerCase().includes(q.toLowerCase()));
      return byTopic && byDiff && byQuery;
    });

    if (sort === 'rate') list = [...list].sort((a, b) => b.solveRate - a.solveRate);
    if (sort === 'rate-asc') list = [...list].sort((a, b) => a.solveRate - b.solveRate);
    if (sort === 'hard') {
      const order = { Easy: 0, Medium: 1, Hard: 2 };
      list = [...list].sort((a, b) => order[b.difficulty] - order[a.difficulty]);
    }
    return list;
  }, [topic, diff, query, sort]);

  const solvedCount = problems.filter((p) => p.solved).length;

  return (
    <AppShell title="بنك المسائل" crumb="بنك المسائل">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">بنك المسائل</h1>
          <p className="page-sub">
            20 مسألة مصنّفة بالموضوع والمستوى — من ECPC و ICPC القاهرة وتدريبات داخلية.
          </p>
        </div>
        <div className="page-head__actions">
          <button
            className="btn btn--secondary btn--sm"
            type="button"
            onClick={() => {
              const pick = problems[Math.floor(Math.random() * problems.length)];
              navigate(`/problem/${pick.id}`);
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
          value={`${solvedCount} من ${problems.length}`}
          hint={<span>آخر مسألة كانت <b>اليوم</b></span>}
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label="نسبة القبول"
          value={`${currentUser.acceptance}%`}
          hint={<span>أعلى من متوسط المنصة <b>+11%</b></span>}
          icon={<IconGrid width={14} height={14} />}
        />
        <Stat
          label="سلسلة التدريب"
          value={`${currentUser.streak} يوم`}
          hint={<span>أطول سلسلة ليك <b>18 يوم</b></span>}
          icon={<IconFlame width={14} height={14} />}
        />
        <Stat
          label="ترتيبك"
          value={`#${currentUser.rank}`}
          hint={<span>من <b>{currentUser.rankTotal}</b> طالب</span>}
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
              الكل <span className="chip__count">{problems.length}</span>
            </button>
            {topics.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${topic === t ? 'chip--active' : ''}`}
                onClick={() => setTopic(t)}
              >
                {t}
                <span className="chip__count">{problems.filter((p) => p.topic === t).length}</span>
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
                <span className="chip__count">{problems.filter((p) => p.difficulty === d).length}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty">مفيش مسائل مطابقة للفلتر ده. جرّب تشيل فلتر أو تغيّر كلمة البحث.</div>
      ) : (
        <div className="problem-grid">
          {filtered.map((p) => (
            <ProblemCard key={p.id} problem={p} />
          ))}
        </div>
      )}

      <div className="pager">
        <span>
          بتشوف <b style={{ color: 'var(--text-dim)' }}>{filtered.length}</b> من {problems.length} مسألة
        </span>
        <span>البنك هيكبر لـ 60 مسألة قبل الهاكاثون</span>
      </div>
    </AppShell>
  );
}
