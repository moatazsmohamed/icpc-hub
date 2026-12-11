import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { difficultyAr } from '../lib/uiMaps.js';
import { listProblems } from '../lib/endpoints.js';
import { problemListFromApi } from '../lib/adapters.js';
import { useResource } from '../lib/hooks.js';
import { LEVELS, STEPS, firstTip, savedLevel, saveLevel, starterPicks } from '../lib/onboarding.js';
import { IconCheck, IconArrow, IconSpark, IconTarget, IconBolt } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/onboarding.css';

/**
 * صفحة البداية للطالب الجديد: يعني إيه المنصة، يختار مستواه، ويطلع له
 * 3 مسائل يبدأ بيهم فورًا مع نصيحة أولى. كل مسار هنا بيوصّل لصفحة شغالة.
 */
async function loadBank() {
  const list = await listProblems();
  return problemListFromApi({ list, mine: { items: [] }, board: null });
}

export default function Start() {
  const t = useT();
  const { data, loading, error, reload } = useResource(loadBank);
  const [level, setLevel] = useState('beginner');

  useEffect(() => {
    const stored = savedLevel(window.localStorage);
    if (stored) setLevel(stored);
  }, []);

  function pick(next) {
    setLevel(next);
    saveLevel(window.localStorage, next);
  }

  const items = data?.items ?? [];
  const picks = starterPicks(items, level, 3);
  const current = LEVELS.find((item) => item.key === level) ?? LEVELS[0];

  return (
    <AppShell title={t('ابدأ من هنا')} crumb="ابدأ من هنا">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('ابدأ من هنا')}</h1>
          <p className="page-sub">
            {t('خمس دقائق تفهم فيها المنصة، وتطلع بأول مسألة مناسبة لمستواك.')}
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/problems" className="btn btn--primary btn--sm">
            {t('بنك المسائل')}
            <IconArrow width={15} height={15} />
          </Link>
        </div>
      </div>

      <section className="start-steps" aria-labelledby="start-steps-title">
        <h2 className="start-h2" id="start-steps-title">
          <IconBolt width={17} height={17} />
          {t('المنصة بتشتغل إزاي')}
        </h2>
        <ol className="start-steps__list">
          {STEPS.map((step, index) => (
            <li className="start-step" key={step.title}>
              <span className="start-step__num">{index + 1}</span>
              <div>
                <h3 className="start-step__title">{t(step.title)}</h3>
                <p className="start-step__body">{t(step.body)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="start-level" aria-labelledby="start-level-title">
        <h2 className="start-h2" id="start-level-title">
          <IconTarget width={17} height={17} />
          {t('مستواك إيه دلوقتي؟')}
        </h2>
        <div className="start-level__grid" role="radiogroup" aria-labelledby="start-level-title">
          {LEVELS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={item.key === level}
              className={'start-level__card' + (item.key === level ? ' is-on' : '')}
              onClick={() => pick(item.key)}
            >
              <span className="start-level__label">
                {item.key === level && <IconCheck width={15} height={15} />}
                {t(item.label)}
              </span>
              <span className="start-level__blurb">{t(item.blurb)}</span>
            </button>
          ))}
        </div>
        <div className="start-tip">
          <IconSpark width={16} height={16} />
          <p>{t(firstTip(level))}</p>
        </div>
      </section>

      <section className="start-picks" aria-labelledby="start-picks-title" aria-busy={loading}>
        <h2 className="start-h2" id="start-picks-title">
          <IconCheck width={17} height={17} />
          {t('أول 3 مسائل ليك')}
        </h2>
        <p className="start-picks__note">
          {t('كلها {level} ومن مواضيع مختلفة — ابدأ بأي واحدة.', { level: t(current.label) })}
        </p>
        {loading ? (
          <p className="start-picks__empty" role="status" aria-live="polite">
            {t('جاري تحميل المسائل…')}
          </p>
        ) : error ? (
          <div className="start-picks__empty" role="alert">
            <p>{t('المسائل مش متاحة دلوقتي. جرّب تاني.')}</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={reload}>
              {t('حاول تاني')}
            </button>
          </div>
        ) : picks.length === 0 ? (
          <p className="start-picks__empty">{t('مفيش مسائل متاحة للمستوى ده دلوقتي.')}</p>
        ) : (
          <ol className="start-picks__list">
            {picks.map((problem, index) => (
              <li className="start-pick" key={problem.slug ?? problem.id}>
                <span className="start-pick__num">{index + 1}</span>
                <Link to={`/problem/${problem.slug ?? problem.id}`} className="start-pick__title">
                  {problem.title}
                </Link>
                <span className={'start-pick__diff start-pick__diff--' + problem.difficulty}>
                  {t(difficultyAr[problem.difficulty] ?? problem.difficulty)}
                </span>
                <span className="start-pick__topic">{t(problem.topic)}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="start-picks__actions">
          <Link to="/problems" className="btn btn--secondary btn--sm">
            {t('شوف البنك كله')}
          </Link>
          <Link to="/submissions" className="btn btn--secondary btn--sm">
            {t('سجل التسليمات')}
          </Link>
          <Link to="/practice" className="btn btn--secondary btn--sm">
            {t('ابدأ محاكاة تدريبية')}
          </Link>
        </div>
      </section>
    </AppShell>
  );
}
