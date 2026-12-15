import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconGrid, IconCheck, IconTrophy, IconBolt, IconClock, IconUsers, IconTarget } from '../components/Icons';
import { platformNumbers } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { useT } from '../i18n/index.js';
import '../styles/numbers.css';

/**
 * أرقام المنصة — صفحة واحدة بتتكلم عن نفسها.
 *
 * كل رقم هنا من الداتابيز (GET /api/stats/platform) وبيتحدّث كل دقيقة:
 * عدد المسائل، الاختبارات، التسليمات، الحلول المقبولة، عدد اللي حلّوا حاجة،
 * متوسط زمن التصحيح، ومتوسط زمن تشغيل الحل. مفيش رقم مكتوب في الكود.
 */

const fmt = (value) => (typeof value === 'number' ? value.toLocaleString('en-US') : '—');

/** ثواني → «1.2s» أو «1m 5s» — الشكل اللي بيتقرا بسرعة. */
function seconds(value) {
  if (typeof value !== 'number') return '—';
  if (value < 60) return `${value.toFixed(1)}s`;
  const minutes = Math.floor(value / 60);
  const rest = Math.round(value % 60);
  return `${minutes}m ${rest}s`;
}

export default function Numbers() {
  const t = useT();
  const { data, loading, error } = useResource(() => platformNumbers(), { pollMs: 60000 });

  const cards = useMemo(() => {
    if (!data) return [];
    return [
      {
        key: 'problems',
        icon: IconGrid,
        label: t('مسألة في البنك'),
        value: fmt(data.problems),
        to: '/problems',
        note: t('كلها بتأليف أصلي ومراجعة'),
      },
      {
        key: 'tests',
        icon: IconCheck,
        label: t('اختبار على المسائل'),
        value: fmt(data.tests),
        note: t('عينة ظاهرة ومخفي بيحكم'),
      },
      {
        key: 'submissions',
        icon: IconBolt,
        label: t('تسليم اتحكم عليه'),
        value: fmt(data.submissions),
        to: '/submissions',
        note: t('كل محاولة مسجلة بالنتيجة'),
      },
      {
        key: 'accepted',
        icon: IconTrophy,
        label: t('حل مقبول'),
        value: fmt(data.accepted),
        note:
          data.acceptance_rate === null
            ? t('نسبة القبول لسه ملهاش معنى')
            : t('{p}% من التسليمات', { p: data.acceptance_rate }),
      },
      {
        key: 'solvers',
        icon: IconUsers,
        label: t('متسابق حل مسألة'),
        value: fmt(data.solvers),
        to: '/leaderboard',
        note: t('مختلفين، مش عدد محاولات'),
      },
      {
        key: 'judge',
        icon: IconClock,
        label: t('متوسط زمن التصحيح'),
        value: seconds(data.avg_judge_seconds),
        note: data.judge_samples ? t('من آخر {n} تسليم', { n: fmt(data.judge_samples) }) : t('لسه مفيش عينة'),
      },
      {
        key: 'runtime',
        icon: IconTarget,
        label: t('متوسط زمن تشغيل الحل'),
        value: typeof data.avg_runtime_ms === 'number' ? `${fmt(data.avg_runtime_ms)} ms` : '—',
        note: t('الحلول المقبولة بس'),
      },
      {
        key: 'contests',
        icon: IconTrophy,
        label: t('مسابقة على المنصة'),
        value: fmt(data.contests),
        to: '/contest',
        note: t('محاكاة حية بترتيب ICPC'),
      },
    ];
  }, [data, t]);

  return (
    <AppShell title={t('أرقام المنصة')} crumb="أرقام المنصة">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('أرقام المنصة')}</h1>
          <p className="page-sub">{t('كل رقم هنا من قاعدة البيانات مباشرة، وبيتحدّث كل دقيقة.')}</p>
        </div>
        <div className="page-head__actions">
          <Link to="/problems" className="btn btn--secondary btn--sm">
            {t('بنك المسائل')}
          </Link>
        </div>
      </div>

      {loading && !data && <div className="card num-empty">{t('بنجيب الأرقام…')}</div>}

      {error && !data && (
        <div className="card num-empty">
          <p>{t('الأرقام مش متاحة دلوقتي — جرّب تحديث الصفحة بعد لحظة.')}</p>
        </div>
      )}

      {cards.length > 0 && (
        <>
          <div className="num-grid">
            {cards.map((card) => {
              const Icon = card.icon;
              const body = (
                <>
                  <span className="num-card__icon">
                    <Icon width={16} height={16} />
                  </span>
                  <span className="num-card__value" dir="ltr">
                    {card.value}
                  </span>
                  <span className="num-card__label">{card.label}</span>
                  <span className="num-card__note">{card.note}</span>
                </>
              );
              return card.to ? (
                <Link className="num-card" key={card.key} to={card.to}>
                  {body}
                </Link>
              ) : (
                <div className="num-card" key={card.key}>
                  {body}
                </div>
              );
            })}
          </div>
          {data?.updated_at && (
            <p className="num-foot">
              {t('آخر تحديث')}:{' '}
              <span className="num" dir="ltr">
                {new Date(data.updated_at).toLocaleTimeString('en-GB')}
              </span>
              {data.solvers_capped ? ` · ${t('عدد المتسابقين محسوب على آخر ٥٠٠٠ حل مقبول')}` : ''}
            </p>
          )}
        </>
      )}
    </AppShell>
  );
}
