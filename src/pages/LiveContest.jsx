import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { listContests, getContest, getScoreboard, getContestFeed, myTeam } from '../lib/endpoints.js';
import { getSession } from '../lib/session.js';
import { contestFromApi, contestClock, freezeClock, minutesToClock } from '../lib/adapters.js';
import { useResource } from '../lib/hooks.js';
import { problemLinkInContest } from '../lib/contestContext.js';
import { IconClock, IconUsers, IconTrophy, IconBolt } from '../components/Icons';
import { useT, useLanguage } from '../i18n/index.js';
import { durationPhrase } from '../lib/duration.js';
import { boardState } from '../lib/boardState.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * المحاكاة الحية: التايمر من start_time/end_time الحقيقيين، والـ scoreboard من
 * /scoreboard (بيتحسب في السيرفر من التسليمات الفعلية)، والتغذية من /feed.
 * التحديث كل 10 ثواني — مفيش refresh من المستخدم.
 */
async function loadContest(slugOverride) {
  const list = await listContests();
  const items = list.items ?? [];
  if (!items.length) return null;

  const now = Date.now();
  const active = items.find(
    (c) => new Date(c.start_time).getTime() <= now && now <= new Date(c.end_time).getTime(),
  );
  const chosen =
    (slugOverride && items.find((c) => c.slug === slugOverride)) || active || items[0];

  // تفاصيل المسابقة (قايمة المسائل) أساسية، لكن فشلها لوحده مايوقعش الصفحة:
  // بنرجع لبيانات القايمة (الاسم والوقت) وأعمدة اللوحة من الـ scoreboard.
  // القايمة نفسها لو فشلت دي الحالة اللي بتظهر كخطأ — من غير تخمين.
  // فشل لوحة النتائج مش زي إنها فاضية: بنمسك الخطأ عشان الصفحة تقول السبب
  // الحقيقي بدل «سجّل الدخول» أو «مفيش تسليمات».
  let boardError = null;
  const [detail, board, feed, team] = await Promise.all([
    getContest(chosen.slug).catch(() => null),
    getScoreboard(chosen.slug).catch((err) => {
      boardError = err ?? new Error('board failed');
      return null;
    }),
    getContestFeed(chosen.slug).catch(() => null),
    // فريق المستخدم للتمييز في اللوحة — للزائر مفيش نداء أصلًا (404 متوقع)
    (getSession()?.user ? myTeam() : Promise.resolve(null)).catch(() => null),
  ]);

  const meta = detail?.contest ?? chosen;
  const contest = contestFromApi({
    detail: { ...(detail ?? {}), contest: meta, problems: detail?.problems ?? [] },
    board,
    feed,
    myTeamId: team?.team?.id ?? null,
  });
  return {
    ...contest,
    boardState: boardState({
      hasBoard: Boolean(board),
      errorStatus: boardError?.status ?? null,
      signedIn: Boolean(getSession()?.user),
    }),
  };
}

export default function LiveContest() {
  const t = useT();
  const lang = useLanguage();
  const [chosenSlug, setChosenSlug] = useState(null);
  const { data: contestList } = useResource(() => listContests().catch(() => ({ items: [] })), {
    pollMs: 60000,
  });

  const { data: contest, source, loading, error, reload } = useResource(() => loadContest(chosenSlug), {
    deps: [chosenSlug],
    pollMs: 10000,
  });

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!contest) {
    return (
      <AppShell title={t('المحاكاة الحية')} crumb="المحاكاة الحية">
        <div className="card empty">
          {loading ? (
            t('جاري تحميل المحاكاة…')
          ) : error ? (
            <>
              <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>
                {t('مش قادر أحمّل المسابقة دلوقتي. جرّب تاني بعد لحظة.')}
              </p>
              <button className="btn btn--primary btn--sm" type="button" onClick={() => reload()}>
                {t('جرّب تاني')}
              </button>
            </>
          ) : (
            t('مفيش محاكاة منشورة دلوقتي.')
          )}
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

  const freezeMinutes = Math.max(0, Math.round(contest.durationMinutes - contest.freezeAfterMinutes));
  // ساعة الحيط اللي التجميد بيبدأ فيها (بتوقيت القاهرة) بدل مدة زي «121:00».
  const freezeAt = freezeClock({ startAt: contest.startAt, freezeAfterMinutes: contest.freezeAfterMinutes });
  // «102 ساعات» / «6119 دقيقة» مش مدة مفهومة — ٤ أيام و٦ ساعات أهي.
  const duration = durationPhrase(contest.durationMinutes, lang);
  const startLabel = contestClock(contest.startAt);
  const myRow = contest.rows.find((r) => r.me);
  const first = Object.fromEntries(
    contest.problemList.filter((p) => p.first).map((p) => [p.code, p.first]),
  );

  const contestItems = contestList?.items ?? [];
  const activeSlug = chosenSlug ?? contest?.slug;

  return (
    <AppShell title={t('المحاكاة الحية')} crumb="المحاكاة الحية">
      {contestItems.length > 1 && (
        <div className="chips" role="tablist" aria-label={t('المسابقات')} style={{ marginBottom: 14 }}>
          {contestItems.map((c) => {
            const cStart = new Date(c.start_time).getTime();
            const cEnd = new Date(c.end_time).getTime();
            const label = now < cStart ? t('لسه مابدأتش') : now > cEnd ? t('خلصت') : t('جارية الآن');
            return (
              <button
                key={c.slug}
                type="button"
                role="tab"
                aria-selected={c.slug === activeSlug}
                className={`chip${c.slug === activeSlug ? ' chip--active' : ''}`}
                onClick={() => setChosenSlug(c.slug)}
              >
                {t(c.name)} <span className="chip__count">{label}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="contest-head">
        <div>
          <div className="row" style={{ gap: 8 }}>
            <span className={`badge ${notStarted ? 'badge--muted' : finished ? 'badge--muted' : 'badge--live'}`}>
              {!notStarted && !finished && <span className="dot dot--live" />}
              {notStarted ? t('لسه مابدأتش') : finished ? t('خلصت') : t('جارية الآن')}
            </span>
            <span className="badge badge--muted">{t('{n} مسائل', { n: contest.problems.length })}</span>
            {contest.teams > 0 && (
              <span className="badge badge--muted">{t('{n} فرق', { n: contest.teams })}</span>
            )}
          </div>
          <h1 className="page-title" style={{ marginTop: 10 }}>
            {t(contest.name)}
          </h1>
          <div className="contest-head__meta">
            <span>
              <IconClock width={14} height={14} /> {notStarted
                ? t('تبدأ {start} بتوقيت القاهرة · مدة {dur}', { start: t(startLabel), dur: duration })
                : t('بدأت {start} بتوقيت القاهرة · مدة {dur}', { start: t(startLabel), dur: duration })}
            </span>
            <span>
              <IconUsers width={14} height={14} /> {t('فريقك')}: {myRow?.team ?? t('من غير فريق')}
            </span>
            <span>
              <IconTrophy width={14} height={14} /> {t('المركز الحالي')}: {myRow ? `#${myRow.rank}` : '—'}
            </span>
          </div>
        </div>

        <div className="timer">
          <span className="timer__label">
            {notStarted ? t('البداية بعد') : finished ? t('المسابقة خلصت') : t('الوقت المتبقي')}
          </span>
          <span className="timer__value">
            {pad(h)}:{pad(m)}:{pad(s)}
          </span>
          <span className="timer__label">{t('من أصل {dur}', { dur: duration })}</span>
        </div>
      </div>

      <div className="card pr-cta">
        <div>
          <strong>{t('عايز جولة بتايمر من غير ما تستنى مسابقة؟')}</strong>
          <p className="pr-note">{t('محاكاة تدريبية على مسائل من البنك، بنفس ترتيب ICPC.')}</p>
        </div>
        <Link to="/practice" className="btn btn--secondary btn--sm">
          {t('ابدأ محاكاة تدريبية')}
        </Link>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <div className="card__title">{t('لوحة النتائج')}</div>
            <div className="card__hint">
              {freezeMinutes > 0
                ? t('الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · الـ scoreboard بيتجمّد في آخر {n} دقيقة', { n: freezeMinutes })
                : t('الترتيب بعدد المسائل المحلولة ثم مجموع الجزاء · مفيش تجميد في المسابقة دي')}
            </div>
          </div>
          {/* مسابقة خلصت: بادج التجميد مالوش معنى — التجميد بيحصل جوه وقت المسابقة. */}
          {!finished && (
            <span className={`badge ${contest.frozen ? 'badge--warn' : 'badge--muted'}`} style={{ marginInlineStart: 'auto' }}>
              {contest.frozen
                ? t('مجمّد')
                : freezeAt
                  ? t('يتجمّد عند {time}', { time: t(freezeAt) })
                  : t('من غير تجميد')}
            </span>
          )}
        </div>
        <div className="table-wrap">
          <table className="table scoreboard">
            <thead>
              <tr>
                <th>#</th>
                <th>{t('الفريق')}</th>
                <th>{t('محلولة')}</th>
                <th>{t('جزاء')}</th>
                {contest.problems.map((c) => (
                  <th key={c} style={{ fontFamily: 'var(--font-display)' }}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {contest.unattributed > 0 && (
                <tr>
                  <td colSpan={contest.problems.length + 4} className="scoreboard__note">
                    {t('فيه {n} تسليم على مسائل المسابقة اتعمل من بنك المسائل ومش محسوب في الترتيب — الترتيب بيحسب التسليمات اللي جوه المسابقة بس.', { n: contest.unattributed })}
                  </td>
                </tr>
              )}
              {contest.rows.length === 0 && (
                <tr>
                  <td colSpan={contest.problems.length + 4} style={{ color: 'var(--muted)', textAlign: 'center' }}>
                    {contest.boardState === 'failed'
                      ? t('مش قادر أجيب لوحة النتائج دلوقتي — جرّب تحديث الصفحة بعد شوية.')
                      : contest.boardState === 'guest'
                      ? t('سجّل الدخول عشان تشوف لوحة النتائج والترتيب.')
                      : notStarted
                        ? t('الترتيب بيظهر أول ما المسابقة تبدأ.')
                        : finished
                          ? t('مفيش تسليمات في المسابقة دي.')
                          : t('مفيش تسليمات لسه — أول حل صحيح هيظهر هنا.')}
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
                        <span className="scoreboard__team-uni">{t(r.university)}</span>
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
            <div className="card__title">{t('آخر التسليمات')}</div>
            {/* «لحظي» على مسابقة خلصت كلام غلط: مفيش تغذية بتتحدّث. */}
            {!finished && (
              <span className="badge badge--live" style={{ marginInlineStart: 'auto' }}>
                <span className="dot dot--live" />
                {t('لحظي')}
              </span>
            )}
          </div>
          <div className="card__body">
            <div className="feed">
              {contest.feed.length === 0 && (
                <div className="feed__row">
                  <span className="feed__text">
                    {!contest.feedAvailable
                      ? t('سجّل الدخول عشان تشوف التسليمات اللحظية.')
                      : finished
                        ? t('مفيش تسليمات في المسابقة دي.')
                        : t('لسه مفيش تسليمات في المحاكاة دي.')}
                  </span>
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
                    {f.kind === 'first' ? t('أول حل') : f.kind === 'ok' ? t('مقبول') : t('خطأ')}
                  </span>
                  <span className="feed__text">{t(f.text)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div className="card__title">{t('حالة المسائل')}</div>
          </div>
          <div className="card__body">
            <div className="feed">
              {contest.problemList.map((p) => {
                const body = (
                  <>
                    <span className="cell cell--solved" style={{ minWidth: 28, width: 28, height: 24, fontSize: 11 }}>
                      {p.code}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="feed__text" style={{ fontWeight: 600, color: 'var(--text)' }}>
                        {p.title}
                      </div>
                      <div className="feed__text" style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
                        {t('حلّها {a} من {b} فرق · أول حل {who}', {
                          a: p.solvedBy,
                          b: contest.teams,
                          who: p.first
                            ? t('{team} عند {time}', { team: p.first.team, time: p.first.time })
                            : finished
                              ? t('مفيش')
                              : t('لسه مفيش'),
                        })}
                      </div>
                    </div>
                  </>
                );
                // مسألة من غير slug (بيانات قديمة) تفضل نص زي ما هي.
                return p.slug ? (
                  <Link
                    key={p.code}
                    className="feed__row"
                    style={{ alignItems: 'flex-start' }}
                    to={problemLinkInContest(p.slug, contest.slug)}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="feed__row" key={p.code} style={{ alignItems: 'flex-start' }}>
                    {body}
                  </div>
                );
              })}
            </div>
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconBolt width={13} height={13} />
              {t('الأرقام دي محسوبة في السيرفر من التسليمات الفعلية، والواجهة بتحدّث نفسها كل 10 ثواني.')}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
