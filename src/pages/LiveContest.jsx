import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { listContests, getContest, getScoreboard, getContestFeed, myTeam } from '../lib/endpoints.js';
import { contestFromApi, contestFromMock, minutesToClock } from '../lib/adapters.js';
import { useResource } from '../lib/hooks.js';
import { IconClock, IconUsers, IconTrophy, IconBolt } from '../components/Icons';

const pad = (n) => String(n).padStart(2, '0');

/**
 * المحاكاة الحية: التايمر من start_time/end_time الحقيقيين، والـ scoreboard من
 * /scoreboard (بيتحسب في السيرفر من التسليمات الفعلية)، والتغذية من /feed.
 * التحديث كل 10 ثواني — مفيش refresh من المستخدم.
 */
async function loadContest() {
  const list = await listContests();
  const items = list.items ?? [];
  if (!items.length) return null;

  const now = Date.now();
  const active = items.find(
    (c) => new Date(c.start_time).getTime() <= now && now <= new Date(c.end_time).getTime(),
  );
  const chosen = active ?? items[0];

  const [detail, board, feed, team] = await Promise.all([
    getContest(chosen.slug),
    getScoreboard(chosen.slug),
    getContestFeed(chosen.slug),
    myTeam().catch(() => null),
  ]);

  return contestFromApi({ detail, board, feed, myTeamId: team?.team?.id ?? null });
}

export default function LiveContest() {
  const { data: contest, source, loading, error } = useResource(loadContest, {
    fallback: contestFromMock,
    pollMs: 10000,
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!contest) {
    return (
      <AppShell title="المحاكاة الحية" crumb="المحاكاة الحية">
        <div className="card empty">
          {loading
            ? 'جاري تحميل المحاكاة…'
            : error
              ? `مفيش محاكاة متاحة: ${error.message}`
              : 'مفيش محاكاة منشورة دلوقتي. اعمل واحدة من لوحة المدرب أو شغّل seed المحاكاة.'}
        </div>
      </AppShell>
    );
  }

  const startMs = new Date(contest.startAt).getTime();
  const endMs = new Date(contest.endAt).getTime();
  const notStarted = now < startMs;
  const finished = now >= endMs;
  const left = Math.max(0, Math.floor(((notStarted ? startMs : endMs) - now) / 1000));

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;

  const startLabel = `${pad(new Date(contest.startAt).getHours())}:${pad(new Date(contest.startAt).getMinutes())}`;
  const myRow = contest.rows.find((r) => r.me);
  const first = Object.fromEntries(
    contest.problemList.filter((p) => p.first).map((p) => [p.code, p.first]),
  );

  return (
    <AppShell title="المحاكاة الحية" crumb="المحاكاة الحية">
      <div className="contest-head">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className={`badge ${notStarted ? 'badge--muted' : finished ? 'badge--muted' : 'badge--live'}`}>
              {!notStarted && !finished && <span className="dot dot--live" />}
              {notStarted ? 'لسه مابدأتش' : finished ? 'خلصت' : 'جارية الآن'}
            </span>
            <span className="badge badge--muted">{contest.problems.length} مسائل</span>
            <span className="badge badge--muted">{contest.teams} فرق</span>
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            {contest.name}
          </h1>
          <div className="contest-head__meta">
            <span>
              <IconClock width={14} height={14} /> بدأت {startLabel} · مدة {Math.round(contest.durationMinutes / 60)} ساعات
            </span>
            <span>
              <IconUsers width={14} height={14} /> فريقك: {myRow?.team ?? 'من غير فريق'}
            </span>
            <span>
              <IconTrophy width={14} height={14} /> المركز الحالي: {myRow ? `#${myRow.rank}` : '—'}
            </span>
          </div>
        </div>

        <div className="timer">
          <span className="timer__label">{notStarted ? 'البداية بعد' : 'الوقت المتبقي'}</span>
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
              الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · الـ scoreboard بيتجمّد في آخر{' '}
              {Math.round((contest.durationMinutes - contest.freezeAfterMinutes) / 1)} دقيقة
            </div>
          </div>
          <span className={`badge ${contest.frozen ? 'badge--warn' : 'badge--muted'}`} style={{ marginInlineStart: 'auto' }}>
            {contest.frozen ? 'مجمّد' : `يتجمّد عند ${minutesToClock(contest.freezeAfterMinutes)}`}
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
              {contest.rows.length === 0 && (
                <tr>
                  <td colSpan={contest.problems.length + 4} style={{ color: 'var(--muted)', textAlign: 'center' }}>
                    مفيش فرق مسجّلة في المحاكاة دي لسه — أول تسليم هيظهر هنا.
                  </td>
                </tr>
              )}
              {contest.rows.map((r) => (
                <tr key={r.team} className={r.me ? 'scoreboard__me' : ''}>
                  <td className={`scoreboard__rank ${r.rank <= 3 ? 'scoreboard__rank--top' : ''}`}>{r.rank}</td>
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
                    if (!cell) {
                      return (
                        <td key={c}>
                          <span className="cell">—</span>
                        </td>
                      );
                    }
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
            <span className={`badge ${source === 'demo' ? 'badge--muted' : 'badge--live'}`} style={{ marginInlineStart: 'auto' }}>
              {source === 'demo' ? 'بيانات تجريبية' : <><span className="dot dot--live" />لحظي</>}
            </span>
          </div>
          <div className="card__body">
            <div className="feed">
              {contest.feed.length === 0 && (
                <div className="feed__row">
                  <span className="feed__text">لسه مفيش تسليمات في المحاكاة دي.</span>
                </div>
              )}
              {contest.feed.map((f, index) => (
                <div className="feed__row" key={`${f.time}-${index}`}>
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
              {contest.problemList.map((p) => (
                <div className="feed__row" key={p.code} style={{ alignItems: 'flex-start' }}>
                  <span className="cell cell--solved" style={{ minWidth: 28, width: 28, height: 24, fontSize: 11 }}>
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
              {source === 'demo'
                ? 'وضع الديمو: الأرقام تجريبية لأن الـ API مش متاح.'
                : 'الأرقام دي محسوبة في السيرفر من التسليمات الفعلية، والواجهة بتحدّث نفسها كل 10 ثواني.'}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
