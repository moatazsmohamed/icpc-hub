import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import NotFound from '../components/NotFound';
import { languages } from '../lib/languages.js';
import DifficultyBadge from '../components/DifficultyBadge';
import ProblemDiscussion from '../components/ProblemDiscussion';
import StudyResources from '../components/StudyResources';
import NextSteps from '../components/NextSteps';
import '../styles/community.css';
import PracticeTicker from '../components/PracticeTicker';
import { freshCodeBuffers } from '../lib/uiMaps.js';
import { lazyWithRetry } from '../lib/lazyChunk.js';
import { resolveSubmissionContest } from '../lib/contestContext.js';
import { verdictHelp } from '../lib/verdictHelp.js';
import { reportIssueUrl } from '../lib/reportProblem.js';

// المحرر (CodeMirror + لغات) بيتحمّل لما الصفحة تكون ظاهرة: البيان والعدادات
// بيظهروا فورًا، والمحرر بيلحقه. قبل كده كان بيقعد في نفس الحزمة (650KB).
const CodeEditor = lazyWithRetry(() => import('../components/CodeEditor.jsx'));

import {
  getProblem,
  openHint,
  submitSolution,
  getSubmission,
  recheckSubmission,
  requestCodeReview,
  getContest,
  listContests,
  features as featuresApi,
} from '../lib/endpoints.js';
import { problemFromApiDetail, verdictKey } from '../lib/adapters.js';
import { pollUntil, useResource } from '../lib/hooks.js';
import { IconArrow, IconCheck, IconLock, IconPlay, IconSend, IconSpark } from '../components/Icons';
import { currentUser } from '../lib/session.js';
import { isOnline } from '../lib/pwa.js';
import { recordAttempt } from '../lib/reviewQueue.js';
import { useT, useLanguage, setLanguage as setUiLanguage } from '../i18n/index.js';

const STORAGE = typeof window === 'undefined' ? null : window.localStorage;

/** علامة داخلية: الـ slug مش موجود في وضع الديمو. */

async function loadProblem(slug) {
  try {
    return await getProblem(slug);
  } catch (err) {
    // 404 = المسألة نفسها مش موجودة (مش الـ API واقع) → صفحة «مش موجودة»
    if (err?.status === 404) return null;
    throw err;
  }
}

const VERDICT_TONE = {
  Accepted: { color: 'var(--accent)', icon: true },
  Pending: { color: 'var(--muted)' },
  'Wrong Answer': { color: 'var(--hard)' },
  'Time Limit': { color: 'var(--warn, #e8b24a)' },
  'Memory Limit': { color: 'var(--hard)' },
  'Runtime Error': { color: 'var(--hard)' },
  'Compilation Error': { color: 'var(--muted)' },
  'Judging unavailable': { color: 'var(--warn, #e8b24a)' },
  Unknown: { color: 'var(--muted)' },
};

export default function ProblemSolve() {
  const t = useT();
  const lang = useLanguage();
  const { id } = useParams();
  // المسألة اللي بتتفتح من صفحة مسابقة بتيجي بـ?contest=<slug>؛ بنحمّل
  // المسابقة عشان التسليم يتسجل عليها وتظهر في ترتيبها.
  const [searchParams] = useSearchParams();
  const contestSlug = searchParams.get('contest');
  const { data: contestDetail } = useResource(
    () => (contestSlug ? getContest(contestSlug).catch(() => null) : Promise.resolve(null)),
    { deps: [contestSlug] },
  );
  const {
    data: loaded,
    loading,
    error: loadError,
  } = useResource(() => loadProblem(id), {
    deps: [id],
  });
  // البيان بيتحوّل حسب لغة الواجهة: ترجمة موجودة → إنجليزي، مش موجودة → عربي.
  const problem = useMemo(() => (loaded ? problemFromApiDetail(loaded, lang) : null), [loaded, lang]);
  const { data: capabilities } = useResource(() => featuresApi());
  // السيرفر بيرفض مسألة مش ضمن المسابقة، فالعميل بيبعت contest_id للمسألة
  // اللي فعلاً في المسابقة دي بس.
  const { ready: contestReady, contest: contestCtx } = useMemo(
    () => resolveSubmissionContest(contestSlug, contestDetail, problem?.id),
    [contestSlug, contestDetail, problem?.id],
  );

  // مسألة بتتفتح من بنك المسائل وهي ضمن مسابقة شغالة: التسليم منها بيتخزن من غير
  // contest_id ومش بيتحسب في الترتيب. بنفحص بالـAPI الموجود ونقول للمتسابق يفتحها
  // من صفحة المسابقة. الفحص بيتم مرة لكل مسألة، ولو المسألة اتفتحت بسياق مسابقة
  // (؟contest=) مش بنعمل أي طلب.
  const [liveContest, setLiveContest] = useState(null);
  useEffect(() => {
    if (contestSlug || !problem?.id) {
      setLiveContest(null);
      return undefined;
    }
    let alive = true;
    (async () => {
      try {
        const { items } = await listContests();
        const now = Date.now();
        const running = (items ?? []).filter(
          (c) =>
            c?.slug &&
            new Date(c.start_time).getTime() <= now &&
            now <= new Date(c.end_time).getTime(),
        );
        for (const c of running.slice(0, 3)) {
          const detail = await getContest(c.slug).catch(() => null);
          const hit = (detail?.problems ?? []).some((p) => p?.id === problem.id);
          if (hit) {
            if (alive) setLiveContest({ slug: c.slug, name: c.name });
            return;
          }
        }
        if (alive) setLiveContest(null);
      } catch {
        if (alive) setLiveContest(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [contestSlug, problem?.id]);

  const [language, setLanguage] = useState('cpp');
  const [codes, setCodes] = useState(freshCodeBuffers);
  // التلميحات: السيرفر بيبعت المفتوح بس، وكل فتح بيتسجل عنده.
  const [openedHints, setOpenedHints] = useState([]);
  const [hintTotal, setHintTotal] = useState(0);
  const [hintPenalty, setHintPenalty] = useState(0);
  const [openingHint, setOpeningHint] = useState(false);
  const [hintError, setHintError] = useState(null);
  const [verdict, setVerdict] = useState(null);
  const [judging, setJudging] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [review, setReview] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState(null);
  // نتيجة تسجيل المحاولة في مراجعة اليوم: 'scheduled' أو 'closed' أو null.
  const [reviewNote, setReviewNote] = useState(null);
  // الشرح: مقفول افتراضيًا عشان مايتحرقش الحل قبل المحاولة.
  const [editorialOpen, setEditorialOpen] = useState(false);

  const code = codes[language] ?? '';

  // لازم تكون ثابتة الهوية: المحرر بيعيد ضبط نفسه كل مرة تتغير فيها هوية
  // الـonChange، وده كان بيخلي اللصق يتقطع أثناء الكتابة.
  const handleCodeChange = useCallback((value) => {
    setCodes((prev) => ({ ...prev, [language]: value }));
  }, [language]);

  useEffect(() => {
    // مسألة تانية = مسودة جديدة: كود المسألة اللي فاتت مايفضلش في المحرر.
    setCodes(freshCodeBuffers());
    setVerdict(null);
    setSubmitError(null);
    setReview(null);
    setReviewError(null);
    setReviewNote(null);
    setHintError(null);
    setEditorialOpen(false);
  }, [id]);

  // مزامنة التلميحات مع المسألة اللي اتحملت (المفتوح بس في وضع الـ API)
  useEffect(() => {
    setOpenedHints(problem?.hints ?? []);
    setHintTotal(problem?.hintsTotal ?? (problem?.hints ?? []).length);
    setHintPenalty(problem?.hintPenaltyPct ?? 0);
  }, [problem?.id]);

  const hints = openedHints;
  const usedHints = openedHints.length;
  const deduction = hintPenalty;

  // فتح التلميح اللي بعده: في وضع الـ API الطلب بيروح للسيرفر، وهو اللي
  // بيحدد المستوى وبيسجّله — عشان كده الخصم مايتخطاش.
  const openNextHint = async () => {
    if (!problem) return;
    if (openingHint) return;
    if (!currentUser()) {
      setHintError(t('سجّل دخولك الأول عشان تفتح التلميحات'));
      return;
    }
    setOpeningHint(true);
    setHintError(null);
    try {
      const hint = await openHint(problem.slug);
      setOpenedHints((prev) => [
        ...prev,
        { level: hint.level, title: hint.title, text: hint.text, penalty: hint.penalty_pct ?? 0 },
      ]);
      setHintPenalty(hint.penalty_total_pct ?? 0);
      setHintTotal(hint.hints_total ?? hintTotal);
    } catch (err) {
      setHintError(err?.message || t('مش قادر أفتح التلميح دلوقتي'));
    } finally {
      setOpeningHint(false);
    }
  };
  const effectivePoints = problem
    ? Math.max(0, Math.round((problem.points ?? 0) * (1 - Math.min(deduction, 100) / 100)))
    : 0;

  const submit = async () => {
    if (!problem || judging) return;
    if (!contestReady) {
      setSubmitError(t('مش قادر أتأكد من المسابقة. ارجع لصفحة المسابقة وافتح المسألة منها.'));
      return;
    }
    if (!currentUser()) {
      setSubmitError(t('سجّل دخولك الأول عشان تسلّم'));
      return;
    }
    setJudging(true);
    setVerdict(null);
    setSubmitError(null);
    setReview(null);
    setReviewError(null);
    setReviewNote(null);

    try {
      // مفيش hint_level هنا: السيرفر بيقرا المستوى من سجل فتح التلميحات
      // عنده، فأي رقم جاي من المتصفح ملوش لازمة (ومش مؤثر).
      const created = await submitSolution({
        problem_id: problem.id,
        contest_id: contestCtx?.id,
        language,
        code,
      });
      let ticks = 0;
      const result = await pollUntil(async () => {
        ticks += 1;
        // التسليم اللي عدّى ميزانية وقت الطلب بيفضل pending من غير حد ياخده.
        // بنطلب من السيرفر ياخده تاني بدل ما الطالب يقعد يستنى للأبد.
        if (ticks === 5 || ticks === 20 || ticks === 50) {
          try {
            await recheckSubmission(created.id);
          } catch {
            /* البولينج هيكمّل، ومحاولة تانية بتيجي بعد شوية */
          }
        }
        return getSubmission(created.id);
      }, {
        intervalMs: 1200,
        timeoutMs: 120000,
        shouldStop: (row) => row && row.verdict && row.verdict !== 'pending',
      });
      setVerdict({
        status: result.verdict,
        label: verdictKey(result.verdict),
        passed: result.tests_passed,
        total: result.tests_total,
        timeMs: result.runtime_ms,
        memoryKb: result.memory_kb,
        compileOutput: result.compile_output,
        samples: (result.test_summary ?? []).filter((t) => t.is_sample),
        points: result.points,
        id: result.id,
      });

      // مراجعة اليوم: الغلطة بتدخل قائمة المراجعة، والحل الصحيح بيخرجها.
      // الحساب كله على الجهاز من سجل التسليمات — مفيش أي كتابة على السيرفر.
      const recorded = recordAttempt(STORAGE, {
        submissionId: result.id,
        problem: {
          id: problem.id,
          slug: problem.slug,
          title: problem.title,
          topic: problem.topic,
          difficulty: problem.difficulty,
        },
        verdict: result.verdict,
        at: result.created_at ?? Date.now(),
      });
      setReviewNote(recorded.kind === 'ignored' ? null : recorded.kind);
    } catch (err) {
      // أوفلاين: الرسالة لازم تقول إن الحل نفسه مش ضايع وإن التسليم محتاج نت.
      setSubmitError(
        isOnline()
          ? err?.message || t('التسليم فشل')
          : t('مفيش نت دلوقتي — التسليم محتاج اتصال. الكود بتاعك لسه في المحرر، سلّمه أول ما النت يرجع.'),
      );
    } finally {
      setJudging(false);
    }
  };

  const askReview = async () => {
    if (!verdict?.id || reviewing) return;
    setReviewing(true);
    setReviewError(null);
    try {
      setReview(await requestCodeReview(verdict.id));
    } catch (err) {
      setReviewError(err?.message || t('المراجعة مش متاحة'));
    } finally {
      setReviewing(false);
    }
  };

  if (!problem) {
    const offline = Boolean(loadError) && !isOnline();
    return (
      <AppShell
        title={loading ? t('حل مسألة') : loadError ? t('مش قادر أفتح المسألة') : t('المسألة مش موجودة')}
        crumb={
          loading || loadError
            ? t('بنك المسائل')
            : t('بنك المسائل / مسألة مش موجودة')
        }
      >
        {loading ? (
          <div className="card empty">{t('جاري تحميل المسألة…')}</div>
        ) : (
          <NotFound
            title={loadError ? t('مش قادر أفتح المسألة') : t('المسألة مش موجودة')}
            message={
              loadError
                ? offline
                  ? t('مفيش نت والمسألة دي مش محفوظة على جهازك. أي مسألة فتحتها قبل كده بتتفتح أوفلاين.')
                  : t('حصل خطأ وإحنا بنجيب المسألة. جرّب تحدّث الصفحة أو ارجع لبنك المسائل.')
                : t('مفيش مسألة بالمعرّف «{id}». يمكن اللينك قديم أو فيه غلطة في الكتابة.', { id })
            }
          />
        )}
      </AppShell>
    );
  }

  const tone = verdict ? VERDICT_TONE[verdict.label] ?? {} : {};

  return (
    <AppShell title={problem.title} crumb={t("بنك المسائل / حل مسألة")}>
      <PracticeTicker />
      <div className="page-head">
        <div className="page-head__text">
          <Link to="/problems" className="row" style={{ fontSize: 12.5, color: 'var(--muted-2)', marginBottom: 4 }}>
            <IconArrow width={14} height={14} />
            {t('رجوع لبنك المسائل')}
          </Link>
          <h1 className="page-title">{problem.title}</h1>
          <p className="page-sub">
            {t(problem.source)} · {t('{n} نقطة', { n: effectivePoints })}
            {deduction > 0 ? ` ${t('(خصم {p}% من التلميحات)', { p: Math.min(deduction, 100) })}` : ''} ·{' '}
            {problem.solveRate != null
              ? t('نسبة الحل {p}%', { p: problem.solveRate })
              : t('نسبة الحل بتظهر بعد أول تسليم')}
          </p>
        </div>
        <div className="page-head__actions">
          <DifficultyBadge level={problem.difficulty} />
          {problem.tags.map((tag) => (
            <span key={tag} className="tag">
              {t(tag)}
            </span>
          ))}
          <a
            className="btn btn--ghost btn--sm"
            href={reportIssueUrl({ slug: problem.slug ?? id, code: problem.code, title: problem.title })}
            target="_blank"
            rel="noopener noreferrer"
            title={t('بلغ عن مسألة')}
          >
            {t('بلغ عن مسألة')}
          </a>
        </div>
      </div>

      {!currentUser() && (
        <div className="card" style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }} role="status">
          <span style={{ flex: '1 1 280px', lineHeight: 1.8 }}>
            {t('تقدر تقرا البيان وتتصفح المسائل من غير حساب — الحل والتسليم والتلميحات محتاجين تسجيل دخول.')}
          </span>
          <Link to="/login" className="btn btn--primary btn--sm">
            {t('تسجيل الدخول')}
          </Link>
        </div>
      )}

      <div className="solve">
        {/* بيان المسألة */}
        <article className="statement">
          <div className="statement__head">
            <div className="statement__meta">
              <span className="problem-card__code">{problem.code}</span>
              <span className="badge badge--muted">{t('الزمن {n} ثانية', { n: Math.round((problem.timeLimitMs ?? 2000) / 1000) })}</span>
              <span className="badge badge--muted">{t('الذاكرة {n} ميجابايت', { n: problem.memoryLimitMb ?? 256 })}</span>
              <span className="badge badge--muted">Standard I/O</span>
            </div>
            <h2 className="statement__title">{problem.title}</h2>
            {problem.bilingual.en && (
              <div
                role="group"
                aria-label={t('لغة البيان')}
                style={{ display: 'inline-flex', gap: 4, marginTop: 8 }}
              >
                {[
                  { code: 'ar', label: t('العربية') },
                  { code: 'en', label: 'English' },
                ].map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    onClick={() => setUiLanguage(option.code)}
                    aria-pressed={problem.lang === option.code}
                    style={{
                      cursor: 'pointer',
                      borderRadius: 999,
                      border: '1px solid var(--line, #2a2f3a)',
                      background:
                        problem.lang === option.code ? 'var(--accent, #2ee6a8)' : 'transparent',
                      color: problem.lang === option.code ? '#04110c' : 'inherit',
                      padding: '3px 12px',
                      fontSize: 12,
                      fontFamily: option.code === 'en' ? 'var(--font-en)' : 'var(--font-ar)',
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="statement__body">
            {lang === 'en' && !problem.bilingual.en && (
              <p dir="auto" style={{ fontSize: 12.5, color: 'var(--muted-2)' }}>
                {t('النسخة الإنجليزية من البيان لسه مش متاحة — البنك بيترجم دفعة ورا دفعة.')}
              </p>
            )}
            {(Array.isArray(problem.statement.intro)
              ? problem.statement.intro
              : [problem.statement.intro]
            )
              .filter(Boolean)
              .map((text, index) => (
                // dir="auto": محتوى المسألة عربي حتى لو الواجهة إنجليزي (LTR)
                <p key={index} dir="auto">
                  {text}
                </p>
              ))}

            {problem.statement.ask && <p dir="auto">{problem.statement.ask}</p>}

            <div className="statement__io">
              <div className="io-box" dir="auto">
                <b>{t('المدخلات')}</b>
                {problem.statement.input}
              </div>
              <div className="io-box" dir="auto">
                <b>{t('المخرجات')}</b>
                {problem.statement.output}
              </div>
            </div>

            {problem.statement.constraints.length > 0 && (
              <div>
                <div className="statement__h">{t('الحدود')}</div>
                <ul
                  style={{
                    margin: '6px 0 0',
                    paddingInlineStart: 20,
                    color: 'var(--muted)',
                    direction: 'ltr',
                    textAlign: 'left',
                    fontFamily: 'var(--font-en)',
                    fontSize: 13,
                  }}
                >
                  {problem.statement.constraints.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {problem.statement.samples.length > 0 && (
              <div>
                <div className="statement__h">{t('المثال')}</div>
                {problem.statement.samples.map((sample, index) => (
                  <div key={index} style={{ marginTop: 8 }}>
                    <div className="sample">
                      <div>
                        <div className="sample__label">input</div>
                        <pre>{sample.input}</pre>
                      </div>
                      <div>
                        <div className="sample__label">output</div>
                        <pre>{sample.output}</pre>
                      </div>
                    </div>
                    {sample.note && (
                      <p dir="auto" style={{ fontSize: 12.5, color: 'var(--muted-2)', marginTop: 8 }}>
                        {sample.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* مساحة الشغل */}
        <div className="workspace">
          <div className="editor-card">
            <div className="editor-bar">
              <select
                className="select editor-bar__lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label={t('لغة البرمجة')}
              >
                {Object.entries(languages).map(([key, l]) => (
                  <option key={key} value={key}>
                    {l.label}
                  </option>
                ))}
              </select>
              {contestCtx && (
                <Link className="badge badge--warn" to="/contest" title={contestCtx.name}>
                  {t('مسابقة: {name}', { name: contestCtx.name })}
                </Link>
              )}
              <span className="badge badge--muted">
                <span className="dot" style={{ background: 'var(--accent)' }} />
                {t('حفظ تلقائي')}
              </span>
              <span className="editor-bar__spacer" />
              {currentUser() ? (
                <>
                  <button className="btn btn--ghost btn--sm" type="button" onClick={submit} disabled={judging}>
                    <IconPlay width={14} height={14} />
                    {t('تشغيل')}
                  </button>
                  <button className="btn btn--primary btn--sm" type="button" onClick={submit} disabled={judging}>
                    <IconSend width={14} height={14} />
                    {t('تسليم')}
                  </button>
                </>
              ) : (
                <>
                  <Link className="btn btn--ghost btn--sm" to="/login">
                    <IconPlay width={14} height={14} />
                    {t('تشغيل')}
                  </Link>
                  <Link className="btn btn--primary btn--sm" to="/login">
                    <IconSend width={14} height={14} />
                    {t('تسليم')}
                  </Link>
                </>
              )}
            </div>
            {liveContest && (
              <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.9rem' }}>
                {t('المسألة دي ضمن مسابقة شغالة — افتحها من صفحة المسابقة عشان تتسجل في الترتيب.')}{' '}
                <Link to={`/problem/${problem?.slug ?? id}?contest=${encodeURIComponent(liveContest.slug)}`}>
                  {liveContest.name}
                </Link>
              </p>
            )}
            <Suspense
              fallback={
                <div className="editor-host editor-host--loading" aria-busy="true">
                  <span className="spinner" />
                  <span>{t('بنحمّل المحرر…')}</span>
                </div>
              }
            >
              {/* key={language}: تغيير اللغة بيعمل mount لمحرر جديد بكود اللغة
                  دي. من غير الـkey المحرر كان بيفضل شايل نص اللغة القديمة
                  والـvalue بيتغيّر تحته، فالكود اللي بيتسلّم يطلع ملخبط. */}
              <CodeEditor
                key={language}
                value={code}
                onChange={handleCodeChange}
                language={language}
              />
            </Suspense>
          </div>

          <div className={`console ${verdict?.label === 'Accepted' ? 'console--ok' : ''}`}>
            <div className="console__head">
              <span>{t('النتيجة')}</span>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {languages[language].label}
              </span>
            </div>
            {/* النتيجة بتوصل بعد التصحيح من غير أي تفاعل — aria-live بيخلي
                قارئ الشاشة يعلنها بدل ما المستخدم يفضل مستني في السكات. */}
            <div className="console__body" role="status" aria-live="polite">
              {judging && (
                <div className="console__verdict" style={{ color: 'var(--muted)' }}>
                  <span className="spinner" />
                  {t('التسليم اترفع — الـ judge بيصحح في الخلفية…')}
                </div>
              )}

              {!judging && !verdict && !submitError && (
                <span>{t('لسه مفيش تسليم. اكتب حلّك واضغط «تسليم» عشان تشوف النتيجة الحقيقية من الـ judge.')}</span>
              )}

              {submitError && (
                <div className="console__verdict" style={{ color: 'var(--hard)' }}>
                  {t(submitError)}
                </div>
              )}

              {verdict && (
                <>
                  <div className="console__verdict" style={{ color: tone.color }}>
                    {tone.icon && <IconCheck width={16} height={16} />}
                    {t(verdict.label)}
                    {verdict.total ? ` ${t('— {p} / {n} تست', { p: verdict.passed ?? 0, n: verdict.total })}` : ''}
                  </div>
                  {verdict.status === 'internal_error' && (
                    <p role="status" style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.7, color: 'var(--warn, #e8b24a)' }}>
                      {t('التصحيح مش متاح دلوقتي، والمشكلة مش في حلك. التسليم محفوظ في سجلك، وابعت تاني بعد شوية.')}
                    </p>
                  )}
                  {verdict.status === 'pending' && (
                    <p role="status" style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.7, color: 'var(--muted)' }}>
                      {t('التصحيح لسه شغال. النتيجة هتظهر هنا وفي')} <Link to="/submissions">{t('سجل التسليمات')}</Link>.
                    </p>
                  )}
                  {verdict.status !== 'pending' && (
                    <div className="console__help">
                      <p className="console__help-line">
                        <strong>{t('إيه اللي حصل:')}</strong> {t(verdictHelp(verdict.status).what)}
                      </p>
                      <p className="console__help-line">
                        <strong>{t('اعمل إيه:')}</strong> {t(verdictHelp(verdict.status).next)}
                      </p>
                    </div>
                  )}
                  {reviewNote && (
                    <p className="console__review-note" role="status">
                      {reviewNote === 'scheduled'
                        ? t(
                            'المسألة دي دخلت مراجعتك: هترجعلك بعد يوم، وبعد ٧ أيام، وبعد ٣٠ يوم لحد ما تحلها صح.',
                          )
                        : t('حليتها صح — خرجت من مراجعتك.')}{' '}
                      <Link to="/review">{t('مراجعة اليوم')}</Link>
                    </p>
                  )}
                  <div className="console__row">
                    <span>{t('زمن التنفيذ')}</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {Number.isFinite(verdict.timeMs) ? `${verdict.timeMs}ms` : '—'}
                    </span>
                  </div>
                  <div className="console__row">
                    <span>{t('الذاكرة')}</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {Number.isFinite(verdict.memoryKb) ? `${(verdict.memoryKb / 1024).toFixed(1)}MB` : '—'}
                    </span>
                  </div>
                  <div className="console__row">
                    <span>{t('النقاط')}</span>
                    <span className="num" style={{ color: 'var(--accent)' }}>
                      +{verdict.points ?? 0}
                    </span>
                  </div>

                  {verdict.compileOutput && (
                    <pre
                      style={{
                        marginTop: 10,
                        padding: 10,
                        background: 'rgba(var(--tint),0.04)',
                        borderRadius: 8,
                        fontSize: 11.5,
                        direction: 'ltr',
                        textAlign: 'left',
                        whiteSpace: 'pre-wrap',
                        maxHeight: 180,
                        overflow: 'auto',
                      }}
                    >
                      {verdict.compileOutput}
                    </pre>
                  )}

                  {verdict.samples.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      {verdict.samples.map((test) => (
                        <div className="console__row" key={test.index}>
                          <span>{t('العينة #{n}', { n: test.index + 1 })}</span>
                          <span
                            className="num"
                            style={{ color: test.status === 'pass' ? 'var(--accent)' : 'var(--hard)' }}
                          >
                            {test.status === 'pass' ? t('نجحت') : t('فشلت')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {capabilities?.ai_review && verdict.label === 'Accepted' && (
                    <div style={{ marginTop: 12 }}>
                      <button
                        className="btn btn--secondary btn--sm"
                        type="button"
                        onClick={askReview}
                        disabled={reviewing}
                      >
                        <IconSpark width={14} height={14} />
                        {reviewing ? t('بتراجع…') : t('راجع الكود (تعقيد وأسلوب)')}
                      </button>

                      {reviewError && (
                        <div style={{ marginTop: 8, color: 'var(--hard)', fontSize: 12.5 }}>{t(reviewError)}</div>
                      )}

                      {review && (
                        <div style={{ marginTop: 10 }}>
                          <div className="console__row">
                            <span>{t('التعقيد الزمني التقديري')}</span>
                            <span className="num" style={{ color: 'var(--text-dim)' }}>
                              {review.time_complexity || '—'}
                            </span>
                          </div>
                          <div className="console__row">
                            <span>{t('التعقيد المكاني التقديري')}</span>
                            <span className="num" style={{ color: 'var(--text-dim)' }}>
                              {review.space_complexity || '—'}
                            </span>
                          </div>
                          {(review.notes ?? []).map((note) => (
                            <div className="console__row" key={note.text} style={{ alignItems: 'flex-start' }}>
                              <span className="badge badge--muted">{note.level}</span>
                              <span style={{ fontSize: 12.5, color: 'var(--text-dim)', textAlign: 'start' }}>
                                {note.text}
                              </span>
                            </div>
                          ))}
                          <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--muted-2)' }}>
                            {t('تحليل ساكن على السيرفر — تقديري، مش حكم على صحة الحل.')}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* التلميحات المتدرجة */}
          <div className="card">
            <div className="card__head">
              <IconSpark width={16} height={16} style={{ color: 'var(--accent)' }} />
              <div>
                <div className="card__title">{t('تلميحات تدريجية')}</div>
                <div className="card__hint">{t('كل تلميح بيفتح خطوة تفكير، ومش بيوريك الحل')}</div>
              </div>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {t('{a} من {b}', { a: usedHints, b: hintTotal })}
              </span>
            </div>
            <div className="card__body">
              <div className="hints">
                {hintTotal === 0 && <div className="hint__text">{t('المسألة دي مالهاش تلميحات مكتوبة.')}</div>}
                {hints.slice(0, usedHints).map((h) => (
                  <div key={`${h.level}-${h.title}`} className="hint hint--open">
                    <span className="hint__num">
                      <IconCheck width={13} height={13} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="hint__title">{h.title}</div>
                      <p className="hint__text">{h.text}</p>
                    </div>
                  </div>
                ))}
                {usedHints < hintTotal && (
                  <div className="hint hint--locked">
                    <span className="hint__num">{usedHints + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="hint__title">{t('تلميح {n} — مقفول', { n: usedHints + 1 })}</div>
                      <p className="hint__text">
                        {t('بيفتح من السيرفر ويتسجل عنده، والخصم بيتطبق على نقاط التسليم.')}
                      </p>
                    </div>
                    <button
                      className="btn btn--secondary btn--sm hint__action"
                      type="button"
                      onClick={openNextHint}
                      disabled={openingHint}
                    >
                      <IconLock width={13} height={13} />
                      {openingHint ? t('بيفتح…') : t('افتح')}
                    </button>
                  </div>
                )}
                {hintError && (
                  <div className="hint__text" style={{ color: 'var(--hard)' }}>
                    {hintError}
                  </div>
                )}
              </div>
              <div className="hints__foot">
                <IconSpark width={13} height={13} />
                {t('كل تلميح بيتفتح من السيرفر وبيتسجل هناك — الخصم بيتحسب على التسليم في السيرفر، مش من المتصفح.')}
              </div>
            </div>
          </div>

          {/* الشرح: مقفول لحد ما الطالب يفتحه بنفسه */}
          {problem?.editorial && (
            <div className="card">
              <div className="card__head">
                <IconSpark width={16} height={16} style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="card__title">{t('الشرح')}</div>
                  <div className="card__hint">{t('الفكرة والحل الكامل — افتحه بعد ما تجرب بنفسك')}</div>
                </div>
                <button
                  className="btn btn--secondary btn--sm editorial__toggle"
                  type="button"
                  aria-expanded={editorialOpen}
                  onClick={() => setEditorialOpen((open) => !open)}
                >
                  {editorialOpen ? t('اقفل الشرح') : t('افتح الشرح')}
                </button>
              </div>
              {editorialOpen && (
                <div className="card__body editorial">
                  {problem.editorial.idea && (
                    <section className="editorial__block">
                      <h3 className="editorial__label">{t('الفكرة')}</h3>
                      <p className="editorial__text">{problem.editorial.idea}</p>
                    </section>
                  )}
                  {problem.editorial.solution && (
                    <section className="editorial__block">
                      <h3 className="editorial__label">{t('خطوات الحل')}</h3>
                      <p className="editorial__text">{problem.editorial.solution}</p>
                    </section>
                  )}
                  {(problem.editorial.time || problem.editorial.memory) && (
                    <section className="editorial__block">
                      <h3 className="editorial__label">{t('التعقيد')}</h3>
                      <div className="editorial__complexity">
                        {problem.editorial.time && (
                          <span className="badge badge--muted">
                            {t('الزمن')}: {problem.editorial.time}
                          </span>
                        )}
                        {problem.editorial.memory && (
                          <span className="badge badge--muted">
                            {t('الذاكرة')}: {problem.editorial.memory}
                          </span>
                        )}
                      </div>
                    </section>
                  )}
                  {problem.editorial.pitfalls.length > 0 && (
                    <section className="editorial__block">
                      <h3 className="editorial__label">{t('أخطاء شائعة')}</h3>
                      <ul className="editorial__pitfalls">
                        {problem.editorial.pitfalls.map((pitfall) => (
                          <li key={pitfall} className="editorial__pitfall">
                            {pitfall}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          <NextSteps slug={problem?.slug} />

          <StudyResources topic={problem?.topic} />
        </div>

        {problem?.id && <ProblemDiscussion problemId={problem.id} />}
      </div>
    </AppShell>
  );
}
