import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import DifficultyBadge from '../components/DifficultyBadge';
import DeleteAccount from '../components/DeleteAccount';
import { verdictStyle } from '../data/mock';
import { profileFromApi, profileFromMock } from '../lib/adapters.js';
import { me, mySubmissions, listAllProblems, leaderboard, myTeam } from '../lib/endpoints.js';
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
  const [profile, mine, list, board, team] = await Promise.all([
    me(),
    mySubmissions(100),
    listAllProblems(),
    leaderboard().catch(() => null),
    myTeam().catch(() => null),
  ]);
  return profileFromApi({ profile: profile.user, mine, list, board, team });
}

export default function Profile() {
  const t = useT();
  const { data, source, loading, error } = useResource(loadProfile, { fallback: profileFromMock });

  if (!data) {
    return (
      <AppShell title={t('ملفي الشخصي')} crumb="ملفي الشخصي">
        <div className="card empty">
          {loading ? t('جاري تحميل الملف الشخصي…') : t(error?.message) || t('مش قادر أجيب بيانات الحساب')}
        </div>
      </AppShell>
    );
  }

  const { user, stats, topicProgress, activityGrid, achievements, weeklyPlan, recentSubmissions, solvedProblems } =
    data;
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
              {t('من')} <b>{stats.attempts}</b> {t('محاولة')}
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
              {topicProgress.map((t) => (
                <div className="topic-row" key={t.topic}>
                  <span className="topic-row__name">{t.topic}</span>
                  <div className="bar">
                    <div
                      className={`bar__fill ${
                        t.value < 40 ? 'bar__fill--hard' : t.value < 65 ? 'bar__fill--medium' : ''
                      }`}
                      style={{ width: `${t.value}%` }}
                    />
                  </div>
                  <span className="topic-row__pct">
                    {t.solved}/{t.total}
                  </span>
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
        {source === 'demo' && (
          <div className="hints__foot" style={{ padding: 12 }}>
            {t('وضع الديمو: الأرقام تجريبية لأن الـ API مش متاح.')}
          </div>
        )}
      </div>

      <DeleteAccount />
    </AppShell>
  );
}
