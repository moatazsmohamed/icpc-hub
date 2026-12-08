import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconTrophy, IconStar, IconFlame } from '../components/Icons';
import { publicLeaderboard } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { useT } from '../i18n/index.js';
import '../styles/leaderboard.css';

/**
 * الترتيب العام — صفحة مفتوحة لأي حد من غير تسجيل دخول.
 *
 * المقياس نقاط المسائل المختلفة المحلولة: المسألة الصعبة بنقاط أكتر، وكل
 * مسألة بتتحسب مرة واحدة بس، فحل مسألة عشر مرات مش بيرفع الترتيب. فيه فلتر
 * للفترة: كل الوقت، أو آخر 7 أيام.
 */

const PERIODS = [
  { key: 'all', label: 'كل الوقت' },
  { key: 'week', label: 'آخر 7 أيام' },
];

export default function Leaderboard() {
  const t = useT();
  const [period, setPeriod] = useState('all');
  const { data, loading, error } = useResource(() => publicLeaderboard({ period, limit: 50 }), {
    fallback: () => ({ period, rows: [], total_ranked: 0 }),
    deps: [period],
  });

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const total = data?.total_ranked ?? rows.length;

  return (
    <AppShell title={t('الترتيب العام')} crumb="الترتيب العام">
      <div className="board-head">
        <div>
          <h1 className="board-title">
            <IconTrophy width={22} height={22} /> {t('الترتيب العام')}
          </h1>
          <p className="board-sub">
            {t('النقاط من المسائل المختلفة المحلولة — كل مسألة مرة واحدة، والمسألة الصعبة بنقاط أكتر.')}
          </p>
        </div>
        <div className="board-tabs" role="tablist" aria-label={t('الفترة')}>
          {PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={period === item.key}
              className={period === item.key ? 'board-tab board-tab--on' : 'board-tab'}
              onClick={() => setPeriod(item.key)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="card board-card">
        {loading && rows.length === 0 && <div className="board-empty">{t('جاري تحميل الترتيب…')}</div>}
        {!loading && rows.length === 0 && (
          <div className="board-empty">
            <p className="board-empty__title">
              {t(error ? 'مش قادر أجيب الترتيب دلوقتي' : 'مفيش حد على اللوحة في الفترة دي لسه')}
            </p>
            <p className="board-empty__body">
              {t(error
                ? 'جرّب تحديث الصفحة بعد لحظة.'
                : 'اللوحة بتتعبّى من التسليمات المقبولة في الفترة اللي فوق. أول ما حد يحل مسألة، اسمه بيظهر هنا.')}
            </p>
            {!error && (
              <Link to="/problems" className="btn btn--secondary btn--sm">
                {t('روح لبنك المسائل')}
              </Link>
            )}
          </div>
        )}

        {rows.length > 0 && (
          <div className="board-table" role="table" aria-label={t('جدول الترتيب')}>
            <div className="board-row board-row--head" role="row">
              <span role="columnheader">{t('المركز')}</span>
              <span role="columnheader">{t('الطالب')}</span>
              <span role="columnheader">{t('النقاط')}</span>
              <span role="columnheader">{t('محلولة')}</span>
              <span role="columnheader">{t('صعبة')}</span>
            </div>
            {rows.map((row) => (
              <div className="board-row" role="row" key={row.user_id}>
                <span className="board-rank" role="cell">
                  {row.rank <= 3 ? <IconFlame width={15} height={15} /> : null}
                  {row.rank}
                </span>
                <span role="cell" className="board-user">
                  {row.handle ? (
                    <Link to={`/u/${encodeURIComponent(row.handle)}`} className="board-link">
                      {row.name}
                    </Link>
                  ) : (
                    row.name
                  )}
                  {row.handle && (
                    <span className="board-handle" dir="ltr">
                      @{row.handle}
                    </span>
                  )}
                </span>
                <span role="cell" className="board-score">
                  <IconStar width={14} height={14} /> {row.score}
                </span>
                <span role="cell">{row.solved}</span>
                <span role="cell">{row.hard}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {total > rows.length && (
        <p className="board-foot">
          {t('بيظهر أول')} {rows.length} {t('من')} {total} {t('طالب في الترتيب.')}
        </p>
      )}
    </AppShell>
  );
}
