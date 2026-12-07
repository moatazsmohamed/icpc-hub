import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { contest, scoreboard, contestFeed, problems } from '../data/mock';
import { IconClock, IconUsers, IconTrophy, IconBolt } from '../components/Icons';

const pad = (n) => String(n).padStart(2, '0');

/** أول فريق حل كل مسألة — بيتحدد من بيانات الـ scoreboard نفسها */
function firstSolvers(rows) {
  const first = {};
  rows.forEach((r) => {
    Object.entries(r.cells).forEach(([code, c]) => {
      if (c.status !== 'solved') return;
      if (!first[code] || c.time < first[code].time) first[code] = { time: c.time, team: r.team };
    });
  });
  return first;
}

export default function LiveContest() {
  const total = contest.durationMinutes * 60;
  const [left, setLeft] = useState(total - contest.elapsedMinutes * 60);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, []);

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;

  const first = firstSolvers(scoreboard);
  const problemInfo = contest.problemIds.map((pid, i) => {
    const p = problems.find((x) => x.id === pid);
    const code = contest.problems[i];
    const solvedBy = scoreboard.filter((r) => r.cells[code]?.status === 'solved').length;
    return { code, title: p?.title, solvedBy, first: first[code] };
  });

  return (
    <AppShell title="المحاكاة الحية" crumb="المحاكاة الحية">
      <div className="contest-head">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className="badge badge--live">
              <span className="dot dot--live" />
              جارية الآن
            </span>
            <span className="badge badge--muted">5 مسائل</span>
            <span className="badge badge--muted">{contest.teams} فرق</span>
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            {contest.name}
          </h1>
          <div className="contest-head__meta">
            <span>
              <IconClock width={14} height={14} /> بدأت {contest.startAt} · مدة {contest.durationMinutes / 60} ساعات
            </span>
            <span>
              <IconUsers width={14} height={14} /> فريقك: Ain Shams Falcons
            </span>
            <span>
              <IconTrophy width={14} height={14} /> المركز الحالي: #3
            </span>
          </div>
        </div>

        <div className="timer">
          <span className="timer__label">الوقت المتبقي</span>
          <span className="timer__value">
            {pad(h)}:{pad(m)}:{pad(s)}
          </span>
          <span className="timer__label">من {contest.durationMinutes} دقيقة</span>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <div className="card__title">لوحة النتائج</div>
            <div className="card__hint">
              الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · الـ scoreboard بيتجمّد في آخر 20 دقيقة
            </div>
          </div>
          <span className="badge badge--warn" style={{ marginInlineStart: 'auto' }}>
            مجمّد عند 04:40:00
          </span>
        </div>
        <div className="table-wrap">
          <table className="table scoreboard">
            <thead>
              <tr>
                <th>#</th>
                <th>الفريق</th>
                <th>محلولة</th>
                <th>جزاء</th>
                {contest.problems.map((c) => (
                  <th key={c} style={{ fontFamily: 'var(--font-display)' }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scoreboard.map((r) => (
                <tr key={r.team} className={r.me ? 'scoreboard__me' : ''}>
                  <td className={`scoreboard__rank ${r.rank <= 3 ? 'scoreboard__rank--top' : ''}`}>
                    {r.rank}
                  </td>
                  <td>
                    <span className="scoreboard__team">
                      <span className="avatar avatar--sm">{r.team.slice(0, 2)}</span>
                      <span>
                        <span className="scoreboard__team-name">{r.team}</span>
                        <span className="scoreboard__team-uni">{r.university}</span>
                      </span>
                    </span>
                  </td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--text)' }}>
                    {r.solved}
                  </td>
                  <td className="num" style={{ color: 'var(--muted)' }}>
                    {r.penalty}
                  </td>
                  {contest.problems.map((c) => {
                    const cell = r.cells[c];
                    if (!cell) return (
                      <td key={c}>
                        <span className="cell">—</span>
                      </td>
                    );
                    const isFirst = cell.status === 'solved' && first[c]?.team === r.team;
                    const cls =
                      cell.status === 'solved'
                        ? isFirst
                          ? 'cell cell--first'
                          : 'cell cell--solved'
                        : 'cell cell--tried';
                    return (
                      <td key={c}>
                        <span className={cls}>
                          {cell.status === 'solved' ? cell.time : `−${cell.attempts}`}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div className="card__title">آخر التسليمات</div>
            <span className="badge badge--live" style={{ marginInlineStart: 'auto' }}>
              <span className="dot dot--live" />
              لحظي
            </span>
          </div>
          <div className="card__body">
            <div className="feed">
              {contestFeed.map((f) => (
                <div className="feed__row" key={f.time + f.text}>
                  <span className="feed__time">{f.time}</span>
                  <span
                    className={`badge ${
                      f.kind === 'first' ? 'badge--easy' : f.kind === 'ok' ? 'badge--muted' : 'badge--danger'
                    }`}
                  >
                    {f.kind === 'first' ? 'أول حل' : f.kind === 'ok' ? 'مقبول' : 'خطأ'}
                  </span>
                  <span className="feed__text">{f.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div className="card__title">حالة المسائل</div>
          </div>
          <div className="card__body">
            <div className="feed">
              {problemInfo.map((p) => (
                <div className="feed__row" key={p.code} style={{ alignItems: 'flex-start' }}>
                  <span
                    className="cell cell--solved"
                    style={{ minWidth: 28, width: 28, height: 24, fontSize: 11 }}
                  >
                    {p.code}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="feed__text" style={{ fontWeight: 600, color: 'var(--text)' }}>
                      {p.title}
                    </div>
                    <div className="feed__text" style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
                      حلّها {p.solvedBy} من {contest.teams} فرق · أول حل{' '}
                      {p.first ? `${p.first.team} عند ${p.first.time}` : 'لسه مفيش'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconBolt width={13} height={13} />
              التصحيح هنا تجريبي — الـ judge الفعلي (Piston) بيتبني في المرحلة الخامسة.
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
