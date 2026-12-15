import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { analyseContest, nextContestPlan, perMember, performanceTrend } from '../lib/cfPostMortem.js';
import { bankLink, suggestedLevel, topicsForTags } from '../lib/cfTags.js';
import {
  CfError,
  fetchContest,
  fetchContestSubmissions,
  parseHandles,
  validateContestId,
  validateHandle,
} from '../lib/codeforces.js';
import { IconAlert, IconBolt, IconCheck, IconClock, IconTarget, IconTrophy, IconUsers } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/cfpostmortem.css';

const VERDICT_AR = {
  accepted: 'Accepted',
  wrong: 'Wrong Answer',
  tle: 'Time Limit',
  mle: 'Memory Limit',
  runtime: 'Runtime Error',
  compile: 'Compile Error',
  other: 'Rejected',
  pending: 'Testing',
};

function clockOf(sec) {
  const safe = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function cairoDate(seconds) {
  if (!Number.isFinite(Number(seconds))) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Cairo',
    }).format(new Date(Number(seconds) * 1000));
  } catch {
    return '—';
  }
}

/** خريطة المسائل: صف لكل مسألة، نقطة لكل محاولة، وتفصيل عند الوقوف على أي لحظة. */
function Timeline({ analysis, t }) {
  const [hover, setHover] = useState(null);
  const W = 900;
  const rowH = 34;
  const padTop = 26;
  const padBottom = 30;
  const problems = analysis.problems;
  const H = padTop + padBottom + Math.max(1, problems.length) * rowH;
  const duration = analysis.contest.durationSec || 1;
  const x = (sec) => 40 + (Math.min(Math.max(sec, 0), duration) / duration) * (W - 60);
  const rowIndex = new Map(problems.map((problem, i) => [problem.index, i]));
  const y = (index) => padTop + (rowIndex.get(index) ?? 0) * rowH + rowH / 2;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(duration * ratio));

  return (
    <div className="cf-timeline-wrap">
      <svg
        className="cf-timeline"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t('خط زمني لكل محاولة في المسابقة')}
      >
        {ticks.map((sec) => (
          <g key={'tick-' + sec}>
            <line x1={x(sec)} x2={x(sec)} y1={padTop - 8} y2={H - padBottom + 6} className="cf-grid" />
            <text x={x(sec)} y={H - 8} textAnchor="middle" className="cf-axis">
              {Math.round(sec / 60)}′
            </text>
          </g>
        ))}
        {problems.map((problem, i) => (
          <g key={'row-' + problem.index}>
            <line x1={40} x2={W - 20} y1={y(problem.index)} y2={y(problem.index)} className="cf-row-line" />
            <text x={W - 14} y={y(problem.index) + 4} textAnchor="end" className="cf-row-label">
              {problem.index}
            </text>
            {i === 0 && null}
          </g>
        ))}
        {analysis.timeline.map((event, i) => (
          <g key={'ev-' + event.id + '-' + i}>
            <circle
              cx={x(event.atSec)}
              cy={y(event.problemIndex)}
              r={event.group === 'accepted' ? 7 : 5.5}
              className={'cf-dot cf-dot--' + event.group}
              tabIndex={0}
              role="button"
              aria-label={`${event.problemIndex} ${VERDICT_AR[event.group] ?? event.group} ${clockOf(event.atSec)}`}
              onMouseEnter={() => setHover({ ...event, cx: x(event.atSec), cy: y(event.problemIndex) })}
              onFocus={() => setHover({ ...event, cx: x(event.atSec), cy: y(event.problemIndex) })}
              onMouseLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
            >
              <title>{`${event.problemIndex} · ${VERDICT_AR[event.group] ?? event.group} · ${clockOf(event.atSec)}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      {hover && (
        <div
          className="cf-tip"
          style={{
            left: `${(hover.cx / W) * 100}%`,
            top: `${(hover.cy / H) * 100}%`,
          }}
        >
          <strong>
            {hover.problemIndex} · {VERDICT_AR[hover.group] ?? hover.group}
          </strong>
          <span>{t('عند الدقيقة {m} من الجولة', { m: hover.minute })}</span>
          {hover.handle ? <span>@{hover.handle}</span> : null}
        </div>
      )}
    </div>
  );
}

export default function CfPostMortem() {
  const t = useT();
  const [handles, setHandles] = useState('');
  const [contestId, setContestId] = useState('');
  const [members, setMembers] = useState('');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const formRef = useRef(null);
  const [params, setParams] = useSearchParams();

  const analysis = useMemo(() => report?.analysis ?? null, [report]);

  // لينك مشاركة: التقرير بيتبني تاني من نفس المدخلات (بيانات Codeforces عامة)،
  // فمفيش تخزين ولا حساب ولا بيانات محفوظة على السيرفر.
  useEffect(() => {
    const sharedHandles = params.get('handles');
    const sharedContest = params.get('contest');
    if (!sharedHandles || !sharedContest) return;
    setHandles(sharedHandles);
    setContestId(sharedContest);
    const sharedMembers = params.get('members');
    if (sharedMembers) setMembers(sharedMembers);
    const timer = setTimeout(() => formRef.current?.requestSubmit?.(), 60);
    return () => clearTimeout(timer);
    // مرة واحدة عند الفتح من لينك مشترك
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(event) {
    event?.preventDefault?.();
    const list = parseHandles(handles);
    setFormError(null);
    if (list.length === 0) {
      setFormError(t('اكتب اسم مستخدم واحد على الأقل.'));
      return;
    }
    for (const handle of list) {
      const message = validateHandle(handle);
      if (message) {
        setFormError(t(message));
        return;
      }
    }
    const contestError = validateContestId(contestId);
    if (contestError) {
      setFormError(t(contestError));
      return;
    }

    setStatus('loading');
    setError(null);
    setReport(null);
    setProgress(null);
    try {
      const { contest, problems } = await fetchContest(contestId.trim());
      const { submissions, missingHandles, historyByHandle } = await fetchContestSubmissions(list, contestId.trim(), {
        onProgress: (p) => setProgress(p),
      });
      if (missingHandles.length === list.length) {
        throw new CfError('handle-not-found', 'كل الأسماء اللي كتبتها مش موجودة على Codeforces.');
      }
      const analysisResult = analyseContest({
        contest: { ...contest, problems },
        submissions,
        handles: list,
        memberNames: Object.fromEntries(
          members
            .split(/[\n,،]+/)
            .map((item) => item.trim())
            .filter(Boolean)
            .map((name, index) => [list[index] ?? name, name]),
        ),
      });
      if (analysisResult.empty) {
        setStatus('empty');
        setReport({ analysis: analysisResult, missingHandles, contest });
        return;
      }
      const memberRows = perMember({
        problems: analysisResult.problems,
        rows: analysisResult.rows,
        handles: list,
      });
      const trend = performanceTrend(historyByHandle ?? {}, { excludeContestId: contestId.trim() });
      const plan = nextContestPlan(analysisResult, memberRows);
      setReport({ analysis: analysisResult, missingHandles, contest, members: memberRows, trend, plan });
      setStatus('done');
    } catch (err) {
      const kind = err instanceof CfError ? err.kind : 'api';
      setError(t(messageForKind(kind)));
      setStatus('error');
    } finally {
      setProgress(null);
    }
  }

  function messageForKind(kind) {
    if (kind === 'handle-not-found') return 'اسم المستخدم ده مش موجود على Codeforces. راجع الحروف بالظبط.';
    if (kind === 'contest-not-found') return 'رقم المسابقة ده مش موجود على Codeforces.';
    if (kind === 'rate-limited') return 'Codeforces وقفت الطلبات مؤقتًا. استنى دقيقة وجرّب تاني.';
    if (kind === 'network') return 'مش قادرين نوصل لـCodeforces دلوقتي. جرّب بعد شوية.';
    return 'حصلت مشكلة وإحنا بنجيب البيانات من Codeforces. جرّب تاني.';
  }

  async function copySummary() {
    if (!analysis) return;
    const lines = [
      `${analysis.contest.name} (#${analysis.contest.id})`,
      t('حليت {s} من {n} مسألة', { s: analysis.solvedCount, n: analysis.problemsCount }),
      t('الجزاء التقديري: {p} دقيقة', { p: analysis.penaltyTotal }),
      t('عدد المحاولات: {a}', { a: analysis.attemptsTotal }),
      ...analysis.reasons.map((reason) => `${reasonTitle(reason, t)}: ${reasonEvidence(reason, analysis, t)}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  async function shareReport() {
    const list = parseHandles(handles).join(',');
    const next = new URLSearchParams({ handles: list, contest: contestId.trim() });
    if (members.trim()) next.set('members', members.trim());
    setParams(next, { replace: true });
    const url = `${window.location.origin}/cf-postmortem?${next.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 2500);
    } catch {
      setShared(false);
    }
  }

  return (
    <AppShell title={t('تحليل مسابقة Codeforces')} crumb="تحليل Codeforces">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('تحليل مسابقة Codeforces')}</h1>
          <p className="page-sub">
            {t('حط اسم المستخدم ورقم المسابقة، وطلع تقرير كامل: إيه اللي حصل، فين ضاع الوقت، وإيه اللي تعمله المرة الجاية.')}
          </p>
        </div>
      </div>

      <form className="cf-form" onSubmit={run} ref={formRef}>
        <label className="cf-field">
          <span>{t('أسماء المستخدمين (handle)')}</span>
          <input
            value={handles}
            onChange={(event) => setHandles(event.target.value)}
            placeholder={t('مثال: tourist, Benq')}
            dir="ltr"
            autoComplete="off"
          />
          <small>{t('واحد أو أكتر، مفصولين بمسافة أو فاصلة. اختياري: أسماء الأعضاء بالترتيب.')}</small>
        </label>
        <label className="cf-field cf-field--sm">
          <span>{t('رقم المسابقة')}</span>
          <input
            value={contestId}
            onChange={(event) => setContestId(event.target.value)}
            placeholder="1900"
            dir="ltr"
            inputMode="numeric"
            autoComplete="off"
          />
        </label>
        <label className="cf-field">
          <span>{t('أسماء الأعضاء (اختياري)')}</span>
          <input value={members} onChange={(event) => setMembers(event.target.value)} placeholder={t('مريم، معتز')} />
        </label>
        <button type="submit" className="btn btn--primary btn--sm" disabled={status === 'loading'}>
          <IconBolt width={15} height={15} />
          {status === 'loading' ? t('بنجيب البيانات…') : t('اعمل التحليل')}
        </button>
      </form>

      {formError && (
        <p className="cf-formerror" role="alert">
          {formError}
        </p>
      )}

      {status === 'loading' && (
        <div className="cf-skeleton" role="status" aria-live="polite">
          <div className="cf-skeleton__bar" />
          <div className="cf-skeleton__cards">
            <span /><span /><span /><span />
          </div>
          <p className="cf-note">
            {progress
              ? t('بنجيب تسليمات @{h} ({i} من {n})…', { h: progress.handle, i: progress.index + 1, n: progress.total })
              : t('بنجيب بيانات المسابقة…')}
          </p>
        </div>
      )}

      {status === 'error' && error && (
        <div className="cf-error" role="alert">
          <IconAlert width={18} height={18} />
          <div>
            <strong>{t('مش قادرين نكمّل')}</strong>
            <p>{error}</p>
            <button type="button" className="btn btn--secondary btn--sm" onClick={run}>
              {t('جرّب تاني')}
            </button>
          </div>
        </div>
      )}

      {report && report.missingHandles?.length > 0 && (
        <p className="cf-note">
          {t('اتجاهلنا أسماء مش موجودة: {list}', { list: report.missingHandles.join('، ') })}
        </p>
      )}

      {status === 'empty' && analysis && (
        <div className="cf-empty">
          <h2>{t('مفيش تسليمات في المسابقة دي')}</h2>
          <p>
            {t('مفيش أي تسليم من {h} في «{c}» (#{id}). راجع رقم المسابقة أو اسم المستخدم.', {
              h: analysis.handles.join('، '),
              c: analysis.contest.name,
              id: analysis.contest.id,
            })}
          </p>
        </div>
      )}

      {analysis && !analysis.empty && (
        <>
          <section className="cf-head">
            <div>
              <h2 className="cf-title">{analysis.contest.name}</h2>
              <p className="cf-sub">
                #{analysis.contest.id} · {cairoDate(analysis.contest.startTimeSeconds)} ·{' '}
                {t('مدة {m} دقيقة', { m: Math.round(analysis.contest.durationSec / 60) })} ·{' '}
                {analysis.handles.map((handle) => '@' + handle).join(' · ')}
              </p>
            </div>
            <div className="cf-actions">
              <button type="button" className="btn btn--secondary btn--sm" onClick={copySummary}>
                {copied ? t('اتنسخ') : t('انسخ الملخص')}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={shareReport}>
                {shared ? t('اتنسخ لينك المشاركة') : t('شارك التقرير')}
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => window.print()}>
                {t('طباعة / PDF')}
              </button>
            </div>
          </section>

          <section className="cf-summary" aria-labelledby="cf-summary-title">
            <h3 className="cf-h3" id="cf-summary-title">
              <IconCheck width={16} height={16} />
              {t('الملخص التنفيذي')}
            </h3>
            <p className="cf-summary__text">{executiveSummary(analysis, t)}</p>
          </section>

          <section className="cf-kpis" aria-label={t('مؤشرات')}>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('مسائل محلولة')}</span>
              <strong className="cf-kpi__num">
                {analysis.solvedCount}/{analysis.problemsCount}
              </strong>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('الجزاء التقديري')}</span>
              <strong className="cf-kpi__num">{analysis.penaltyTotal}′</strong>
              <small>{t('دقايق الحل + ٢٠ لكل محاولة مرفوضة قبل الحل')}</small>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('عدد المحاولات')}</span>
              <strong className="cf-kpi__num">{analysis.attemptsTotal}</strong>
              <small>{t('{w} مرفوضة', { w: analysis.attemptsTotal - analysis.solvedCount })}</small>
            </div>
            <div className="cf-kpi">
              <span className="cf-kpi__label">{t('وقت نشاط')}</span>
              <strong className="cf-kpi__num">{Math.round(analysis.activeSec / 60)}′</strong>
              <small>{t('من أول محاولة لآخرها')}</small>
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-timeline-title">
            <h3 className="cf-h3" id="cf-timeline-title">
              <IconClock width={16} height={16} />
              {t('الخط الزمني')}
            </h3>
            <p className="cf-note">{t('كل نقطة محاولة. قف على أي نقطة تشوف المسألة والنتيجة والدقيقة.')}</p>
            <Timeline analysis={analysis} t={t} />
            <div className="cf-legend">
              {['accepted', 'wrong', 'tle', 'compile', 'runtime'].map((group) => (
                <span key={group} className="cf-legend__item">
                  <i className={'cf-dot cf-dot--' + group} />
                  {VERDICT_AR[group]}
                </span>
              ))}
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-dist-title">
            <h3 className="cf-h3" id="cf-dist-title">
              <IconBolt width={16} height={16} />
              {t('توزيع الوقت')}
            </h3>
            <div className="cf-bars">
              {analysis.distribution.map((bucket) => {
                const max = Math.max(1, ...analysis.distribution.map((b) => b.attempts));
                return (
                  <div className="cf-bar" key={'b-' + bucket.startSec}>
                    <div
                      className={'cf-bar__stack' + (bucket.attempts ? '' : ' cf-bar__stack--empty')}
                      style={{ height: bucket.attempts ? `${(bucket.attempts / max) * 100}%` : '0%' }}
                    >
                      <span className="cf-bar__solves" style={{ height: `${bucket.attempts ? (bucket.solves / bucket.attempts) * 100 : 0}%` }} />
                    </div>
                    <span className="cf-bar__label">{Math.round(bucket.startSec / 60)}′</span>
                  </div>
                );
              })}
            </div>
            <p className="cf-note">
              {t('الجزء الأخضر = مسائل اتحلت في الفترة دي. أطول عمود = أكتر وقت محاولات.')}
            </p>
          </section>

          <section className="cf-card" aria-labelledby="cf-reasons-title">
            <h3 className="cf-h3" id="cf-reasons-title">
              <IconAlert width={16} height={16} />
              {t('أهم أسباب ضياع الوقت')}
            </h3>
            <ol className="cf-reasons">
              {analysis.reasons.map((reason, index) => (
                <li key={reason.key + index}>
                  <strong>{reasonTitle(reason, t)}</strong>
                  <span>{reasonEvidence(reason, analysis, t)}</span>
                </li>
              ))}
              {analysis.reasons.length === 0 && <li>{t('مفيش نمط سلبي واضح في التسليمات دي.')}</li>}
            </ol>
          </section>

          {report.members?.length > 0 && (
            <section className="cf-card" aria-labelledby="cf-members-title">
              <h3 className="cf-h3" id="cf-members-title">
                <IconUsers width={16} height={16} />
                {t('تفصيل كل عضو')}
              </h3>
              <div className="cf-table" role="table" aria-label={t('تفصيل كل عضو')}>
                <div className="cf-tr cf-tr--head" role="row">
                  <span role="columnheader">{t('العضو')}</span>
                  <span role="columnheader">{t('محلولة')}</span>
                  <span role="columnheader">{t('محاولات')}</span>
                  <span role="columnheader">{t('غلط')}</span>
                  <span role="columnheader">{t('الجزاء')}</span>
                  <span role="columnheader">{t('وقت النشاط')}</span>
                  <span role="columnheader">{t('المسائل')}</span>
                </div>
                {report.members.map((member) => (
                  <div className="cf-tr" role="row" key={member.handle}>
                    <span role="cell" className="cf-td-name">
                      {analysis.memberNames?.[member.handle] ?? '@' + member.handle}
                    </span>
                    <span role="cell">{member.solved}</span>
                    <span role="cell">{member.attempts}</span>
                    <span role="cell">{member.wrong}</span>
                    <span role="cell">{member.penalty}′</span>
                    <span role="cell">{member.investedMin}′</span>
                    <span role="cell" className="cf-td-probs">
                      {member.solvedIndexes.length ? member.solvedIndexes.join(' · ') : t('مفيش')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="cf-note">{t('كل رقم هنا محسوب من تسليمات العضو نفسه، والجزاء بنفس قاعدة ICPC.')}</p>
            </section>
          )}

          {report.trend?.length > 1 && (
            <section className="cf-card" aria-labelledby="cf-trend-title">
              <h3 className="cf-h3" id="cf-trend-title">
                <IconBolt width={16} height={16} />
                {t('اتجاه الأداء في المسابقات اللي فاتت')}
              </h3>
              <div className="cf-trend">
                {report.trend.map((row) => (
                  <div className="cf-trend__col" key={'trend-' + row.contestId}>
                    <div className="cf-trend__bar" style={{ height: `${Math.max(4, row.solveRate)}%` }} />
                    <span className="cf-trend__val">{row.solved}</span>
                    <span className="cf-trend__id">#{row.contestId}</span>
                  </div>
                ))}
              </div>
              <p className="cf-note">
                {t('كل عمود مسابقة ظهرت في آخر تسليمات لكم: الرقم فوقه عدد المسائل اللي اتحلت فيها. آخر مسابقة على اليمين.')}
              </p>
            </section>
          )}

          <section className="cf-card" aria-labelledby="cf-table-title">
            <h3 className="cf-h3" id="cf-table-title">
              <IconTrophy width={16} height={16} />
              {t('مسألة بمسألة')}
            </h3>
            <div className="cf-table" role="table" aria-label={t('مسألة بمسألة')}>
              <div className="cf-tr cf-tr--head" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">{t('المسألة')}</span>
                <span role="columnheader">{t('الحالة')}</span>
                <span role="columnheader">{t('محاولات')}</span>
                <span role="columnheader">{t('غلط قبل الحل')}</span>
                <span role="columnheader">{t('وقت أول حل')}</span>
                <span role="columnheader">{t('الجزاء')}</span>
                <span role="columnheader">{t('تدريب')}</span>
              </div>
              {analysis.problems.map((problem) => (
                <div className="cf-tr" role="row" key={problem.index}>
                  <span role="cell" className="cf-td-code">{problem.index}</span>
                  <span role="cell" className="cf-td-name">{problem.name}</span>
                  <span role="cell">
                    <span className={'cf-pill cf-pill--' + (problem.solved ? 'ok' : problem.attempts ? 'bad' : 'none')}>
                      {problem.solved ? t('محلولة') : problem.attempts ? t('مااتحلتش') : t('ماتلمستش')}
                    </span>
                  </span>
                  <span role="cell">{problem.attempts}</span>
                  <span role="cell">{problem.wrongBeforeAc}</span>
                  <span role="cell">{problem.solved ? clockOf(problem.firstSolveSec) : '—'}</span>
                  <span role="cell">{problem.penaltyMin ?? '—'}</span>
                  <span role="cell" className="cf-td-link">
                    {!problem.solved && problem.attempts > 0 && topicsForTags(problem.tags)[0] ? (
                      <Link to={bankLink(topicsForTags(problem.tags)[0], suggestedLevel(problem.index))}>
                        {t('تدرّب على {topic}', { topic: topicsForTags(problem.tags)[0] })}
                      </Link>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="cf-card" aria-labelledby="cf-rec-title">
            <h3 className="cf-h3" id="cf-rec-title">
              <IconTarget width={16} height={16} />
              {t('توصيات للكونتست الجاي')}
            </h3>
            <ul className="cf-recs">
              {analysis.recommendations.map((rec, index) => (
                <li key={rec.key + index}>{recommendationText(rec, analysis, t)}</li>
              ))}
            </ul>
          </section>

          {report.plan && (
            <section className="cf-card" aria-labelledby="cf-plan-title">
              <h3 className="cf-h3" id="cf-plan-title">
                <IconTarget width={16} height={16} />
                {t('خطة الكونتست الجاي')}
              </h3>
              <ul className="cf-recs">
                <li>
                  {t('حد أقصى {m} دقيقة للمسألة الواحدة (متوسط حلولكم كان {a} دقيقة) — بعد كده سيبوها وارجعلها في الآخر.', {
                    m: report.plan.capMinutes,
                    a: report.plan.averageSolveMinutes ?? '—',
                  })}
                </li>
                {report.plan.roles.map((role) => (
                  <li key={'role-' + role.handle}>
                    {role.role === 'solver' &&
                      t('{h}: يبدأ بالمسألة الأولى ويقود الحل (حل {s} في الجولة دي).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        s: role.evidence.solved,
                      })}
                    {role.role === 'explorer' &&
                      t('{h}: يقرا المسائل الباقية ويجرب الأفكار (عمل {a} محاولة).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        a: role.evidence.attempts,
                      })}
                    {role.role === 'reviewer' &&
                      t('{h}: يراجع الكود والحالات الحدّية قبل كل إرسال (عنده {w} محاولة غلط).', {
                        h: analysis.memberNames?.[role.handle] ?? '@' + role.handle,
                        w: role.evidence.wrong,
                      })}
                  </li>
                ))}
                <li>
                  {report.plan.checkpoint === 'compile' &&
                    t('نقطة مراجعة قبل الإرسال: جرّبوا الكود على العينة الأول — كان فيه {c} خطأ ترجمة في الجولة دي.', {
                      c: report.plan.checkpointCount,
                    })}
                  {report.plan.checkpoint === 'sample' &&
                    t('نقطة مراجعة قبل الإرسال: الشرط والحالات الحدّية على ورقة قبل الكود — كان فيه {c} إجابة غلط.', {
                      c: report.plan.checkpointCount,
                    })}
                  {report.plan.checkpoint === 'review' &&
                    t('نقطة مراجعة قبل الإرسال: زميل يقرا الكود قبل التسليم — الجولة دي كانت نضيفة، خلّوها عادة.')}
                </li>
              </ul>
            </section>
          )}

          <p className="cf-note cf-note--foot">
            {t('الأرقام كلها محسوبة من تسليمات المسابقة على Codeforces. الجزاء تقديري بقواعد ICPC ومش بيحسب أخطاء الترجمة ({ce} في الجولة دي).', {
              ce: analysis.penaltyRule.compileErrorsExcluded,
            })}
          </p>
        </>
      )}
    </AppShell>
  );
}

/* ====== نصوص التقرير ====== */

export function executiveSummary(analysis, t) {
  return t(
    'حليت {s} من أصل {n} مسائل في {m} دقيقة من المحاولات. الجزاء التقديري {p} دقيقة، وعدد المحاولات {a}. {fast} {slow}',
    {
      s: analysis.solvedCount,
      n: analysis.problemsCount,
      m: Math.round(analysis.activeSec / 60),
      p: analysis.penaltyTotal,
      a: analysis.attemptsTotal,
      fast: analysis.fastest
        ? t('أسرع حل: مسألة {i} في الدقيقة {m}.', { i: analysis.fastest.index, m: analysis.fastest.minutes })
        : '',
      slow: analysis.slowest
        ? t('أبطأ حل: مسألة {i} في الدقيقة {m}.', { i: analysis.slowest.index, m: analysis.slowest.minutes })
        : '',
    },
  );
}

export function reasonTitle(reason, t) {
  if (reason.key === 'stuck') return t('وقت مستثمر في مسألة مااتحلتش');
  if (reason.key === 'retries') return t('محاولات مرفوضة متكررة على مسألة واحدة');
  if (reason.key === 'idle') return t('فترة بدون أي محاولة');
  if (reason.key === 'untried') return t('مسائل ماتلمستش خالص');
  return t('سبب تاني');
}

export function reasonEvidence(reason, analysis, t) {
  if (reason.key === 'stuck') {
    return t('مسألة {i}: {a} محاولة على مدى {m} دقيقة من غير حل. دي المسألة اللي خدت أكبر وقت من غير مقابل.', {
      i: reason.index,
      a: reason.attempts,
      m: reason.minutes,
    });
  }
  if (reason.key === 'retries') {
    return t('مسألة {i}: {a} محاولة مرفوضة قبل الحل. كل واحدة منهم بتضيف ٢٠ دقيقة على الجزاء.', {
      i: reason.index,
      a: reason.attempts,
    });
  }
  if (reason.key === 'idle') {
    const kindText =
      reason.kind === 'start'
        ? t('من بداية الجولة لحد أول محاولة')
        : reason.kind === 'end'
          ? t('من آخر محاولة لآخر الجولة')
          : t('بين محاولتين');
    return t('{m} دقيقة من غير أي محاولة ({k}).', { m: reason.minutes, k: kindText });
  }
  if (reason.key === 'untried') {
    return t('{c} مسألة من مسائل الجولة ماتفتحتش أصلًا. لو حليت واحدة منهم كانت النتيجة اتغيرت.', {
      c: reason.count,
    });
  }
  return '';
}

export function recommendationText(rec, analysis, t) {
  if (rec.key === 'compile') {
    return t('فيه {c} خطأ ترجمة — جرّب الكود على العينة قبل التسليم، وده وقته ضايع ببلاش.', { c: rec.count });
  }
  if (rec.key === 'read-statement') {
    return t('{c} إجابة غلط — خد دقيقتين زيادة في قراءة الشرط والحالات الحدّية قبل أول تسليم.', { c: rec.count });
  }
  if (rec.key === 'swap') {
    return t('لو مسألة {i} خدت أكتر من ٣ محاولات من غير حل، سيبها وارجعلها في الآخر.', { i: rec.index });
  }
  if (rec.key === 'plan') {
    return t('كان فيه {m} دقيقة بدون محاولة — اتفقوا على ترتيب المسائل قبل بداية الجولة.', { m: rec.minutes });
  }
  if (rec.key === 'first-pass') {
    return t('{c} مسألة ماتلمستش — اقراها كلها في أول ١٠ دقايق وحددوا الأنسب لفريقكم.', { c: rec.count });
  }
  return t('الأداء متوازن في الجولة دي — كرروا نفس الخطة وحاولوا مسألة أصعب في المرة الجاية.');
}
