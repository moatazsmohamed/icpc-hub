import { useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import Sparkline from '../components/Sparkline';
import { teamFromApi } from '../lib/adapters.js';
import { myTeam } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { IconAlert, IconUsers, IconCheck, IconClock, IconTarget } from '../components/Icons';
import { useT } from '../i18n/index.js';
import { getSession } from '../lib/session.js';
import '../styles/coach-analytics.css';

const statusBadge = {
  active: { cls: 'badge--live', label: 'نشط' },
  idle: { cls: 'badge--warn', label: 'نشاط ضعيف' },
  stopped: { cls: 'badge--danger', label: 'متوقف' },
};

const heatStyle = (v) => {
  if (v >= 75) return { background: 'rgba(34,211,174,0.92)', color: 'var(--on-accent)' };
  if (v >= 60) return { background: 'rgba(34,211,174,0.62)', color: 'var(--on-accent)' };
  if (v >= 45) return { background: 'rgba(34,211,174,0.3)', color: 'var(--text)' };
  if (v >= 32) return { background: 'rgba(232,178,74,0.32)', color: 'var(--text)' };
  return { background: 'rgba(242,100,90,0.3)', color: 'var(--text)' };
};

/** لوحة المدرب: الفريق والأعضاء وإتقان المواضيع من /api/teams/mine. */
async function loadTeam() {
  try {
    return teamFromApi(await myTeam());
  } catch (err) {
    if (err?.status === 404) return { empty: true };
    throw err;
  }
}

export default function CoachDashboard() {
  const t = useT();
  const { data, loading, error } = useResource(loadTeam);

  const [memberId, setMemberId] = useState(null);
  const signedIn = Boolean(getSession()?.user);

  // زائر مش مسجل: مفيش بيانات نجيبها، ورسالة الخطأ "محتاج تسجيل دخول" كانت
  // بتتقري كعطل. بنقوله المطلوب منه بدل كده.
  if (!signedIn) {
    return (
      <AppShell title={t('لوحة المدرب')} crumb="لوحة المدرب">
        <div className="card empty">
          <p style={{ margin: '0 0 12px', lineHeight: 1.8 }}>
            {t('لوحة المدرب بتبان بعد تسجيل الدخول — سجّل دخول بحساب المدرب وهتشوف تقدم كل عضو على حدة.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('سجّل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }


  if (!data || data.empty) {
    return (
      <AppShell title={t('لوحة المدرب')} crumb="لوحة المدرب">
        <div className="card empty">
          {loading
            ? t('جاري تحميل بيانات الفريق…')
            : data?.empty
              ? t('إنت مش عضو في فريق لسه. انضم بكود دعوة المدرب عشان اللوحة تعرض بيانات الفريق.')
              : `${t('مش قادر أجيب بيانات الفريق')}: ${t(error?.message) ?? t('خطأ غير معروف')}`}
        </div>
      </AppShell>
    );
  }

  const { team, members, topics, mastery, alerts, weeklyActivity, stats, topicStats = [], viewerRole } = data;

  const exportReport = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'team-report.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  const activeMember = members.find((m) => m.id === memberId) ?? members[0] ?? null;
  const activeTimeline = activeMember?.timeline ?? [];
  const maxAttempts = Math.max(1, ...activeTimeline.map((d) => d.attempts));
  const timelineTotals = activeTimeline.reduce(
    (acc, d) => ({ attempts: acc.attempts + d.attempts, accepted: acc.accepted + d.accepted }),
    { attempts: 0, accepted: 0 },
  );
  const weakTopics = topicStats.slice(0, 5);
  const maxDay = Math.max(1, ...weeklyActivity.map((d) => d.solved));
  const weakestTopic = topics
    .map((topic) => ({
      topic,
      avg: Math.round(members.reduce((sum, m) => sum + (m.mastery?.[topic] ?? 0), 0) / Math.max(members.length, 1)),
    }))
    .sort((a, b) => a.avg - b.avg)[0];
  const updatedAt = new Date();
  const updatedLabel = `${updatedAt.getHours() % 12 || 12}:${String(updatedAt.getMinutes()).padStart(2, '0')} ${
    updatedAt.getHours() < 12 ? t('ص') : t('م')
  }`;

  return (
    <AppShell title={t('لوحة المدرب')} crumb="لوحة المدرب">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('لوحة المدرب')}</h1>
          <p className="page-sub">
            {t(team.name)} · {t(team.university)} · {t('المدرب')} {t(team.coach)}
          </p>
        </div>
        <div className="page-head__actions">
          <span className="badge badge--muted">
            <IconClock width={13} height={13} />
            {t('آخر تحديث')}: {updatedLabel}
          </span>
          <button className="btn btn--secondary btn--sm" type="button" onClick={exportReport}>
            {t('تصدير التقرير')}
          </button>
        </div>
      </div>

      {viewerRole === 'member' && (
        <div className="alert" role="status">
          <span className="alert__icon">
            <IconUsers width={16} height={16} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="alert__title">{t('إنت عضو في الفريق')}</div>
            <div className="alert__text">{t('الأرقام المعروضة هنا تسليماتك وإتقانك إنت بس — لوحة الفريق الكاملة بتظهر للمدرب.')}</div>
          </div>
        </div>
      )}

      <div className="kpi-row">
        <Stat
          label={t('أعضاء نشطين')}
          value={t('{a} من {b}', { a: stats.active, b: members.length })}
          hint={<span>{t('{n} أعضاء محتاجين متابعة', { n: members.length - stats.active })}</span>}
          icon={<IconUsers width={14} height={14} />}
        />
        <Stat
          label={t('مسائل الفريق')}
          value={stats.totalSolved.toLocaleString('en-US')}
          hint={
            <span>
              {t('هذا الأسبوع')} <b>+{stats.weekTotal}</b>
            </span>
          }
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label={t('متوسط نسبة القبول')}
          value={`${stats.avgAcceptance}%`}
          hint={<span>{t('محسوب من تسليمات الأعضاء')}</span>}
          icon={<IconTarget width={14} height={14} />}
        />
        <Stat
          label={t('ترتيب الفريق')}
          value={team.rank ? `#${team.rank}` : '—'}
          hint={
            team.rankTotal ? (
              <span>{t('من {n} فريق في الدوري', { n: team.rankTotal })}</span>
            ) : (
              <span>{t('بيظهر بعد أول محاكاة')}</span>
            )
          }
          icon={<IconAlert width={14} height={14} />}
        />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('أداء أعضاء الفريق')}</div>
              <div className="card__hint">{t('نسبة الحل وآخر نشاط لكل عضو — البيانات جاية من تسليماتهم')}</div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('العضو')}</th>
                  <th>{t('مسائل محلولة')}</th>
                  <th>{t('نسبة القبول')}</th>
                  <th>{t('آخر نشاط')}</th>
                  <th>{t('الحالة')}</th>
                  <th>{t('آخر 7 أيام')}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const st = statusBadge[m.status] ?? statusBadge.active;
                  return (
                    <tr key={m.id}>
                      <td>
                        <span className="table__person">
                          <span className="avatar avatar--sm">{m.initials}</span>
                          <span className="table__person-name">{t(m.name)}</span>
                        </span>
                      </td>
                      <td className="num">{m.solved}</td>
                      <td>
                        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          <span className="num" style={{ fontSize: 12.5, minWidth: 30 }}>
                            {m.acceptance}%
                          </span>
                          <div className="bar" style={{ width: 62 }}>
                            <div className="bar__fill" style={{ width: `${m.acceptance}%` }} />
                          </div>
                        </div>
                      </td>
                      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{t(m.lastActive)}</td>
                      <td>
                        <span className={`badge ${st.cls}`}>{t(st.label)}</span>
                      </td>
                      <td>
                        <Sparkline
                          values={m.trend?.length ? m.trend : [0, 0, 0, 0, 0, 0, 0]}
                          color={m.status === 'stopped' ? 'var(--hard)' : 'var(--accent)'}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('تنبيهات المدرب')}</div>
              <div className="card__hint">{t('مولّدة من بيانات التدريب نفسها')}</div>
            </div>
          </div>
          <div className="card__body">
            <div className="alert-list">
              {alerts.length === 0 && (
                <div className="alert__text">{t('مفيش تنبيهات دلوقتي — الفريق ماشي كويس.')}</div>
              )}
              {alerts.map((a) => (
                <div key={a.title} className={`alert ${a.level === 'danger' ? 'alert--danger' : ''}`}>
                  <span className="alert__icon">
                    <IconAlert width={16} height={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="alert__title">{t(a.title)}</div>
                    <div className="alert__text">{t(a.text)}</div>
                    {/* مفيش إجراء خلف التنبيهات الحالية (مفيش endpoint إرسال/حجز) —
                        التنبيه معلومة للمدرب، مش زرار وهمي. */}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('خريطة إتقان المواضيع')}</div>
              <div className="card__hint">{t('نسبة الإتقان لكل عضو في كل موضوع (0–100)')}</div>
            </div>
            {weakestTopic && <span className="card__link">{t('{topic} أضعف موضوع', { topic: t(weakestTopic.topic) })}</span>}
          </div>
          <div className="card__body">
            <div className="heat-scroll">
            <div className="heat" style={{ gridTemplateColumns: `132px repeat(${topics.length}, minmax(0, 1fr))` }}>
              <div className="heat__row-label" />
              {topics.map((topic) => (
                <div key={topic} className="heat__col-label">
                  {t(topic)}
                </div>
              ))}

              {members.map((m) => (
                <div key={m.id} style={{ display: 'contents' }}>
                  <div className="heat__row-label">{t(m.name)}</div>
                  {(mastery[m.id] ?? topics.map(() => 0)).map((v, i) => (
                    <div key={i} className="heat__cell" style={heatStyle(v)}>
                      {v}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            </div>
            <div className="activity__legend" style={{ gap: 10 }}>
              <span>{t('ضعيف')}</span>
              <span className="activity__day" style={{ background: 'rgba(242,100,90,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(232,178,74,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.32)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.62)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.92)' }} />
              <span>{t('قوي')}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('نشاط الأسبوع')}</div>
              <div className="card__hint">{t('عدد المسائل المحلولة يوميًا')}</div>
            </div>
            <span className="badge badge--live" style={{ marginInlineStart: 'auto' }}>
              +{stats.weekTotal}
            </span>
          </div>
          <div className="card__body">
            <div className="chart">
              {weeklyActivity.map((d) => (
                <div className="chart__col" key={d.day}>
                  <span className="num" style={{ fontSize: 11, color: 'var(--muted-2)' }}>
                    {d.solved}
                  </span>
                  <div
                    className={`chart__bar ${d.solved < maxDay * 0.6 ? 'chart__bar--dim' : ''}`}
                    style={{ height: `${(d.solved / maxDay) * 100}%` }}
                  />
                  <span className="chart__label">{t(d.day)}</span>
                </div>
              ))}
            </div>
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconClock width={13} height={13} />
              {t('محسوب من تسليمات أعضاء الفريق في آخر 7 أيام.')}
            </div>
          </div>
        </div>
      </div>
      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('خط زمني للتسليمات')}</div>
              <div className="card__hint">{t('محاولات ومقبول لكل عضو في آخر 14 يوم')}</div>
            </div>
          </div>
          <div className="card__body">
            <div className="ct-picker" role="tablist" aria-label={t('اختر عضو')}>
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={activeMember?.id === m.id}
                  className={`ct-pick ${activeMember?.id === m.id ? 'ct-pick--on' : ''}`}
                  onClick={() => setMemberId(m.id)}
                >
                  {t(m.name)}
                </button>
              ))}
            </div>

            {activeMember && (
              <>
                <div className="ct-strip">
                  {activeTimeline.map((d) => {
                    const h = Math.round((d.attempts / maxAttempts) * 100);
                    const ok = d.attempts ? Math.round((d.accepted / d.attempts) * 100) : 0;
                    return (
                      <div className="ct-col" key={d.date} title={`${d.date} · ${d.attempts}`}>
                        <div className="ct-bar" style={{ height: `${d.attempts ? Math.max(h, 8) : 3}%` }}>
                          <div className="ct-bar__ok" style={{ height: `${ok}%` }} />
                        </div>
                        <span className="ct-col__num num">{d.attempts || ''}</span>
                        <span className="ct-col__label">{t(d.day)}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="ct-legend">
                  <span className="ct-legend__dot ct-legend__dot--ok" />
                  {t('مقبول')}
                  <span className="ct-legend__dot ct-legend__dot--try" />
                  {t('محاولات')}
                  <span className="ct-total">
                    {t('محاولات: {n} · مقبول: {a}', { n: timelineTotals.attempts, a: timelineTotals.accepted })}
                  </span>
                </div>
                {timelineTotals.attempts === 0 && (
                  <p className="ct-empty">{t('مفيش تسليمات من العضو ده في آخر 14 يوم.')}</p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">{t('أضعف المواضيع')}</div>
              <div className="card__hint">{t('مواضيع الفريق مرتبة من الأضعف إتقانًا')}</div>
            </div>
          </div>
          <div className="card__body">
            {weakTopics.length === 0 && (
              <p className="ct-empty">{t('مفيش مواضيع عليها محاولات لسه.')}</p>
            )}
            <div className="wt-list">
              {weakTopics.map((tp) => (
                <div className="wt-row" key={tp.topic}>
                  <div className="wt-row__top">
                    <span className="wt-row__name">{t(tp.topic)}</span>
                    <span className="num wt-row__pct">{tp.mastery}%</span>
                  </div>
                  <div className="bar">
                    <div
                      className="bar__fill"
                      style={{
                        width: `${tp.mastery}%`,
                        background:
                          tp.mastery < 45
                            ? 'var(--danger)'
                            : tp.mastery < 60
                              ? 'rgba(232,178,74,0.9)'
                              : 'var(--accent)',
                      }}
                    />
                  </div>
                  <div className="wt-row__meta">
                    {t('{n} من {m} أعضاء تحت 60%', { n: tp.membersUnder60, m: tp.membersAttempted })}
                    {' · '}
                    {t('محاولات: {n}', { n: tp.attempts })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

    </AppShell>
  );
}
