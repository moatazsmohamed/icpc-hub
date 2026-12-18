import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { getSession } from '../lib/session.js';
import { getContest, listContests, mySubmissions } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { readPracticeSession } from '../lib/practice.js';
import { postMortem, sessionFromContest } from '../lib/postMortem.js';
import { difficultyAr } from '../lib/uiMaps.js';
import { IconTarget, IconTrophy, IconAlert, IconArrow } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/practice.css';
import '../styles/postmortem.css';
import { analysisCoverage } from '../lib/analysisCoverage.js';

const STORAGE = typeof window === 'undefined' ? null : window.localStorage;

/**
 * تحليل بعد المسابقة: بياخد نتيجة مسابقة حقيقية (أو جولة محاكاة محفوظة) ويطلع
 * منها خلاصة عملية — حليت إيه، ضيّعت وقتك فين، وأنهي مواضيع تذاكرها بعدين.
 */
export default function PostMortem() {
  const t = useT();
  const signedIn = Boolean(getSession()?.user);
  const practice = useMemo(() => readPracticeSession(STORAGE), []);
  const [source, setSource] = useState(practice ? 'practice' : 'contest');
  const [slug, setSlug] = useState(null);

  const contests = useResource(() => listContests(), { enabled: signedIn, deps: [signedIn] });
  const contestList = contests.data?.items ?? [];
  // الافتراضي: آخر مسابقة **خلصت**. القايمة جاية مرتبة بالأحدث بداية، فاللي
  // جاي بكرة كان بيتحط افتراضيًا، ومسائله لسه مقفولة، فالصفحة تطلع فاضية
  // من غير ما تقول ليه.
  const defaultContest =
    contestList.find((item) => Date.parse(item.end_time ?? '') <= Date.now()) ?? contestList[0] ?? null;
  const activeSlug = slug ?? defaultContest?.slug ?? null;
  const activeContest = contestList.find((item) => item.slug === activeSlug) ?? null;
  const contestNotStarted = Boolean(
    activeContest && Date.parse(activeContest.start_time ?? '') > Date.now(),
  );

  const detail = useResource(
    () => (activeSlug && source === 'contest' ? getContest(activeSlug) : Promise.resolve(null)),
    { enabled: signedIn && source === 'contest' && Boolean(activeSlug), deps: [activeSlug, source, signedIn] },
  );
  const mine = useResource(
    () => (signedIn ? mySubmissions(100) : Promise.resolve({ items: [] })),
    { enabled: signedIn, deps: [signedIn] },
  );

  const session = source === 'practice' ? practice : sessionFromContest(detail.data?.contest ?? null);
  const result = useMemo(
    () => (session ? postMortem({ session, submissions: mine.data?.items ?? [] }) : null),
    [session, mine.data],
  );
  // التحليل بيتبني على آخر ١٠٠ تسليم — بنقول للطالب لما يكون فيه أقدم مش داخل.
  const coverage = analysisCoverage({
    shown: mine.data?.items?.length ?? 0,
    total: mine.data?.total ?? null,
  });

  const head = (
    <div className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">{t('تحليل بعد المسابقة')}</h1>
        <p className="page-sub">
          {t('بعد ما الجولة تخلص: حليت إيه، ضيّعت وقتك فين، وأنهي مواضيع تذاكرها بعدين.')}
        </p>
      </div>
      <div className="page-head__actions">
        <Link to="/practice" className="btn btn--secondary btn--sm">
          {t('محاكاة تدريبية')}
        </Link>
      </div>
    </div>
  );

  if (!signedIn) {
    return (
      <AppShell title={t('تحليل بعد المسابقة')} crumb="تحليل بعد المسابقة">
        {head}
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('سجّل دخولك عشان نشوف نتيجتك في المسابقة — التحليل بيتبني من تسليماتك الحقيقية.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={t('تحليل بعد المسابقة')} crumb="تحليل بعد المسابقة">
      {head}

      <section className="pm-source" aria-label={t('اختار الجولة')}>
        <span className="pr-field__label">{t('اختار الجولة')}</span>
        <div className="chips">
          {practice && (
            <button
              type="button"
              className={`chip ${source === 'practice' ? 'chip--active' : ''}`}
              onClick={() => setSource('practice')}
            >
              {t('محاكاة تدريبية')}
            </button>
          )}
          <button
            type="button"
            className={`chip ${source === 'contest' ? 'chip--active' : ''}`}
            onClick={() => setSource('contest')}
          >
            {t('مسابقة')}
          </button>
        </div>
        {source === 'contest' && contestList.length > 1 && (
          <select
            className="pm-select"
            value={activeSlug ?? ''}
            onChange={(event) => setSlug(event.target.value)}
            aria-label={t('اختار المسابقة')}
          >
            {contestList.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        )}
      </section>

      {!session && (
        <p className="pr-note">
          {source === 'practice'
            ? t('مفيش جولة محاكاة محفوظة. ابدأ جولة من صفحة المحاكاة وهتلاقي تحليلها هنا.')
            : contestNotStarted
              ? t('الجولة دي لسه مابدأتش — مسائلها مقفولة، والتحليل بيظهر بعد ما تبدأ.')
              : t('مفيش مسابقة متاحة للتحليل دلوقتي.')}
        </p>
      )}

      {session && result && (
        <>
          {coverage.truncated && (
            <p className="pr-note" role="status">
              {t('التحليل مبني على آخر {shown} تسليم من إجمالي {total} — محاولات أقدم من كده مش داخلة في الحساب.', {
                shown: coverage.shown,
                total: coverage.total,
              })}
            </p>
          )}
          <section className="pr-summary" aria-label={t('النتيجة')}>
            <div className="pr-summary__stat">
              <span className="pr-summary__num">
                {result.score.solved}/{result.score.total}
              </span>
              <span className="pr-summary__label">{t('مسائل محلولة')}</span>
            </div>
            <div className="pr-summary__stat">
              <span className="pr-summary__num">{result.percent}%</span>
              <span className="pr-summary__label">{t('نسبة الإنجاز')}</span>
            </div>
            <div className="pr-summary__stat">
              <span className="pr-summary__num">{result.score.penalty}</span>
              <span className="pr-summary__label">{t('الجزاء (دقيقة)')}</span>
            </div>
          </section>

          <section className="pm-card" aria-labelledby="pm-signals-title">
            <h2 className="pr-h2" id="pm-signals-title">
              <IconAlert width={17} height={17} />
              {t('الخلاصة')}
            </h2>
            <ul className="pm-signals">
              {result.signals.map((signal, index) => (
                <li key={signal.key + '-' + index}>
                  {signal.key === 'all-solved' && t('حليتوا كل مسائل الجولة — المستوى اللي بعده أحسن.')}
                  {signal.key === 'untried' &&
                    (signal.count === 1
                      ? t('مسألة واحدة ماوصلتوهاش خالص — دي أرخص نقطة تبدأوا بيها المرة الجاية.')
                      : t('{n} مسائل ماوصلتوهاش خالص — دي أرخص نقطة تبدأوا بيها المرة الجاية.', { n: signal.count }))}
                  {signal.key === 'attempted' &&
                    (signal.count === 1
                      ? t('مسألة واحدة اتحاولت ومااتحلتش — راجعوا فكرة الحل قبل الكود.')
                      : t('{n} مسائل اتحاولت ومااتحلتش — راجعوا فكرة الحل قبل الكود.', { n: signal.count }))}
                  {signal.key === 'retried' &&
                    t('مسألة {code} خدت {attempts} محاولات — غالبًا مشكلة في قراءة الشرط أو حالة حدّية.', {
                      code: signal.code,
                      attempts: signal.attempts,
                    })}
                  {signal.key === 'slowest' &&
                    t('أطول مسألة في الحل كانت {code} ({minutes} دقيقة) — شوفوا تقرير المحاولات بتاعها.', {
                      code: signal.code,
                      minutes: signal.minutes,
                    })}
                </li>
              ))}
              {result.signals.length === 0 && <li>{t('مفيش إشارات واضحة — التسليمات لسه قليلة على تحليل مفيد.')}</li>}
            </ul>
          </section>

          {result.focus.length > 0 && (
            <section className="pm-card" aria-labelledby="pm-focus-title">
              <h2 className="pr-h2" id="pm-focus-title">
                <IconTarget width={17} height={17} />
                {t('مواضيع تذاكروها بعدين')}
              </h2>
              <ul className="pr-breakdown__list">
                {result.focus.map((row) => (
                  <li key={'focus-' + row.key}>
                    <span>{row.key}</span>
                    <span className="pr-breakdown__num">
                      {t('{s} من {n}', { s: row.solved, n: row.total })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="pr-table-wrap" aria-labelledby="pm-table-title">
            <h2 className="pr-h2" id="pm-table-title">
              <IconTrophy width={17} height={17} />
              {t('مسألة بمسألة')}
            </h2>
            <div className="pr-table" role="table" aria-label={t('مسألة بمسألة')}>
              <div className="pr-row pr-row--head" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">{t('المسألة')}</span>
                <span role="columnheader">{t('المستوى')}</span>
                <span role="columnheader">{t('الحالة')}</span>
                <span role="columnheader">{t('محاولات')}</span>
                <span role="columnheader">{t('وقت الحل')}</span>
                <span role="columnheader" />
              </div>
              {result.score.rows.map((row) => (
                <div className="pr-row" role="row" key={row.code + '-' + (row.slug ?? row.id)}>
                  <span className="pr-row__code" role="cell">
                    {row.code}
                  </span>
                  <span className="pr-row__title" role="cell">
                    {row.title}
                  </span>
                  <span role="cell" className={'pr-diff pr-diff--' + (row.difficulty ?? '')}>
                    {row.difficulty ? t(difficultyAr[row.difficulty] ?? row.difficulty) : '—'}
                  </span>
                  <span role="cell">
                    <span className={'pr-status pr-status--' + row.status}>
                      {row.status === 'solved'
                        ? t('محلولة')
                        : row.status === 'attempted'
                          ? t('من غير حل')
                          : t('لسه')}
                    </span>
                  </span>
                  <span role="cell">{row.attempts || '—'}</span>
                  <span role="cell">{row.status === 'solved' ? t('{n} دقيقة', { n: row.solveMinutes }) : '—'}</span>
                  <span role="cell">
                    {row.slug ? (
                      <Link to={`/problem/${row.slug}`} className="pr-open">
                        {t('افتح المسألة')}
                        <IconArrow width={13} height={13} />
                      </Link>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
            <p className="pr-note">{t('افتح أي مسألة ماتحلتش — تحت كل واحدة مصادر للتعلم وكارت «اللي بعدها».')}</p>
          </section>
        </>
      )}
    </AppShell>
  );
}
