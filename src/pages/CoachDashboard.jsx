import AppShell from '../components/AppShell';
import Stat from '../components/Stat';
import Sparkline from '../components/Sparkline';
import { teamFromApi, teamFromMock } from '../lib/adapters.js';
import { myTeam } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { IconAlert, IconUsers, IconCheck, IconClock, IconTarget } from '../components/Icons';

const statusBadge = {
  active: { cls: 'badge--live', label: 'نشط' },
  idle: { cls: 'badge--warn', label: 'نشاط ضعيف' },
  stopped: { cls: 'badge--danger', label: 'متوقف' },
};

const heatStyle = (v) => {
  if (v >= 75) return { background: 'rgba(34,211,174,0.92)', color: '#04231d' };
  if (v >= 60) return { background: 'rgba(34,211,174,0.62)', color: '#04231d' };
  if (v >= 45) return { background: 'rgba(34,211,174,0.3)', color: '#d7fbf1' };
  if (v >= 32) return { background: 'rgba(232,178,74,0.32)', color: '#ffe3ad' };
  return { background: 'rgba(242,100,90,0.3)', color: '#ffd3ce' };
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
  const { data, source, loading, error } = useResource(loadTeam, { fallback: teamFromMock });

  if (!data || data.empty) {
    return (
      <AppShell title="لوحة المدرب" crumb="لوحة المدرب">
        <div className="card empty">
          {loading
            ? 'جاري تحميل بيانات الفريق…'
            : data?.empty
              ? 'إنت مش عضو في فريق لسه. انضم بكود دعوة المدرب عشان اللوحة تعرض بيانات الفريق.'
              : `مش قادر أجيب بيانات الفريق: ${error?.message ?? 'خطأ غير معروف'}`}
        </div>
      </AppShell>
    );
  }

  const { team, members, topics, mastery, alerts, weeklyActivity, stats } = data;
  const maxDay = Math.max(1, ...weeklyActivity.map((d) => d.solved));
  const weakestTopic = topics
    .map((topic) => ({
      topic,
      avg: Math.round(members.reduce((sum, m) => sum + (m.mastery?.[topic] ?? 0), 0) / Math.max(members.length, 1)),
    }))
    .sort((a, b) => a.avg - b.avg)[0];
  const updatedAt = new Date();
  const updatedLabel = `${updatedAt.getHours() % 12 || 12}:${String(updatedAt.getMinutes()).padStart(2, '0')} ${
    updatedAt.getHours() < 12 ? 'ص' : 'م'
  }`;

  return (
    <AppShell title="لوحة المدرب" crumb="لوحة المدرب">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">لوحة المدرب</h1>
          <p className="page-sub">
            {team.name} · {team.university} · المدرب {team.coach}
          </p>
        </div>
        <div className="page-head__actions">
          <span className="badge badge--muted">
            <IconClock width={13} height={13} />
            آخر تحديث: {updatedLabel}
          </span>
          <button className="btn btn--secondary btn--sm" type="button">
            تصدير التقرير
          </button>
        </div>
      </div>

      <div className="kpi-row">
        <Stat
          label="أعضاء نشطين"
          value={`${stats.active} من ${members.length}`}
          hint={<span>{members.length - stats.active} أعضاء محتاجين متابعة</span>}
          icon={<IconUsers width={14} height={14} />}
        />
        <Stat
          label="مسائل الفريق"
          value={stats.totalSolved.toLocaleString('en-US')}
          hint={
            <span>
              هذا الأسبوع <b>+{stats.weekTotal}</b>
            </span>
          }
          icon={<IconCheck width={14} height={14} />}
        />
        <Stat
          label="متوسط نسبة القبول"
          value={`${stats.avgAcceptance}%`}
          hint={<span>محسوب من تسليمات الأعضاء</span>}
          icon={<IconTarget width={14} height={14} />}
        />
        <Stat
          label="ترتيب الفريق"
          value={team.rank ? `#${team.rank}` : '—'}
          hint={
            team.rankTotal ? (
              <span>من {team.rankTotal} فريق في الدوري</span>
            ) : (
              <span>بيظهر بعد أول محاكاة</span>
            )
          }
          icon={<IconAlert width={14} height={14} />}
        />
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">أداء أعضاء الفريق</div>
              <div className="card__hint">نسبة الحل وآخر نشاط لكل عضو — البيانات جاية من تسليماتهم</div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>العضو</th>
                  <th>مسائل محلولة</th>
                  <th>نسبة القبول</th>
                  <th>آخر نشاط</th>
                  <th>الحالة</th>
                  <th>آخر 7 أيام</th>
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
                          <span className="table__person-name">{m.name}</span>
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
                      <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{m.lastActive}</td>
                      <td>
                        <span className={`badge ${st.cls}`}>{st.label}</span>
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
              <div className="card__title">تنبيهات المدرب</div>
              <div className="card__hint">مولّدة من بيانات التدريب نفسها</div>
            </div>
          </div>
          <div className="card__body">
            <div className="alert-list">
              {alerts.length === 0 && (
                <div className="alert__text">مفيش تنبيهات دلوقتي — الفريق ماشي كويس.</div>
              )}
              {alerts.map((a) => (
                <div key={a.title} className={`alert ${a.level === 'danger' ? 'alert--danger' : ''}`}>
                  <span className="alert__icon">
                    <IconAlert width={16} height={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="alert__title">{a.title}</div>
                    <div className="alert__text">{a.text}</div>
                    <button className="btn btn--ghost btn--sm" type="button" style={{ marginTop: 8 }}>
                      {a.action}
                    </button>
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
              <div className="card__title">خريطة إتقان المواضيع</div>
              <div className="card__hint">نسبة الإتقان لكل عضو في كل موضوع (0–100)</div>
            </div>
            {weakestTopic && <span className="card__link">{weakestTopic.topic} أضعف موضوع</span>}
          </div>
          <div className="card__body">
            <div className="heat" style={{ gridTemplateColumns: `132px repeat(${topics.length}, minmax(0, 1fr))` }}>
              <div className="heat__row-label" />
              {topics.map((t) => (
                <div key={t} className="heat__col-label">
                  {t}
                </div>
              ))}

              {members.map((m) => (
                <div key={m.id} style={{ display: 'contents' }}>
                  <div className="heat__row-label">{m.name}</div>
                  {(mastery[m.id] ?? topics.map(() => 0)).map((v, i) => (
                    <div key={i} className="heat__cell" style={heatStyle(v)}>
                      {v}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="activity__legend" style={{ gap: 10 }}>
              <span>ضعيف</span>
              <span className="activity__day" style={{ background: 'rgba(242,100,90,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(232,178,74,0.35)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.32)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.62)' }} />
              <span className="activity__day" style={{ background: 'rgba(34,211,174,0.92)' }} />
              <span>قوي</span>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <div className="card__title">نشاط الأسبوع</div>
              <div className="card__hint">عدد المسائل المحلولة يوميًا</div>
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
                  <span className="chart__label">{d.day}</span>
                </div>
              ))}
            </div>
            <div className="hints__foot" style={{ paddingTop: 12 }}>
              <IconClock width={13} height={13} />
              {source === 'demo'
                ? 'وضع الديمو: بيانات تجريبية لأن الـ API مش متاح.'
                : 'محسوب من تسليمات أعضاء الفريق في آخر 7 أيام.'}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
