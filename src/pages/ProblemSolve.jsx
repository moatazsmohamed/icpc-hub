import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import CodeEditor, { languages } from '../components/CodeEditor';
import DifficultyBadge from '../components/DifficultyBadge';
import { problems, starterCode } from '../data/mock';
import { IconArrow, IconCheck, IconLock, IconPlay, IconSend, IconSpark } from '../components/Icons';

export default function ProblemSolve() {
  const { id } = useParams();
  const problem = useMemo(() => problems.find((p) => p.id === id) || problems[0], [id]);

  const [language, setLanguage] = useState('cpp');
  const [code, setCode] = useState(starterCode.cpp);
  const [unlocked, setUnlocked] = useState(1);
  const [verdict, setVerdict] = useState(null);
  const [judging, setJudging] = useState(false);

  useEffect(() => {
    setCode(starterCode[language]);
    setVerdict(null);
  }, [language, problem.id]);

  const hints = problem.statement.hints;
  const usedHints = unlocked - 1;

  const submit = () => {
    if (judging) return;
    setJudging(true);
    setVerdict(null);
    // محاكاة استجابة الـ judge — في المرحلة الجاية بيتنفذ فعليًا على Piston
    setTimeout(() => {
      setJudging(false);
      setVerdict({
        status: 'Accepted',
        passed: 12,
        total: 12,
        time: '0.31s',
        memory: '8.4MB',
      });
    }, 1400);
  };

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
            {problem.source} · {problem.points} نقطة · نسبة الحل {problem.solveRate}%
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
              <span className="badge badge--muted">الزمن 2s</span>
              <span className="badge badge--muted">الذاكرة 256MB</span>
              <span className="badge badge--muted">Standard I/O</span>
            </div>
            <h2 className="statement__title">{problem.title}</h2>
          </div>

          <div className="statement__body">
            <p>{problem.statement.intro}</p>
            <p>{problem.statement.ask}</p>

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

            <div>
              <div className="statement__h">المثال</div>
              <div className="sample" style={{ marginTop: 8 }}>
                <div>
                  <div className="sample__label">input</div>
                  <pre>{problem.statement.samples[0].input}</pre>
                </div>
                <div>
                  <div className="sample__label">output</div>
                  <pre>{problem.statement.samples[0].output}</pre>
                </div>
              </div>
              <p style={{ fontSize: 12.5, color: 'var(--muted-2)', marginTop: 8 }}>
                {problem.statement.samples[0].note}
              </p>
            </div>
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
              <button className="btn btn--ghost btn--sm" type="button" onClick={submit}>
                <IconPlay width={14} height={14} />
                تشغيل
              </button>
              <button className="btn btn--primary btn--sm" type="button" onClick={submit} disabled={judging}>
                <IconSend width={14} height={14} />
                تسليم
              </button>
            </div>
            <CodeEditor value={code} onChange={setCode} language={language} />
          </div>

          <div className={`console ${verdict ? 'console--ok' : ''}`}>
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
                  جاري التصحيح على 12 تست…
                </div>
              )}
              {!judging && !verdict && (
                <span>لسه مفيش تسليم. اكتب حلّك واضغط «تسليم» عشان تشوف النتيجة.</span>
              )}
              {verdict && (
                <>
                  <div className="console__verdict">
                    <IconCheck width={16} height={16} />
                    Accepted — {verdict.passed} / {verdict.total} تست
                  </div>
                  <div className="console__row">
                    <span>زمن التنفيذ</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {verdict.time}
                    </span>
                  </div>
                  <div className="console__row">
                    <span>الذاكرة</span>
                    <span className="num" style={{ color: 'var(--text-dim)' }}>
                      {verdict.memory}
                    </span>
                  </div>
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
                {hints.map((h, i) => {
                  const open = i < unlocked;
                  return (
                    <div key={h.title} className={`hint ${open ? 'hint--open' : 'hint--locked'}`}>
                      <span className="hint__num">{open ? <IconCheck width={13} height={13} /> : i + 1}</span>
                      <div style={{ minWidth: 0 }}>
                        <div className="hint__title">{open ? h.title : `تلميح ${i + 1} — مقفول`}</div>
                        {open ? (
                          <p className="hint__text">{h.text}</p>
                        ) : (
                          <p className="hint__text">{h.cost}</p>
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
                الـ hints بتتولّد من الباك إند في المرحلة الرابعة — هنا شكلها وبياناتها تجريبية.
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
