import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import DifficultyBadge from '../components/DifficultyBadge';
import DeleteAccount from '../components/DeleteAccount';
import { verdictStyle } from '../lib/uiMaps.js';
import { profileFromApi, whenLabel } from '../lib/adapters.js';
import {
  me,
  mySubmissions,
  listAllProblems,
  leaderboard,
  myTeam,
  communityAnnouncements,
  listContests,
  requestCoachRole,
  resendConfirmation,
} from '../lib/endpoints.js';
import { markCoachPending } from '../lib/coachPending.js';
import { currentUser } from '../lib/session.js';

import { useResource } from '../lib/hooks.js';
import {
  IconStar,
  IconFlame,
  IconBolt,
  IconTarget,
  IconCheck,
  IconTrophy,
  IconClock,
  IconUsers,
} from '../components/Icons';
import { useT } from '../i18n/index.js';
import { listState } from '../lib/listState.js';

const iconMap = { star: IconStar, flame: IconFlame, bolt: IconBolt, target: IconTarget };

const dayColor = (v) => {
  const map = [
    'rgba(var(--tint),0.05)',
    'rgba(34,211,174,0.16)',
    'rgba(34,211,174,0.32)',
    'rgba(34,211,174,0.5)',
    'rgba(34,211,174,0.72)',
    'rgba(34,211,174,0.95)',
  ];
  return map[v] || map[0];
};

/** الملف الشخصي: بروفايل المستخدم + تسليماته + ترتيبه، كله من الـ API. */
async function loadProfile() {
  // زائر: مفيش طلبات أصلًا — البوابة بتترسم فورًا من غير 401 في الكونسول
  if (!currentUser()) return null;
  const [profile, mine, list, board, team, announcements, contests] = await Promise.all([
    me(),
    mySubmissions(100),
    listAllProblems(),
    leaderboard().catch(() => null),
    myTeam().catch(() => null),
    // فشل الطلب بيتسجّل: «مفيش إعلانات» جملة عن المنصة، مش عن الشبكة.
    communityAnnouncements({ limit: 3 }).catch(() => null),
    listContests().catch(() => null),
  ]);
  return {
    ...profileFromApi({ profile: profile.user, mine, list, board, team }),
    // الإيميل وحالته من نفس نداء /me — الحساب شغال عادي في الحالتين.
    email: profile.user?.email ?? null,
    email_confirmed: profile.email_confirmed !== false,
    announcements: announcements?.items ?? [],
    contests: (contests?.items ?? []).slice(0, 3),
    announcementsFailed: announcements === null,
    contestsFailed: contests === null,
  };
}

export default function Profile() {
  const t = useT();
  const { data, loading, error } = useResource(loadProfile);
  const [coachReq, setCoachReq] = useState({ busy: false, done: false, error: null });
  // حالة تأكيد الإيميل: الحساب شغال عادي، والتأكيد بيظهر كبادج بس.
  const [emailState, setEmailState] = useState({ busy: false, note: '', error: '', cooldown: 0 });
  // العدّاد التنازلي لزرار إعادة الإرسال (60 ثانية).
  useEffect(() => {
    if (emailState.cooldown <= 0) return undefined;
    const id = setInterval(() => {
      setEmailState((prev) => ({ ...prev, cooldown: Math.max(0, prev.cooldown - 1) }));
    }, 1000);
    return () => clearInterval(id);
  }, [emailState.cooldown]);

  const sessionUser = currentUser();
  const emailAddr = data?.email ?? sessionUser?.email ?? '';
  // الحساب شغال عادي سواء الإيميل متأكد أو لأ — ده بادج مش حاجز.
  const emailConfirmed = data?.email_confirmed !== false;

  // زائر: رسالة دخول واضحة بدل خطأ توكن خام
  if (!sessionUser) {
    return (
      <AppShell title={t('ملفي الشخصي')} crumb="ملفي الشخصي">
        <div className="card empty">
          <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>{t('ملفك الشخصي وتقدمك بيظهر بعد تسجيل الدخول.')}</p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  // إعادة إرسال رسالة التأكيد: cooldown 60 ثانية، ورسالة واضحة لو فشلت.
  const resendConfirmEmail = async () => {
    if (emailState.busy || emailState.cooldown > 0) return;
    setEmailState((prev) => ({ ...prev, busy: true, note: '', error: '' }));
    try {
      await resendConfirmation(emailAddr);
      setEmailState({
        busy: false,
        note: 'بعتنالك رسالة تأكيد جديدة. بص على البريد (وكمان الـspam).',
        error: '',
        cooldown: 60,
      });
    } catch (err) {
      setEmailState({
        busy: false,
        note: '',
        error: err?.message || 'مش قادر أبعت الرسالة دلوقتي. جرّب تاني بعد شوية أو كلّم الأدمن.',
        cooldown: 0,
      });
    }
  };

  const submitCoachRequest = async () => {
    if (coachReq.busy || coachReq.done) return;
    setCoachReq({ busy: true, done: false, error: null });
    try {
      await requestCoachRole();
      // التنبيه في التنقّل يظهر فورًا بدل ما الطالب يستنى إعادة تحميل.
      markCoachPending(true);
      setCoachReq({ busy: false, done: true, error: null });
    } catch (err) {
      setCoachReq({ busy: false, done: false, error: err?.message || t('مش قادر أبعت الطلب دلوقتي') });
    }
  };

  if (!data) {
    return (
      <AppShell title={t('ملفي الشخصي')} crumb="ملفي الشخصي">
        <div className="card empty">
          {loading ? t('جاري تحميل الملف الشخصي…') : t(error?.message) || t('مش قادر أجيب بيانات الحساب')}
        </div>
      </AppShell>
    );
  }

  const {
    user,
    stats,
    topicProgress,
    activityGrid,
    achievements,
    weeklyPlan,
    recentSubmissions,
    solvedProblems,
    announcements = [],
    contests = [],
    announcementsFailed = false,
    contestsFailed = false,
  } = data;
  const totalActive = activityGrid.flat().filter((v) => v > 0).length;
  const doneGoals = weeklyPlan.filter((w) => w.value >= 100).length;

  return (
    <AppShell title={t('ملفي الشخصي')} crumb="ملفي الشخصي">
      <div className="profile-head">
        <span className="avatar avatar--lg">{user.initials}</span>
        <div>
          <div className="row" style={{ gap: 10 }}>
            <h1 className="profile-head__name">{user.name}</h1>
            <span className="badge badge--live">{t(user.role)}</span>
          </div>
          <div className="profile-head__meta">
            <span>{t(user.university)}</span>
            {user.faculty && (
              <>
                <span>·</span>
                <span>{t(user.faculty)}</span>
              </>
            )}
            <span>·</span>
            <span className="row" style={{ gap: 6 }}>
              <IconUsers width={13} height={13} />
              {t(user.team)}
            </span>
            <span>·</span>
            <span>{t('انضم')} {t(user.joined)}</span>
          </div>
        </div>

        <div className="profile-head__stats">
          <div className="profile-head__stat">
            <b className="num">{stats.solved}</b>
            <span>{t('مسألة محلولة')}</span>
          </div>
          <div className="profile-head__stat">
            <b className="num">{stats.rank ? `#${stats.rank}` : '—'}</b>
            <span>{t('الترتيب العام')}</span>
          </div>
          <div className="profile-head__stat">
            <b className="num">{stats.streak}</b>
            <span>{t('يوم متواصل')}</span>
          </div>
        </div>
      </div>

      <div className="stat-row">
        <Stat
          label={t('نسبة القبول')}
          value={`${stats.acceptance}%`}
          hint={
            <span>
              {stats.acceptanceWindow?.truncated ? (
                <>
                  {t('من آخر')} <b>{stats.acceptanceWindow.shown}</b> {t('محاولة')} {t('من إجمالي')}{' '}
                  <b>{stats.acceptanceWindow.total}</b>
                </>
              ) : (
                <>
                  {t('من')} <b>{stats.attempts}</b> {t('محاولة')}
                </>
              )}
            </span>
          }
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label={t('مسائل هذا الأسبوع')}
          value={String(stats.weekSolved)}
          hint={<span>{t('آخر 7 أيام')}</span>}
          icon={<IconFlame width={14} height={14} />}
        />
        <Stat
          label={t('نقاط المنصة')}
          value={Number(stats.points || 0).toLocaleString('en-US')}
          hint={<span>{t('مجموع نقاط التسليمات المقبولة')}</span>}
          icon={<IconTrophy width={14} height={14} />}
        />
        <Stat
          label={t('متوسط زمن التنفيذ')}
          value={Number.isFinite(stats.avgRuntime) ? `${stats.avgRuntime}ms` : '—'}
          hint={<span>{t('متوسط التسليمات المقبولة')}</span>}
          icon={<IconClock width={14} height={14} />}
        />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('آخر الإعلانات')}</div>
              <div className="card__hint">{t('من مدربين المنصة والأدمن')}</div>
            </div>
            <Link to="/community" className="card__link" style={{ marginInlineStart: 'auto' }}>
              {t('المجتمع')}
            </Link>
          </div>
          <div className="card__body">
            {listState({ failed: announcementsFailed, count: announcements.length }) === 'failed' && (
              <div className="hint__text" role="status">
                {t('مش قادر أجيب الإعلانات دلوقتي. جرّب تحديث الصفحة بعد شوية.')}
              </div>
            )}
            {listState({ failed: announcementsFailed, count: announcements.length }) === 'empty' && (
              <div className="hint__text">{t('لسه مفيش إعلانات.')}</div>
            )}
            {announcements.map((a) => (
              <div key={a.id} style={{ paddingBlock: 8, borderBottom: '1px solid rgba(var(--tint),0.05)' }}>
                {a.title && <div style={{ fontWeight: 700, fontSize: 13.5 }}>{a.title}</div>}
                <div className="hint__text" dir="auto">{a.body}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('مسابقات منشورة')}</div>
              <div className="card__hint">{t('الأقرب في الوقت')}</div>
            </div>
            <Link to="/contest" className="card__link" style={{ marginInlineStart: 'auto' }}>
              {t('المحاكاة الحية')}
            </Link>
          </div>
          <div className="card__body">
            {listState({ failed: contestsFailed, count: contests.length }) === 'failed' && (
              <div className="hint__text" role="status">
                {t('مش قادر أجيب المسابقات دلوقتي. جرّب تحديث الصفحة بعد شوية.')}
              </div>
            )}
            {listState({ failed: contestsFailed, count: contests.length }) === 'empty' && (
              <div className="hint__text">{t('لسه مفيش مسابقات منشورة.')}</div>
            )}
            {contests.map((c) => (
              <div key={c.id} style={{ paddingBlock: 8, borderBottom: '1px solid rgba(var(--tint),0.05)' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t(c.name)}</div>
                <div className="hint__text">
                  {t('تبدأ')} {t(whenLabel(c.start_time))} · {t('تنتهي')} {t(whenLabel(c.end_time))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <div className="card__title">{t('تأكيد الإيميل')}</div>
            <div className="card__hint">
              {emailConfirmed
                ? t('إيميلك متأكد. مفيش حاجة مطلوبة منك.')
                : t('حسابك شغال عادي بالإيميل ده — التأكيد اختياري، وبيظهر كبادج بس.')}
            </div>
          </div>
        </div>
        <div className="card__body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="num" dir="ltr" style={{ fontSize: 13.5 }}>{emailAddr || '—'}</span>
            {emailConfirmed ? (
              <span className="badge badge--ok">{t('متأكد')}</span>
            ) : (
              <span className="badge badge--warn">{t('غير مؤكد')}</span>
            )}
          </div>
          {!emailConfirmed && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={resendConfirmEmail}
                disabled={emailState.busy || emailState.cooldown > 0}
              >
                {emailState.busy
                  ? t('بيتبعت…')
                  : emailState.cooldown > 0
                    ? t('ابعت تاني بعد {s} ثانية', { s: emailState.cooldown })
                    : t('ابعتلي رسالة تأكيد')}
              </button>
            </div>
          )}
          {emailState.note && (
            <p role="status" style={{ margin: '10px 0 0', color: 'var(--accent)', fontSize: 13 }}>
              {t(emailState.note)}
            </p>
          )}
          {emailState.error && (
            <p role="alert" style={{ margin: '10px 0 0', color: 'var(--hard)', fontSize: 13 }}>
              {t(emailState.error)}
            </p>
          )}
        </div>
      </div>

      {sessionUser?.role === 'student' && (
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('دور المدرب')}</div>
              <div className="card__hint">{t('لو بتدرب فريق، اطلب تفعيل دور المدرب والأدمن هيوافق عليه من لوحة الإدارة.')}</div>
            </div>
          </div>
          <div className="card__body">
            {coachReq.done ? (
              <p role="status" style={{ margin: 0, color: 'var(--accent)', fontWeight: 600 }}>
                {t('الطلب اتبعت. أول ما الأدمن يفعّل دور المدرب هتلاقي لوحة المدرب ظاهرة في التنقّل.')}
              </p>
            ) : (
              <>
                <button type="button" className="btn btn--secondary btn--sm" onClick={submitCoachRequest} disabled={coachReq.busy}>
                  <IconUsers width={14} height={14} />
                  {coachReq.busy ? t('بيتبعت…') : t('اطلب دور مدرب')}
                </button>
                {coachReq.error && (
                  <p role="alert" style={{ margin: '10px 0 0', color: 'var(--hard)', fontSize: 13 }}>
                    {t(coachReq.error)}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <div className="two-col">
        <div className="stack">
          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">{t('التقدم حسب الموضوع')}</div>
                <div className="card__hint">{t('نسبة إتقانك لكل موضوع بناءً على تسليماتك')}</div>
              </div>
              <Link to="/problems" className="card__link">
                {t('تدرّب على الأضعف')}
              </Link>
            </div>
            <div className="card__body">
              {topicProgress.length === 0 && (
                <div className="hint__text">{t('لسه مفيش تسليمات كفاية عشان نحسب تقدمك في المواضيع.')}</div>
              )}
              {topicProgress.map((row) => (
                <div className="topic-row" key={row.topic}>
                  <span className="topic-row__name">{row.topic}</span>
                  <div className="bar">
                    <div
                      className={`bar__fill ${
                        row.value < 40 ? 'bar__fill--hard' : row.value < 65 ? 'bar__fill--medium' : ''
                      }`}
                      style={{ width: `${row.value}%` }}
                    />
                  </div>
                  <span className="topic-row__pct">
                    {row.solved}/{row.total}
                  </span>
                  <Link to={`/practice?topic=${encodeURIComponent(row.topic)}`} className="card__link">
                    {t('تدرّب')}
                  </Link>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div className="card__title">{t('آخر التسليمات')}</div>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {t('{n} تسليم', { n: recentSubmissions.length })}
              </span>
            </div>
            <div className="card__body">
              {recentSubmissions.length === 0 && (
                <div className="hint__text">{t('لسه مفيش تسليمات على حسابك. ابدأ من بنك المسائل.')}</div>
              )}
              {recentSubmissions.map((s, index) => {
                const v = verdictStyle[s.verdict] || verdictStyle['Wrong Answer'];
                return (
                  <div className="sub-row" key={`${s.problem}-${index}`}>
                    <div style={{ minWidth: 0 }}>
                      <div className="sub-row__title">{s.problem}</div>
                      <div className="sub-row__meta">
                        {s.lang} · {s.time} · {t(s.when)}
                      </div>
                    </div>
                    <div className="sub-row__verdict">
                      <span className="num" style={{ color: 'var(--muted-2)', fontSize: 12 }}>
                        {s.points > 0 ? `+${s.points}` : '0'}
                      </span>
                      <span className={`badge ${v.cls}`}>{t(v.label)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">{t('نشاط التدريب')}</div>
                <div className="card__hint">
                  {t('آخر 20 أسبوع · {n} يوم فيه تدريب', { n: totalActive })}
                </div>
              </div>
            </div>
            <div className="card__body">
              <div className="activity">
                {activityGrid.map((week, i) => (
                  <div className="activity__week" key={i}>
                    {week.map((v, j) => (
                      <span key={j} className="activity__day" style={{ background: dayColor(v) }} />
                    ))}
                  </div>
                ))}
              </div>
              <div className="activity__legend">
                <span>{t('أقل')}</span>
                {[0, 1, 2, 3, 4, 5].map((v) => (
                  <span key={v} className="activity__day" style={{ background: dayColor(v) }} />
                ))}
                <span>{t('أكثر')}</span>
                <span style={{ marginInlineStart: 'auto', color: 'var(--accent)', fontWeight: 700 }}>
                  {t('streak {n} يوم', { n: stats.streak })}
                </span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div className="card__title">{t('الإنجازات')}</div>
            </div>
            <div className="card__body">
              <div className="badge-list">
                {achievements.map((a) => {
                  const Icon = iconMap[a.icon] || IconStar;
                  return (
                    <div key={a.title} className={`achievement ${a.locked ? 'achievement--locked' : ''}`}>
                      <span className="achievement__icon">
                        <Icon width={16} height={16} />
                      </span>
                      <div>
                        <div className="achievement__title">{t(a.title)}</div>
                        <div className="achievement__sub">{t(a.sub)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <div>
                <div className="card__title">{t('خطة الأسبوع')}</div>
                <div className="card__hint">{t('أهداف محسوبة من تسليماتك الفعلية')}</div>
              </div>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {t('{a} من {b}', { a: doneGoals, b: weeklyPlan.length })}
              </span>
            </div>
            <div className="card__body">
              {weeklyPlan.map((w) => (
                <div className="topic-row" key={w.title} style={{ gridTemplateColumns: '1fr 92px 48px' }}>
                  <span
                    className="topic-row__name"
                    style={{ fontFamily: 'var(--font-ar)', direction: 'rtl', textAlign: 'start' }}
                  >
                    {t(w.title)}
                  </span>
                  <div className="bar">
                    <div
                      className={`bar__fill ${w.value === 100 ? '' : 'bar__fill--medium'}`}
                      style={{ width: `${w.value}%` }}
                    />
                  </div>
                  <span className="topic-row__pct">{w.done}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <div className="card__title">{t('مسائل حلّتها')}</div>
            <div className="card__hint">{t('آخر المسائل المقبولة على حسابك')}</div>
          </div>
          <Link to="/problems" className="card__link">
            {t('كل المسائل')}
          </Link>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t('المسألة')}</th>
                <th>{t('الموضوع')}</th>
                <th>{t('المستوى')}</th>
                <th>{t('نسبة الحل')}</th>
                <th>{t('النقاط')}</th>
                <th>{t('المصدر')}</th>
              </tr>
            </thead>
            <tbody>
              {solvedProblems.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--muted)', textAlign: 'center' }}>
                    {t('لسه مفيش مسائل مقبولة على حسابك.')}
                  </td>
                </tr>
              )}
              {solvedProblems.map((p) => (
                <tr key={p.slug}>
                  <td>
                    <Link to={`/problem/${p.slug}`} className="table__person">
                      <span className="problem-card__code">{p.code}</span>
                      <span className="table__person-name">{p.title}</span>
                    </Link>
                  </td>
                  <td>
                    <span className="tag">{p.topic}</span>
                  </td>
                  <td>
                    <DifficultyBadge level={p.difficulty} />
                  </td>
                  <td className="num">{p.solveRate}%</td>
                  <td className="num" style={{ color: 'var(--accent)' }}>
                    +{p.points}
                  </td>
                  <td style={{ color: 'var(--muted)' }}>{t(p.source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <DeleteAccount />
    </AppShell>
  );
}
