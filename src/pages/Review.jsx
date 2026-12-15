import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { getSession } from '../lib/session.js';
import { listAllProblems, mySubmissions } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { difficultyAr } from '../lib/uiMaps.js';
import {
  buildReviewQueue,
  clearReviewSnooze,
  dueLabel,
  readReviewStore,
  relatedProblems,
  snoozeReview,
} from '../lib/reviewQueue.js';
import { IconCheck, IconClock, IconTarget, IconTrophy } from '../components/Icons';
import { useLanguage, useT } from '../i18n/index.js';
import '../styles/review.css';

const STORAGE = typeof window === 'undefined' ? null : window.localStorage;

/** عنوان المسألة بلغة الواجهة: الإنجليزي لو موجود، وإلا العربي. */
const titleOf = (item, lang) => (lang === 'en' ? item?.titleEn || item?.title : item?.title) || '';

function statusText(item, now, t) {
  const label = dueLabel(item, now);
  if (!label) return '';
  if (label.kind === 'today') return t('مستحقة النهارده');
  if (label.kind === 'snoozed') {
    return label.days === 1
      ? t('مؤجلة لبكرة')
      : t('مؤجلة — هترجع بعد {n} يوم', { n: label.days });
  }
  if (label.kind === 'late') {
    if (label.days === 1) return t('متأخرة يوم');
    if (label.days === 2) return t('متأخرة يومين');
    if (label.days <= 10) return t('متأخرة {n} أيام', { n: label.days });
    return t('متأخرة {n} يوم', { n: label.days });
  }
  if (label.days === 1) return t('بكرة');
  if (label.days === 2) return t('بعد يومين');
  if (label.days <= 10) return t('بعد {n} أيام', { n: label.days });
  return t('بعد {n} يوم', { n: label.days });
}

/**
 * مراجعة اليوم: المفاهيم اللي الطالب غلط فيها بترجعله على فترات متباعدة.
 *
 * الشاشة صغيرة عن قصد: اللي مستحق النهارده، والمفاهيم اللي وراه، واللي جاي.
 * كل الحساب من سجل التسليمات الحقيقي + محاولات محفوظة على الجهاز، فمفيش أي
 * جدول جديد على السيرفر. التفاصيل في src/lib/reviewQueue.js.
 */
export default function Review() {
  const t = useT();
  const lang = useLanguage();
  const user = getSession()?.user ?? null;
  const signedIn = Boolean(user);

  const [store, setStore] = useState(() => readReviewStore(STORAGE));
  const [now, setNow] = useState(() => Date.now());

  // «النهارده» بتتغيّر لو الصفحة فضلت مفتوحة لحد نص الليل أو رجع لها المستخدم.
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(refresh, 5 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, []);

  const { data: mine, loading: loadingSubs, error: subsError } = useResource(
    () => mySubmissions(100),
    { deps: [user?.id], enabled: signedIn },
  );

  // البنك بيدي اسم المسألة والمفهوم (الموضوع). لو مش متاح (أوفلاين مثلًا)
  // بنكمّل ببيانات المسألة اللي اتسجلت مع المحاولة نفسها.
  const { data: bank } = useResource(
    () => listAllProblems().catch(() => ({ items: [] })),
    { enabled: signedIn },
  );

  const queue = useMemo(
    () =>
      buildReviewQueue({
        submissions: mine?.items ?? [],
        problems: bank?.items ?? [],
        attempts: store.attempts,
        snoozes: store.snoozes,
        now,
      }),
    [mine, bank, store, now],
  );

  const relatedFor = (item) =>
    relatedProblems({
      topic: item.topic,
      problemId: item.problemId,
      problems: bank?.items ?? [],
      limit: 2,
    });

  function snooze(item) {
    setStore(snoozeReview(STORAGE, item.problemId, 1, Date.now()));
  }

  function unsnooze(item) {
    setStore(clearReviewSnooze(STORAGE, item.problemId));
  }

  const head = (
    <div className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">{t('مراجعة اليوم')}</h1>
        <p className="page-sub">
          {t('المفاهيم اللي غلطت فيها بترجعلك على فترات — بعد يوم، بعد أسبوع، بعد شهر — لحد ما تحلها صح.')}
        </p>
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
      <AppShell title={t('مراجعة اليوم')} crumb="مراجعة اليوم">
        {head}
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('سجّل دخولك الأول عشان تشوف مراجعة اليوم — بتتبني من سجل تسليماتك.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  const loading = loadingSubs && !mine;

  return (
    <AppShell title={t('مراجعة اليوم')} crumb="مراجعة اليوم">
      {head}

      <section className="rv-stats" aria-label={t('ملخص المراجعة')}>
        <div className="rv-stat">
          <span className="rv-stat__num">{queue.counts.due}</span>
          <span className="rv-stat__label">{t('مستحقة النهارده')}</span>
        </div>
        <div className="rv-stat">
          <span className="rv-stat__num">{queue.counts.upcoming}</span>
          <span className="rv-stat__label">{t('بعد كده')}</span>
        </div>
        <div className="rv-stat">
          <span className="rv-stat__num">{queue.counts.snoozed}</span>
          <span className="rv-stat__label">{t('مؤجلة')}</span>
        </div>
      </section>

      {loading && (
        <div className="card empty" role="status">
          {t('جاري تحميل سجل تسليماتك…')}
        </div>
      )}

      {subsError && !mine && (
        <p className="rv-note" role="status">
          {t('مش قادر أجيب سجل تسليماتك دلوقتي — دي المراجعات المحفوظة على الجهاز.')}
        </p>
      )}

      <section className="rv-due" aria-labelledby="rv-due-title">
        <h2 className="rv-h2" id="rv-due-title">
          <IconTarget width={17} height={17} />
          {t('مستحق النهارده')}
        </h2>

        {!loading && queue.due.length === 0 && (
          <div className="card empty">
            <p style={{ margin: '0 0 8px', lineHeight: 1.9 }}>{t('مفيش مراجعة مستحقة النهارده.')}</p>
            <p style={{ margin: 0, lineHeight: 1.9, color: 'var(--muted)' }}>
              {t('أول ما تغلط في مسألة بتدخل هنا، ولما تحلها صح بتخرج.')}
            </p>
          </div>
        )}

        {queue.due.map((item) => {
          const related = relatedFor(item);
          return (
            <article className="rv-card" key={item.problemId}>
              <div className="rv-card__head">
                <div className="rv-card__title">
                  {item.slug ? (
                    <Link to={`/problem/${item.slug}`}>{titleOf(item, lang) || item.slug}</Link>
                  ) : (
                    titleOf(item, lang) || t('مسألة')
                  )}
                  <span className="rv-card__status">{statusText(item, now, t)}</span>
                </div>
                <div className="rv-card__meta">
                  {item.topic && <span className="tag">{t(item.topic)}</span>}
                  {item.difficulty && (
                    <span className={'badge badge--' + String(item.difficulty).toLowerCase()}>
                      {t(difficultyAr[item.difficulty] ?? item.difficulty)}
                    </span>
                  )}
                  <span className="rv-card__attempts">
                    {t('{n} محاولة غلط على المسألة', { n: item.wrongAttempts })}
                  </span>
                </div>
              </div>

              {related.length > 0 && (
                <p className="rv-card__related">
                  <span>{t('من نفس المفهوم:')}</span>{' '}
                  {related.map((problem, index) => (
                    <span key={problem.id}>
                      {index > 0 ? ' · ' : ''}
                      <Link to={`/problem/${problem.slug}`}>{titleOf(problem, lang)}</Link>
                    </span>
                  ))}
                </p>
              )}

              <div className="rv-card__actions">
                {item.slug && (
                  <Link to={`/problem/${item.slug}`} className="btn btn--primary btn--sm">
                    {t('افتح المسألة')}
                  </Link>
                )}
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => snooze(item)}>
                  <IconClock width={14} height={14} />
                  {t('أجّل للغد')}
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {queue.byConcept.length > 0 && (
        <section className="rv-concepts" aria-labelledby="rv-concepts-title">
          <h2 className="rv-h2" id="rv-concepts-title">
            <IconTrophy width={17} height={17} />
            {t('المفاهيم اللي محتاجة مراجعة')}
          </h2>
          <ul className="rv-concept-list">
            {queue.byConcept.map((bucket) => (
              <li key={bucket.concept || 'none'} className="rv-concept">
                <span className="rv-concept__name">{bucket.concept ? t(bucket.concept) : t('بدون موضوع')}</span>
                <span className="rv-concept__count">
                  {t('{n} مسألة', { n: bucket.items.length })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {queue.upcoming.length > 0 && (
        <section className="rv-upcoming" aria-labelledby="rv-upcoming-title">
          <h2 className="rv-h2" id="rv-upcoming-title">
            <IconClock width={17} height={17} />
            {t('بعد كده')}
          </h2>
          <ul className="rv-upcoming__list">
            {queue.upcoming.map((item) => (
              <li key={item.problemId}>
                <span className="rv-upcoming__title">
                  {item.slug ? (
                    <Link to={`/problem/${item.slug}`}>{titleOf(item, lang) || item.slug}</Link>
                  ) : (
                    titleOf(item, lang)
                  )}
                </span>
                {item.topic && <span className="tag">{t(item.topic)}</span>}
                <span className="rv-upcoming__when">{statusText(item, now, t)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {queue.snoozed.length > 0 && (
        <section className="rv-upcoming" aria-labelledby="rv-snoozed-title">
          <h2 className="rv-h2" id="rv-snoozed-title">
            <IconClock width={17} height={17} />
            {t('مؤجلة')}
          </h2>
          <ul className="rv-upcoming__list">
            {queue.snoozed.map((item) => (
              <li key={item.problemId}>
                <span className="rv-upcoming__title">
                  {item.slug ? (
                    <Link to={`/problem/${item.slug}`}>{titleOf(item, lang) || item.slug}</Link>
                  ) : (
                    titleOf(item, lang)
                  )}
                </span>
                <span className="rv-upcoming__when">{statusText(item, now, t)}</span>
                <button type="button" className="rv-link-btn" onClick={() => unsnooze(item)}>
                  {t('شيل التأجيل')}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rv-how" aria-labelledby="rv-how-title">
        <h2 className="rv-h2" id="rv-how-title">
          <IconCheck width={17} height={17} />
          {t('إزاي المراجعة شغالة')}
        </h2>
        <ul className="rv-how__list">
          <li>{t('بعد أول غلطة في مسألة، المسألة بترجعلك بعد يوم.')}</li>
          <li>{t('لو غلطت فيها تاني، بترجع بعد أسبوع.')}</li>
          <li>{t('لو غلطت تالتة، بترجع بعد شهر.')}</li>
          <li>{t('أول ما تحلها صح بتخرج من القائمة — ولو غلطت فيها بعد كده بترجع من أول السلم.')}</li>
        </ul>
        <p className="rv-note">
          {t('الحساب كله من سجل تسليماتك على المنصة، والتأجيل محفوظ على جهازك بس.')}
        </p>
      </section>
    </AppShell>
  );
}
