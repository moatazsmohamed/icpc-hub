import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { getSession } from '../lib/session.js';
import { getContestAnalysis, listContests, mySkillMap } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { difficultyAr } from '../lib/uiMaps.js';
import { IconTarget, IconAlert, IconArrow, IconBolt, IconCheck } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/skillmap.css';

/**
 * خريطة المهارات + خطة التعلّم.
 *
 * مصدرين:
 *   • «كل تسليماتي» — خريطة من كل تسليماتك (GET /api/me/skill-map).
 *   • «بعد مسابقة» — تحليل المسابقة: لكل متسابق خريطته وأضعف مواضيعه
 *     (GET /api/contests/:slug/analysis). المدرب/صاحب المسابقة بيشوف كل
 *     المشاركين، واللاعب بيشوف نفسه بس — القرار ده في السيرفر مش هنا.
 *
 * الخطة نفسها مسائل حقيقية من البنك (نفس الموضوع، الأسهل الأول)، وكل مسألة
 * لينك يفتح صفحة الحل على طول.
 */

const SOURCES = [
  { key: 'all', label: 'كل تسليماتي' },
  { key: 'contest', label: 'بعد مسابقة' },
];

function masteryTone(mastery) {
  if (mastery >= 80) return 'good';
  if (mastery >= 50) return 'mid';
  return 'weak';
}

/** شريط مهارة واحد: محلول من إجمالي + نسبة الإتقان. */
function SkillBar({ row, t }) {
  const width = Math.max(3, Math.min(100, row.mastery));
  return (
    <div className="sk-bar" key={row.topic}>
      <div className="sk-bar__head">
        <span className="sk-bar__topic">{row.topic}</span>
        <span className="sk-bar__nums" dir="ltr">
          {row.solved}/{row.attempted}
        </span>
      </div>
      <div className="sk-bar__track" role="img" aria-label={`${row.topic}: ${row.mastery}%`}>
        <span className={`sk-bar__fill sk-bar__fill--${masteryTone(row.mastery)}`} style={{ width: `${width}%` }} />
      </div>
      <div className="sk-bar__foot">
        <span>
          {t('إتقان')} <span className="num" dir="ltr">{row.mastery}%</span>
        </span>
        <span>
          {t('محاولات غلط')} <span className="num" dir="ltr">{row.wrong}</span>
        </span>
      </div>
    </div>
  );
}

function PlanCard({ entry, t }) {
  return (
    <div className="sk-plan">
      <div className="sk-plan__head">
        <span className="sk-plan__topic">
          <IconTarget width={15} height={15} /> {entry.topic}
        </span>
        <span className="sk-plan__meta">
          {t('إتقان')} <span className="num" dir="ltr">{entry.mastery}%</span>
        </span>
      </div>
      {entry.problems.length === 0 ? (
        <p className="sk-plan__empty">{t('مفيش مسائل في الموضوع ده في البنك لسه — قولنا ونضيف.')}</p>
      ) : (
        <ul className="sk-plan__list">
          {entry.problems.map((problem) => (
            <li key={problem.id}>
              <Link to={`/problem/${encodeURIComponent(problem.slug)}`} className="sk-plan__link">
                <span className="sk-plan__title">{problem.title}</span>
                <span className="sk-plan__tag">{problem.difficulty ? t(difficultyAr[problem.difficulty] ?? problem.difficulty) : '—'}</span>
                <IconArrow width={14} height={14} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** جسم التحليل: نفس الشكل لمصدر «كل تسليماتي» وللاعب واحد من مسابقة. */
function AnalysisBody({ skillMap, weak, strong, plan, totals, t }) {
  if (!skillMap || skillMap.length === 0) {
    return (
      <div className="card sk-empty">
        <p className="sk-empty__title">{t('لسه مفيش تسليمات كفاية لخريطة مهارات.')}</p>
        <p className="sk-empty__body">
          {t('حل مسألة أو اتنين من البنك، وهتلاقي هنا موضوعاتك القوية واللي محتاجة شغل.')}
        </p>
        <Link to="/problems" className="btn btn--primary btn--sm">
          {t('روح لبنك المسائل')}
        </Link>
      </div>
    );
  }

  return (
    <>
      {totals && (
        <div className="sk-totals">
          <span>
            <IconCheck width={14} height={14} /> {t('محلولة')} <b className="num" dir="ltr">{totals.solved}</b>
          </span>
          <span>
            <IconBolt width={14} height={14} /> {t('محاولات')} <b className="num" dir="ltr">{totals.submissions}</b>
          </span>
          <span>
            <IconTarget width={14} height={14} /> {t('مواضيع')} <b className="num" dir="ltr">{skillMap.length}</b>
          </span>
        </div>
      )}

      <div className="sk-cols">
        <div className="card sk-card">
          <h2 className="sk-card__title">{t('خريطة المهارات')}</h2>
          <p className="sk-card__sub">
            {t('الإتقان = مسائل مختلفة حليتها ÷ مسائل مختلفة حاولتها. المحاولات الغلط مش بتنقص الإتقان، بس بتوريك فين بتتعثر.')}
          </p>
          <div className="sk-bars">
            {skillMap.map((row) => (
              <SkillBar key={row.topic} row={row} t={t} />
            ))}
          </div>
        </div>

        <div className="sk-side">
          <div className="card sk-card">
            <h2 className="sk-card__title">
              <IconAlert width={15} height={15} /> {t('أولوية المذاكرة')}
            </h2>
            {weak.length === 0 ? (
              <p className="sk-card__sub">{t('مفيش موضوع ناقص — كل اللي حاولته اتحل.')}</p>
            ) : (
              <ol className="sk-weak">
                {weak.map((row) => (
                  <li key={row.topic}>
                    <span>{row.topic}</span>
                    <span className="num" dir="ltr">
                      {row.solved}/{row.attempted}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {strong.length > 0 && (
            <div className="card sk-card">
              <h2 className="sk-card__title">{t('نقاط قوتك')}</h2>
              <ul className="sk-strong">
                {strong.map((row) => (
                  <li key={row.topic}>
                    <span>{row.topic}</span>
                    <span className="num" dir="ltr">{row.solved}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="card sk-card sk-card--plan">
        <h2 className="sk-card__title">{t('خطة التعلّم من بنك المسائل')}</h2>
        <p className="sk-card__sub">
          {t('لكل موضوع ضعيف: مسائل من نفس الموضوع، الأسهل الأول، ومسائل المسابقة نفسها مستبعدة.')}
        </p>
        {plan.length === 0 ? (
          <p className="sk-card__sub">{t('مفيش موضوع ضعيف يستاهل خطة دلوقتي.')}</p>
        ) : (
          <div className="sk-plans">
            {plan.map((entry) => (
              <PlanCard key={entry.topic} entry={entry} t={t} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export default function SkillMap() {
  const t = useT();
  const signedIn = Boolean(getSession()?.user);
  const [source, setSource] = useState('all');
  const [slug, setSlug] = useState(null);
  const [playerId, setPlayerId] = useState(null);

  const contests = useResource(() => listContests(), { enabled: signedIn && source === 'contest', deps: [signedIn, source] });
  const contestList = contests.data?.items ?? [];
  const activeSlug = slug ?? contestList[0]?.slug ?? null;

  const mine = useResource(() => (signedIn && source === 'all' ? mySkillMap() : Promise.resolve(null)), {
    enabled: signedIn && source === 'all',
    deps: [signedIn, source],
  });

  const contestAnalysis = useResource(
    () => (signedIn && source === 'contest' && activeSlug ? getContestAnalysis(activeSlug) : Promise.resolve(null)),
    { enabled: signedIn && source === 'contest' && Boolean(activeSlug), deps: [signedIn, source, activeSlug] },
  );

  const players = contestAnalysis.data?.players ?? [];
  const activePlayer = useMemo(() => {
    if (players.length === 0) return null;
    if (players.length === 1) return players[0];
    return players.find((player) => player.user_id === playerId) ?? players[0];
  }, [players, playerId]);

  const head = (
    <div className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">{t('خريطة المهارات')}</h1>
        <p className="page-sub">
          {t('بعد كل مسابقة: أنهي موضوع بتقع فيه، وإيه المسائل اللي تذاكرها بعده — من بنك المسائل نفسه.')}
        </p>
      </div>
      <div className="page-head__actions">
        <Link to="/post-mortem" className="btn btn--secondary btn--sm">
          {t('تحليل بعد المسابقة')}
        </Link>
      </div>
    </div>
  );

  if (!signedIn) {
    return (
      <AppShell title={t('خريطة المهارات')} crumb="خريطة المهارات">
        {head}
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('سجّل دخولك عشان نبني خريطة مهاراتك من تسليماتك الحقيقية.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  const loading = source === 'all' ? mine.loading : contestAnalysis.loading;
  const error = source === 'all' ? mine.error : contestAnalysis.error;
  const body =
    source === 'all'
      ? mine.data && (
          <AnalysisBody
            skillMap={mine.data.skill_map}
            weak={mine.data.weak}
            strong={mine.data.strong}
            plan={mine.data.plan}
            totals={mine.data.totals}
            t={t}
          />
        )
      : activePlayer && (
          <AnalysisBody
            skillMap={activePlayer.skill_map}
            weak={activePlayer.weak}
            strong={activePlayer.strong}
            plan={activePlayer.plan}
            totals={{
              solved: activePlayer.solved,
              attempted: activePlayer.attempted,
              submissions: activePlayer.submissions,
            }}
            t={t}
          />
        );

  return (
    <AppShell title={t('خريطة المهارات')} crumb="خريطة المهارات">
      {head}

      <div className="sk-source">
        <div className="sk-tabs" role="tablist" aria-label={t('مصدر التحليل')}>
          {SOURCES.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={source === item.key}
              className={source === item.key ? 'sk-tab sk-tab--on' : 'sk-tab'}
              onClick={() => {
                setSource(item.key);
                setPlayerId(null);
              }}
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        {source === 'contest' && contestList.length > 0 && (
          <label className="sk-pick">
            <span>{t('اختار المسابقة')}</span>
            <select
              className="pm-select"
              value={activeSlug ?? ''}
              onChange={(event) => {
                setSlug(event.target.value);
                setPlayerId(null);
              }}
            >
              {contestList.map((contest) => (
                <option key={contest.slug} value={contest.slug}>
                  {contest.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {source === 'contest' && players.length > 1 && (
          <label className="sk-pick">
            <span>{t('اختار المتسابق')}</span>
            <select className="pm-select" value={activePlayer?.user_id ?? ''} onChange={(event) => setPlayerId(event.target.value)}>
              {players.map((player) => (
                <option key={player.user_id} value={player.user_id}>
                  {player.name ?? player.handle ?? player.user_id}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {loading && <div className="card sk-loading">{t('بنحسب الخريطة…')}</div>}

      {!loading && error && (
        <div className="card sk-empty">
          <p className="sk-empty__title">{t('مش قادر أجيب التحليل دلوقتي')}</p>
          <p className="sk-empty__body">{t('جرّب تحديث الصفحة بعد لحظة.')}</p>
        </div>
      )}

      {!loading && !error && source === 'contest' && !activePlayer && contestList.length === 0 && (
        <div className="card sk-empty">
          <p className="sk-empty__title">{t('مفيش مسابقات متاحة للتحليل.')}</p>
          <Link to="/practice" className="btn btn--secondary btn--sm">
            {t('ابدأ محاكاة تدريبية')}
          </Link>
        </div>
      )}

      {!loading && !error && source === 'contest' && !activePlayer && contestList.length > 0 && (
        <div className="card sk-empty">
          <p className="sk-empty__title">{t('مفيش تسليمات في المسابقة دي لسه.')}</p>
        </div>
      )}

      {!loading && !error && body}
    </AppShell>
  );
}
