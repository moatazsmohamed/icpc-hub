import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { getSession } from '../lib/session.js';
import { listAllProblems, mySubmissions } from '../lib/endpoints.js';
import { useResource } from '../lib/hooks.js';
import { difficultyAr } from '../lib/uiMaps.js';
import {
  COUNTS,
  DURATIONS,
  MIXES,
  REHEARSAL,
  clearPracticeSession,
  createPracticeSession,
  formatClock,
  pickPracticeProblems,
  pickRehearsalProblems,
  practiceBreakdown,
  practiceScoreState,
  readPracticeSession,
  remainingSeconds,
  savePracticeSession,
  scorePractice,
} from '../lib/practice.js';
import { IconBolt, IconClock, IconTarget, IconTrophy } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/practice.css';

const STORAGE = typeof window === 'undefined' ? null : window.localStorage;

function mixLabel(mix, t) {
  return mix === 'mixed' ? t('منوّع') : t(difficultyAr[mix] ?? mix);
}

/**
 * محاكاة تدريبية شخصية: جولة بتايمر على مسائل من البنك، ونتيجتها بتتحسب من
 * تسليمات الطالب الحقيقية بنفس قواعد ICPC. كل الحساب في المتصفح من بيانات
 * موجودة أصلًا — مفيش جدول جديد ولا مسابقة محتاجة نشر.
 */
export default function Practice() {
  const t = useT();
  const user = getSession()?.user ?? null;
  const signedIn = Boolean(user);

  const [session, setSession] = useState(() => readPracticeSession(STORAGE));
  const [now, setNow] = useState(() => Date.now());
  const [params] = useSearchParams();
  const [setup, setSetup] = useState({
    duration: 90,
    count: 4,
    mix: 'mixed',
    topic: params.get('topic') || 'all',
  });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [stored, setStored] = useState(true);

  const running = Boolean(session) && !session.finishedAt && remainingSeconds(session, now) > 0;
  const finished = Boolean(session) && !running;

  // عداد كل ثانية — بيتوقف لما الجولة تخلص.
  useEffect(() => {
    if (!session || session.finishedAt) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  // الوقت خلص: بنقفل الجولة عند نهايتها الحقيقية بدل ما العداد يفضل يلف.
  useEffect(() => {
    if (!session || session.finishedAt) return;
    if (remainingSeconds(session, now) > 0) return;
    const closed = { ...session, finishedAt: session.endsAt };
    setSession(closed);
    savePracticeSession(STORAGE, closed);
  }, [now, session]);

  // لو طلب السجل فشل، مينفعش نعرض «حليت ٠» كأنها الحقيقة — بنسيب الخطأ
  // يوصل للصفحة عشان تقول للطالب إن الرقم ناقص.
  const { data: mine, error: mineError, loading: mineLoading, reload: reloadMine } = useResource(
    () => (signedIn && session ? mySubmissions(100) : Promise.resolve({ items: [] })),
    { deps: [signedIn, session?.id], pollMs: running ? 15000 : 0, enabled: signedIn && Boolean(session) },
  );

  const scoreState = practiceScoreState({ signedIn, session, error: mineError, data: mine, loading: mineLoading });

  const score = useMemo(
    () => scorePractice({ session, submissions: mine?.items ?? [] }),
    [session, mine],
  );

  const breakdown = useMemo(
    () => (session?.mode === 'rehearsal' ? practiceBreakdown(score.rows) : null),
    [session?.mode, score.rows],
  );

  // «محاكاة التجربة الأخيرة»: جولة كاملة بنفس شكل المسابقة الحقيقية — مسائل
  // بتوزيع جولة ICPC من البنك نفسه، وتايمر ٥ ساعات، والنتيجة من التسليمات
  // الحقيقية بنفس قواعد المسابقة.
  async function startRehearsal() {
    setStarting(true);
    setStartError(null);
    try {
      const bank = await listAllProblems();
      const problems = pickRehearsalProblems(bank?.items ?? [], { seed: Date.now() });
      if (problems.length < REHEARSAL.count) {
        setStartError(t('البنك مش فيه مسائل كفاية للتجربة الأخيرة دلوقتي.'));
        return;
      }
      const created = createPracticeSession({
        problems,
        durationMinutes: REHEARSAL.durationMinutes,
        now: Date.now(),
        mode: 'rehearsal',
      });
      setStored(savePracticeSession(STORAGE, created));
      setSession(created);
      setNow(Date.now());
    } catch {
      setStartError(t('البنك مش متاح دلوقتي. جرّب تاني.'));
    } finally {
      setStarting(false);
    }
  }

  async function start() {
    setStarting(true);
    setStartError(null);
    try {
      const bank = await listAllProblems();
      const problems = pickPracticeProblems(bank?.items ?? [], {
        difficulty: setup.mix,
        topic: setup.topic,
        count: setup.count,
        seed: Date.now(),
      });
      if (!problems.length) {
        setStartError(t('مفيش مسائل كافية في البنك للمستوى ده.'));
        return;
      }
      const created = createPracticeSession({
        problems,
        durationMinutes: setup.duration,
        now: Date.now(),
      });
      setStored(savePracticeSession(STORAGE, created));
      setSession(created);
      setNow(Date.now());
    } catch {
      setStartError(t('البنك مش متاح دلوقتي. جرّب تاني.'));
    } finally {
      setStarting(false);
    }
  }

  function finish() {
    if (!session) return;
    const closed = { ...session, finishedAt: Math.min(Date.now(), session.endsAt) };
    setSession(closed);
    savePracticeSession(STORAGE, closed);
  }

  function reset() {
    clearPracticeSession(STORAGE);
    setSession(null);
    setStartError(null);
  }

  const head = (
    <div className="page-head">
      <div className="page-head__text">
        <h1 className="page-title">{t('محاكاة تدريبية')}</h1>
        <p className="page-sub">
          {t('جولة بتايمر على مسائل من البنك، بترتيب ICPC — من غير ما تستنى مسابقة منشورة.')}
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
      <AppShell title={t('محاكاة تدريبية')} crumb="محاكاة تدريبية">
        {head}
        <div className="card empty">
          <p style={{ margin: '0 0 14px', lineHeight: 1.9 }}>
            {t('سجّل دخولك الأول عشان تبدأ محاكاة — النتيجة بتتحسب من تسليماتك الحقيقية.')}
          </p>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title={t('محاكاة تدريبية')} crumb="محاكاة تدريبية">
      {head}

      {!session && (
        <section className="pr-rehearsal" aria-labelledby="pr-rehearsal-title">
          <div className="pr-rehearsal__text">
            <h2 className="pr-h2" id="pr-rehearsal-title">
              <IconTrophy width={17} height={17} />
              {t('محاكاة التجربة الأخيرة')}
            </h2>
            <p className="pr-rehearsal__sub">
              {t(
                'جولة كاملة بنفس شكل المسابقة: ١٢ مسألة بتوزيع جولة ICPC (٣ سهل · ٥ متوسط · ٤ صعب) في ٥ ساعات، والنتيجة بنفس قواعد الترتيب.',
              )}
            </p>
          </div>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={startRehearsal}
            disabled={starting}
          >
            <IconBolt width={15} height={15} />
            {starting ? t('جاري تجهيز الجولة…') : t('ابدأ التجربة الأخيرة')}
          </button>
        </section>
      )}

      {!session && (
        <section className="pr-setup" aria-labelledby="pr-setup-title">
          <h2 className="pr-h2" id="pr-setup-title">
            <IconTarget width={17} height={17} />
            {t('ظبط الجولة')}
          </h2>

          <div className="pr-field">
            <span className="pr-field__label">{t('اختار المدة')}</span>
            <div className="chips">
              {DURATIONS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  className={`chip ${setup.duration === minutes ? 'chip--active' : ''}`}
                  onClick={() => setSetup((prev) => ({ ...prev, duration: minutes }))}
                >
                  {t('{n} دقيقة', { n: minutes })}
                </button>
              ))}
            </div>
          </div>

          <div className="pr-field">
            <span className="pr-field__label">{t('عدد المسائل')}</span>
            <div className="chips">
              {COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`chip ${setup.count === count ? 'chip--active' : ''}`}
                  onClick={() => setSetup((prev) => ({ ...prev, count }))}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <div className="pr-field">
            <span className="pr-field__label">{t('المستوى')}</span>
            <div className="chips">
              {MIXES.map((mix) => (
                <button
                  key={mix}
                  type="button"
                  className={`chip ${setup.mix === mix ? 'chip--active' : ''}`}
                  onClick={() => setSetup((prev) => ({ ...prev, mix }))}
                >
                  {mixLabel(mix, t)}
                </button>
              ))}
            </div>
          </div>

          {setup.topic !== 'all' && (
            <div className="pr-field">
              <span className="pr-field__label">{t('الموضوع')}</span>
              <div className="chips">
                <button type="button" className="chip chip--active">
                  {setup.topic}
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => setSetup((prev) => ({ ...prev, topic: 'all' }))}
                >
                  {t('أي موضوع')}
                </button>
              </div>
            </div>
          )}

          {startError && (
            <p className="pr-error" role="alert">
              {startError}
            </p>
          )}

          <div className="pr-setup__actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={start} disabled={starting}>
              <IconBolt width={15} height={15} />
              {starting ? t('جاري تجهيز المسائل…') : t('ابدأ المحاكاة')}
            </button>
            <p className="pr-note">
              {t('الترتيب بنمط ICPC: عدد المسائل المحلولة الأول، وبعدها الجزاء — دقايق الحل + 20 دقيقة لكل محاولة غلط.')}
            </p>
          </div>
        </section>
      )}

      {session && (
        <>
          <section className="pr-run" aria-label={t('محاكاة تدريبية')}>
            <div className="pr-run__timer">
              <span className="pr-run__timer-label">
                <IconClock width={15} height={15} />
                {finished ? t('الجولة خلصت') : t('الوقت المتبقي')}
              </span>
              <strong className={'pr-clock' + (running && remainingSeconds(session, now) < 300 ? ' is-low' : '')}>
                {finished ? '—' : formatClock(remainingSeconds(session, now))}
              </strong>
            </div>
            <div className="pr-run__stats">
              {session.mode === 'rehearsal' && <span className="pr-badge">{t('تجربة أخيرة')}</span>}
              <span>
                {t('حليت {s} من {n}', { s: score.solved, n: score.total })}
              </span>
              <span>{t('الجزاء {p} دقيقة', { p: score.penalty })}</span>
            </div>
            <div className="pr-run__actions">
              {running ? (
                <button type="button" className="btn btn--secondary btn--sm" onClick={finish}>
                  {t('أنهِ المحاكاة')}
                </button>
              ) : (
                <button type="button" className="btn btn--secondary btn--sm" onClick={reset}>
                  {t('محاكاة جديدة')}
                </button>
              )}
            </div>
          </section>

          {!stored && <p className="pr-note">{t('الجولة شغالة بس مش هتترجع بعد إعادة تحميل الصفحة — التخزين في المتصفح مقفول.')}</p>}

          {scoreState.warn && (
            <div className="pr-error" role="alert">
              <p style={{ margin: '0 0 10px' }}>
                {scoreState.state === 'failed'
                  ? t('تعذّر تحميل تسليماتك، فالنتيجة دي ناقصة. جرّب تحديثها.')
                  : t('آخر تحديث للتسليمات فشل — النتيجة دي مبنية على آخر تحميل ناجح.')}
              </p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={reloadMine}>
                {t('تحديث التسليمات')}
              </button>
            </div>
          )}

          <section className="pr-table-wrap" aria-labelledby="pr-problems-title">
            <h2 className="pr-h2" id="pr-problems-title">
              <IconTrophy width={17} height={17} />
              {finished ? t('النتيجة') : t('مسائل الجولة')}
            </h2>
            <div className="pr-table" role="table" aria-label={t('مسائل الجولة')}>
              <div className="pr-row pr-row--head" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">{t('المسألة')}</span>
                <span role="columnheader">{t('المستوى')}</span>
                <span role="columnheader">{t('الحالة')}</span>
                <span role="columnheader">{t('محاولات')}</span>
                <span role="columnheader">{t('وقت الحل')}</span>
                <span role="columnheader" />
              </div>
              {score.rows.map((row) => (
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
                        {t('افتح')}
                      </Link>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {finished && (
            <section className="pr-summary" aria-label={t('النتيجة')}>
              <div className="pr-summary__stat">
                <span className="pr-summary__num">{score.solved}</span>
                <span className="pr-summary__label">{t('مسائل محلولة')}</span>
              </div>
              <div className="pr-summary__stat">
                <span className="pr-summary__num">{score.penalty}</span>
                <span className="pr-summary__label">{t('الجزاء (دقيقة)')}</span>
              </div>
              <div className="pr-summary__actions">
                <button type="button" className="btn btn--primary btn--sm" onClick={reset}>
                  {t('محاكاة جديدة')}
                </button>
                <Link to="/submissions" className="btn btn--secondary btn--sm">
                  {t('سجل التسليمات')}
                </Link>
              </div>
            </section>
          )}

          {finished && breakdown && (
            <section className="pr-breakdown" aria-labelledby="pr-breakdown-title">
              <h2 className="pr-h2" id="pr-breakdown-title">
                <IconTarget width={17} height={17} />
                {t('تحليل بعد الجولة')}
              </h2>
              <div className="pr-breakdown__grid">
                <div>
                  <h3 className="pr-breakdown__h3">{t('بالمستوى')}</h3>
                  <ul className="pr-breakdown__list">
                    {breakdown.byDifficulty.map((item) => (
                      <li key={'lvl-' + item.key}>
                        <span>{t(difficultyAr[item.key] ?? item.key)}</span>
                        <span className="pr-breakdown__num">
                          {t('{s} من {n}', { s: item.solved, n: item.total })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="pr-breakdown__h3">{t('بالموضوع')}</h3>
                  <ul className="pr-breakdown__list">
                    {breakdown.byTopic.map((item) => (
                      <li key={'topic-' + item.key}>
                        <span>{item.key}</span>
                        <span className="pr-breakdown__num">
                          {t('{s} من {n}', { s: item.solved, n: item.total })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              {breakdown.unsolved.length > 0 && (
                <div className="pr-breakdown__next">
                  <h3 className="pr-breakdown__h3">{t('مسائل محتاجة شغل')}</h3>
                  <ul className="pr-breakdown__list">
                    {breakdown.unsolved.map((row) => (
                      <li key={'un-' + row.code}>
                        <span className="pr-row__code">{row.code}</span>
                        <span className="pr-row__title">{row.title}</span>
                        {row.slug ? (
                          <Link to={`/problem/${row.slug}`} className="pr-open">
                            {t('افتح المسألة')}
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  <p className="pr-note">{t('تحت كل مسألة من دول فيه مصادر للتعلم وكارت «اللي بعدها».')}</p>
                </div>
              )}
            </section>
          )}

          <p className="pr-note">
            {t('التسليمات بتتحسب من سجل تسليماتك على المنصة، والتصحيح على نفس محرك التصحيح.')}
          </p>
        </>
      )}
    </AppShell>
  );
}
