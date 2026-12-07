import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import NotFound from '../components/NotFound';
import CodeEditor, { languages } from '../components/CodeEditor';
import DifficultyBadge from '../components/DifficultyBadge';
import { starterCode } from '../data/mock';
import {
  getProblem,
  submitSolution,
  getSubmission,
  requestCodeReview,
  features as featuresApi,
} from '../lib/endpoints.js';
import { problemFromApiDetail, problemFromMockDetail, verdictKey } from '../lib/adapters.js';
import { pollUntil, useResource } from '../lib/hooks.js';
import { IconArrow, IconCheck, IconLock, IconPlay, IconSend, IconSpark } from '../components/Icons';

/** علامة داخلية: الـ slug مش موجود في وضع الديمو. */
const MISSING_PROBLEM = Object.freeze({ missing: true });

async function loadProblem(slug) {
  try {
    return problemFromApiDetail(await getProblem(slug));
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
  'Internal Error': { color: 'var(--hard)' },
};

export default function ProblemSolve() {
  const { id } = useParams();
  const {
    data: loaded,
    source,
    loading,
    error: loadError,
  } = useResource(() => loadProblem(id), {
    fallback: () => problemFromMockDetail(id) ?? MISSING_PROBLEM,
    deps: [id],
  });
  const problem = loaded && !loaded.missing ? loaded : null;
  const { data: capabilities } = useResource(() => featuresApi(), {
    fallback: () => ({ ai_review: false }),
  });

  const [language, setLanguage] = useState('cpp');
  const [codes, setCodes] = useState({ ...starterCode });
  const [unlocked, setUnlocked] = useState(0);
  const [verdict, setVerdict] = useState(null);
  const [judging, setJudging] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [review, setReview] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  const code = codes[language] ?? '';

  useEffect(() => {
    setVerdict(null);
    setSubmitError(null);
    setReview(null);
    setReviewError(null);
    setUnlocked(0);
  }, [id]);

  const hints = problem?.hints ?? [];
  const usedHints = Math.min(unlocked, hints.length);
  const deduction = useMemo(
    () => hints.slice(0, usedHints).reduce((sum, h) => sum + (h.penalty ?? 0), 0),
    [hints, usedHints],
  );
  const effectivePoints = problem
    ? Math.max(0, Math.round((problem.points ?? 0) * (1 - Math.min(deduction, 100) / 100)))
    : 0;

  const submit = async () => {
    if (!problem || judging) return;
    setJudging(true);
    setVerdict(null);
    setSubmitError(null);
    setReview(null);
    setReviewError(null);

    if (source === 'demo') {
      setJudging(false);
      setSubmitError(
        'وضع الديمو: التصحيح الحقيقي محتاج الـ API شغال (وباك إند تصحيح). شغّل السيرفر وحط VITE_API_URL عشان التسليم يروح للـ judge.',
      );
      return;
    }

    try {
      const created = await submitSolution({
        problem_id: problem.id,
        language,
        code,
        hint_level: usedHints,
      });
      const result = await pollUntil(() => getSubmission(created.id), {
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
    } catch (err) {
      setSubmitError(err?.message || 'التسليم فشل');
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
      setReviewError(err?.message || 'المراجعة مش متاحة');
    } finally {
      setReviewing(false);
    }
  };

  if (!problem) {
    return (
      <AppShell
        title={loading ? 'حل مسألة' : 'المسألة مش موجودة'}
        crumb="بنك المسائل / مسألة مش موجودة"
      >
        {loading ? (
          <div className="card empty">جاري تحميل المسألة…</div>
        ) : (
          <NotFound
            title="المسألة مش موجودة"
            message={
              loadError
                ? 'حصل خطأ وإحنا بنجيب المسألة. جرّب تحدّث الصفحة أو ارجع لبنك المسائل.'
                : `مفيش مسألة بالمعرّف «${id}». يمكن اللينك قديم أو فيه غلطة في الكتابة.`
            }
          />
        )}
      </AppShell>
    );
  }

  const tone = verdict ? VERDICT_TONE[verdict.label] ?? {} : {};

  return (
    <AppShell title={problem.title} crumb="بنك المسائل / حل مسألة">
      <div className="page-head">
        <div className="page-head__text">
          <Link to="/problems" className="row" style={{ fontSize: 12.5, color: 'var(--muted-2)', marginBottom: 4 }}>
            <IconArrow width={14} height={14} />
            رجوع لبنك المسائل
          </Link>
          <h1 className="page-title">{problem.title}</h1>
          <p className="page-sub">
            {problem.source} · {effectivePoints} نقطة
            {deduction > 0 ? ` (خصم ${Math.min(deduction, 100)}% من التلميحات)` : ''} ·{' '}
            {problem.solveRate != null ? `نسبة الحل ${problem.solveRate}%` : 'نسبة الحل بتظهر بعد أول تسليم'}
          </p>
        </div>
        <div className="page-head__actions">
          <DifficultyBadge level={problem.difficulty} />
          {problem.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>
      </div>

      <div className="solve">
        {/* بيان المسألة */}
        <article className="statement">
          <div className="statement__head">
            <div className="statement__meta">
              <span className="problem-card__code">{problem.code}</span>
              <span className="badge badge--muted">الزمن {Math.round((problem.timeLimitMs ?? 2000) / 1000)}s</span>
              <span className="badge badge--muted">الذاكرة {problem.memoryLimitMb ?? 256}MB</span>
              <span className="badge badge--muted">Standard I/O</span>
            </div>
            <h2 className="statement__title">{problem.title}</h2>
          </div>

          <div className="statement__body">
            {(Array.isArray(problem.statement.intro)
              ? problem.statement.intro
              : [problem.statement.intro]
            )
              .filter(Boolean)
              .map((text, index) => (
                <p key={index}>{text}</p>
              ))}

            {problem.statement.ask && <p>{problem.statement.ask}</p>}

            <div className="statement__io">
              <div className="io-box">
                <b>المدخلات</b>
                {problem.statement.input}
              </div>
              <div className="io-box">
                <b>المخرجات</b>
                {problem.statement.output}
              </div>
            </div>

            {problem.statement.constraints.length > 0 && (
              <div>
                <div className="statement__h">الحدود</div>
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
                <div className="statement__h">المثال</div>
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
                      <p style={{ fontSize: 12.5, color: 'var(--muted-2)', marginTop: 8 }}>{sample.note}</p>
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
                aria-label="لغة البرمجة"
              >
                {Object.entries(languages).map(([key, l]) => (
                  <option key={key} value={key}>
                    {l.label}
                  </option>
                ))}
              </select>
              <span className="badge badge--muted">
                <span className="dot" style={{ background: 'var(--accent)' }} />
                حفظ تلقائي
              </span>
              <span className="editor-bar__spacer" />
              <button className="btn btn--ghost btn--sm" type="button" onClick={submit} disabled={judging}>
                <IconPlay width={14} height={14} />
                تشغيل
              </button>
              <button className="btn btn--primary btn--sm" type="button" onClick={submit} disabled={judging}>
                <IconSend width={14} height={14} />
                تسليم
              </button>
            </div>
            <CodeEditor
              value={code}
              onChange={(value) => setCodes((prev) => ({ ...prev, [language]: value }))}
              language={language}
            />
          </div>

          <div className={`console ${verdict?.label === 'Accepted' ? 'console--ok' : ''}`}>
            <div className="console__head">
              <span>النتيجة</span>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {languages[language].label}
              </span>
            </div>
            <div className="console__body">
              {judging && (
                <div className="console__verdict" style={{ color: 'var(--muted)' }}>
                  <span className="spinner" />
                  التسليم اترفع — الـ judge بيصحح في الخلفية…
                </div>
              )}

              {!judging && !verdict && !submitError && (
                <span>لسه مفيش تسليم. اكتب حلّك واضغط «تسليم» عشان تشوف النتيجة الحقيقية من الـ judge.</span>
              )}

              {submitError && (
                <div className="console__verdict" style={{ color: 'var(--hard)' }}>
                  {submitError}
                </div>
              )}

              {verdict && (
                <>
                  <div className="console__verdict" style={{ color: tone.color }}>
                    {tone.icon && <IconCheck width={16} height={16} />}
                    {verdict.label}
                    {verdict.total ? ` — ${verdict.passed ?? 0} / ${verdict.total} تست` : ''}
                  </div>
                  <div className="console__row">
                    <span>زمن التنفيذ</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {Number.isFinite(verdict.timeMs) ? `${verdict.timeMs}ms` : '—'}
                    </span>
                  </div>
                  <div className="console__row">
                    <span>الذاكرة</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {Number.isFinite(verdict.memoryKb) ? `${(verdict.memoryKb / 1024).toFixed(1)}MB` : '—'}
                    </span>
                  </div>
                  <div className="console__row">
                    <span>النقاط</span>
                    <span className="num" style={{ color: 'var(--accent)' }}>
                      +{verdict.points ?? 0}
                    </span>
                  </div>

                  {verdict.compileOutput && (
                    <pre
                      style={{
                        marginTop: 10,
                        padding: 10,
                        background: 'rgba(255,255,255,0.04)',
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
                          <span>العينة #{test.index + 1}</span>
                          <span
                            className="num"
                            style={{ color: test.status === 'pass' ? 'var(--accent)' : 'var(--hard)' }}
                          >
                            {test.status === 'pass' ? 'نجحت' : 'فشلت'}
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
                        {reviewing ? 'بتراجع…' : 'راجع الكود (تعقيد وأسلوب)'}
                      </button>

                      {reviewError && (
                        <div style={{ marginTop: 8, color: 'var(--hard)', fontSize: 12.5 }}>{reviewError}</div>
                      )}

                      {review && (
                        <div style={{ marginTop: 10 }}>
                          <div className="console__row">
                            <span>التعقيد الزمني التقديري</span>
                            <span className="num" style={{ color: 'var(--text-dim)' }}>
                              {review.time_complexity || '—'}
                            </span>
                          </div>
                          <div className="console__row">
                            <span>التعقيد المكاني التقديري</span>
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
                            تحليل ساكن على السيرفر — تقديري، مش حكم على صحة الحل.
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
                <div className="card__title">تلميحات تدريجية</div>
                <div className="card__hint">كل تلميح بيفتح خطوة تفكير، ومش بيوريك الحل</div>
              </div>
              <span className="badge badge--muted" style={{ marginInlineStart: 'auto' }}>
                {usedHints} من {hints.length}
              </span>
            </div>
            <div className="card__body">
              <div className="hints">
                {hints.length === 0 && <div className="hint__text">المسألة دي مالهاش تلميحات مكتوبة.</div>}
                {hints.map((h, i) => {
                  const open = i < usedHints;
                  return (
                    <div key={`${h.level}-${h.title}`} className={`hint ${open ? 'hint--open' : 'hint--locked'}`}>
                      <span className="hint__num">{open ? <IconCheck width={13} height={13} /> : h.level}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="hint__title">{open ? h.title : `تلميح ${h.level} — مقفول`}</div>
                        {open ? (
                          <p className="hint__text">{h.text}</p>
                        ) : (
                          <p className="hint__text">
                            {h.penalty > 0
                              ? `خصم ${h.penalty}% من نقاط المسألة`
                              : 'بدون خصم من نقاط المسألة'}
                          </p>
                        )}
                      </div>
                      {!open && (
                        <button
                          className="btn btn--secondary btn--sm hint__action"
                          type="button"
                          onClick={() => setUnlocked(i + 1)}
                        >
                          <IconLock width={13} height={13} />
                          افتح
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="hints__foot">
                <IconSpark width={13} height={13} />
                {source === 'demo'
                  ? 'وضع الديمو: التلميحات من البيانات التجريبية.'
                  : 'التلميحات مؤلفة مع كل مسألة في جدول problem_hints — مفيش أي API مدفوع في المسار ده. الخصم بيتطبق على نقاط التسليم في السيرفر.'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
