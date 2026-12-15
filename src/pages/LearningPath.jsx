import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { getSession } from '../lib/session.js';
import { getLearningPath } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { normalisePath, topicStatus } from '../lib/learningPath.js';
import { difficultyAr } from '../lib/uiMaps.js';
import { IconTarget, IconBolt, IconArrow, IconTrophy } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/path.css';

/**
 * مسار التعلّم: تقدّمك في كل موضوع، وأضعف موضوع تبدأ منه النهارده، والمسائل
 * المقترحة اللي بعده. الأرقام كلها من `/api/graph/path` — مسائل محلولة فعلية،
 * مش تقديرات.
 */
export default function LearningPath() {
  const t = useT();
  const signedIn = Boolean(getSession()?.user);

  const { data, loading, error, reload } = useResource(() => getLearningPath(), {
    enabled: signedIn,
    deps: [signedIn],
  });
  const path = normalisePath(data);

  const head = (
    <div className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">{t('مسار التعلّم')}</h1>
        <p className="page-sub">{t('تقدّمك في كل موضوع، وأضعف موضوع تبدأ منه النهارده.')}</p>
      </div>
      <div className="page-head__actions">
        <Link to="/problems" className="btn btn--secondary btn--sm">
          {t('بنك المسائل')}
        </Link>
      </div>
    </div>
  );

  if (!signedIn) {
    return (
      <AppShell title={t('مسار التعلّم')} crumb="مسار التعلّم">
        {head}
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('سجّل دخولك عشان تشوف مسارك — المسار بيتبني من مسائلك المحلولة.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={t('مسار التعلّم')} crumb="مسار التعلّم">
      {head}

      {loading && <p className="lp-note">{t('جاري تحميل مسارك…')}</p>}

      {error && !loading && (
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>{t('مسارك مش متاح دلوقتي. جرّب تاني.')}</p>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => reload()}>
            {t('جرّب تاني')}
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="lp-overall" aria-labelledby="lp-overall-title">
            <h2 className="lp-h2" id="lp-overall-title">
              <IconTrophy width={17} height={17} />
              {t('حليت {s} من {n} مسألة', { s: path.solved, n: path.total })}
            </h2>
            <div className="lp-bar" role="img" aria-label={t('{p}% مكتمل', { p: path.percent })}>
              <span className="lp-bar__fill" style={{ width: `${path.percent}%` }} />
            </div>
            <p className="lp-note">{t('{p}% من البنك المنشور', { p: path.percent })}</p>
          </section>

          {path.next.length > 0 && (
            <section className="lp-next" aria-labelledby="lp-next-title">
              <h2 className="lp-h2" id="lp-next-title">
                <IconBolt width={17} height={17} />
                {t('ابدأ من هنا')}
              </h2>
              {path.weakestTopic && (
                <p className="lp-note">
                  {t('أضعف موضوع عندك: {topic}', { topic: path.weakestTopic })}
                </p>
              )}
              <ul className="lp-next__list">
                {path.next.map((problem) => (
                  <li className="lp-next__item" key={problem.slug ?? problem.id}>
                    <span className="lp-next__title">{problem.title}</span>
                    <span className={'pr-diff pr-diff--' + (problem.difficulty ?? '')}>
                      {problem.difficulty ? t(difficultyAr[problem.difficulty] ?? problem.difficulty) : '—'}
                    </span>
                    <span className="lp-next__topic">{problem.topic ?? ''}</span>
                    <Link to={`/problem/${problem.slug ?? problem.id}`} className="lp-next__link">
                      {t('افتح المسألة')}
                      <IconArrow width={14} height={14} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="lp-topics" aria-labelledby="lp-topics-title">
            <h2 className="lp-h2" id="lp-topics-title">
              <IconTarget width={17} height={17} />
              {t('تقدّمك بالموضوع')}
            </h2>
            {path.topics.length === 0 ? (
              <p className="lp-note">{t('مفيش مواضيع في البنك لسه.')}</p>
            ) : (
              <div className="lp-grid">
                {path.topics.map((row) => (
                  <div className={'lp-topic lp-topic--' + topicStatus(row)} key={row.topic}>
                    <div className="lp-topic__head">
                      <span className="lp-topic__name">{row.topic}</span>
                      <span className="lp-topic__num">
                        {t('{s} من {n}', { s: row.solved, n: row.total })}
                      </span>
                    </div>
                    <div className="lp-bar lp-bar--sm">
                      <span className="lp-bar__fill" style={{ width: `${row.percent}%` }} />
                    </div>
                    <div className="lp-topic__foot">
                      <span>{t('{p}% مكتمل', { p: row.percent })}</span>
                      <Link to={`/problems?topic=${encodeURIComponent(row.topic)}`} className="lp-topic__link">
                        {t('مسائل الموضوع')}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {path.strongestTopic && (
              <p className="lp-note">{t('أقوى موضوع عندك: {topic}', { topic: path.strongestTopic })}</p>
            )}
          </section>
        </>
      )}
    </AppShell>
  );
}
