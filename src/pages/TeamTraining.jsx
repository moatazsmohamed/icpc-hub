import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { CfError, fetchContest, fetchContestSubmissions, parseHandles, validateContestId, validateHandle } from '../lib/codeforces.js';
import { analyseContest, perMember } from '../lib/cfPostMortem.js';
import { TEAM_SIZE, readTeam, roundStrategy, saveTeam, teamTopicProfile, validateTeam } from '../lib/teamTraining.js';
import { IconAlert, IconBolt, IconTarget, IconUsers, IconArrow } from '../components/Icons';
import { useT } from '../i18n/index.js';
import '../styles/cfpostmortem.css';
import '../styles/teamtraining.css';

const STORAGE = typeof window === 'undefined' ? null : window.localStorage;

const emptyRow = () => ({ name: '', handle: '' });

/**
 * تدريب الفريق: ٣ لاعيبة، أدوار، خريطة نقاط ضعف (مواضيع × أعضاء)،
 * واستراتيجية جولة بتوزّع المسائل على الأعضاء حسب أدائهم الحقيقي على
 * Codeforces. كل الأرقام من تسليماتهم الفعلية.
 */
export default function TeamTraining() {
  const t = useT();
  const saved = useMemo(() => readTeam(STORAGE), []);
  const [rows, setRows] = useState(() => {
    const base = saved?.members?.map((member) => ({ name: member.name ?? '', handle: member.handle })) ?? [];
    while (base.length < TEAM_SIZE) base.push(emptyRow());
    return base.slice(0, TEAM_SIZE);
  });
  const [contestId, setContestId] = useState('');
  const [status, setStatus] = useState('idle');
  const [formError, setFormError] = useState(null);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [savedTeam, setSavedTeam] = useState(Boolean(saved));

  useEffect(() => {
    if (!result) return;
    saveTeam(STORAGE, { members: result.members.map((m) => ({ handle: m.handle, name: m.name })) });
    setSavedTeam(true);
  }, [result]);

  const members = rows
    .map((row) => ({ name: row.name.trim(), handle: row.handle.trim() }))
    .filter((row) => row.handle);

  async function run(event) {
    event?.preventDefault?.();
    setFormError(null);
    setError(null);
    const teamError = validateTeam(members);
    if (teamError) {
      setFormError(t(teamError));
      return;
    }
    for (const member of members) {
      const message = validateHandle(member.handle);
      if (message) {
        setFormError(t(message));
        return;
      }
    }
    const wantsContest = contestId.trim().length > 0;
    if (wantsContest) {
      const contestError = validateContestId(contestId);
      if (contestError) {
        setFormError(t(contestError));
        return;
      }
    }

    setStatus('loading');
    setResult(null);
    try {
      const handles = members.map((member) => member.handle);
      let contest = null;
      let contestAnalysis = null;
      let contestMembers = null;
      let history = {};
      if (wantsContest) {
        const loaded = await fetchContest(contestId.trim());
        const fetched = await fetchContestSubmissions(handles, contestId.trim(), {
          onProgress: (p) => setProgress(p),
        });
        history = fetched.historyByHandle ?? {};
        contest = { ...loaded.contest, problems: loaded.problems };
        contestAnalysis = analyseContest({ contest, submissions: fetched.submissions, handles });
        contestMembers = perMember({
          problems: contestAnalysis.problems,
          rows: contestAnalysis.rows,
          handles,
        });
      } else {
        const fetched = await fetchContestSubmissions(handles, '__none__', {
          onProgress: (p) => setProgress(p),
        });
        history = fetched.historyByHandle ?? {};
      }

      const profile = teamTopicProfile(history, members);
      const strategy = contest
        ? roundStrategy({ problems: contest.problems, profile, capMinutes: 40 })
        : null;
      setResult({ members, profile, contest, contestAnalysis, contestMembers, strategy });
      setStatus('done');
    } catch (err) {
      const kind = err instanceof CfError ? err.kind : 'api';
      setError(
        t(
          kind === 'handle-not-found'
            ? 'واحد من الأسماء مش موجود على Codeforces. راجع الحروف بالظبط.'
            : kind === 'contest-not-found'
              ? 'رقم المسابقة ده مش موجود على Codeforces.'
              : kind === 'rate-limited'
                ? 'Codeforces وقفت الطلبات مؤقتًا. استنى دقيقة وجرّب تاني.'
                : kind === 'network'
                  ? 'مش قادرين نوصل لـCodeforces دلوقتي. جرّب بعد شوية.'
                  : 'حصلت مشكلة وإحنا بنجيب البيانات. جرّب تاني.',
        ),
      );
      setStatus('error');
    } finally {
      setProgress(null);
    }
  }

  return (
    <AppShell title={t('تدريب الفريق')} crumb="تدريب الفريق">
      <div className="page-head">
        <div className="page-head__text">
          <h1 className="page-title">{t('تدريب الفريق')}</h1>
          <p className="page-sub">
            {t('الفريق وحدة واحدة: ٣ لاعيبة، أدوار، خريطة نقاط ضعف، وخطة جولة بتوزّع المسائل على اللي أقوى فيها.')}
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/cf-postmortem" className="btn btn--secondary btn--sm">
            {t('تحليل Codeforces')}
          </Link>
        </div>
      </div>

      <form className="cf-form tt-form" onSubmit={run}>
        <div className="tt-members">
          {rows.map((row, index) => (
            <div className="tt-member" key={'member-' + index}>
              <span className="tt-member__num">{index + 1}</span>
              <input
                aria-label={t('اسم اللاعب {n}', { n: index + 1 })}
                placeholder={t('اسم اللاعب (اختياري)')}
                value={row.name}
                onChange={(event) =>
                  setRows((prev) => prev.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))
                }
              />
              <input
                aria-label={t('handle اللاعب {n}', { n: index + 1 })}
                placeholder="handle"
                dir="ltr"
                value={row.handle}
                onChange={(event) =>
                  setRows((prev) => prev.map((item, i) => (i === index ? { ...item, handle: event.target.value } : item)))
                }
              />
            </div>
          ))}
        </div>
        <label className="cf-field cf-field--sm">
          <span>{t('رقم المسابقة (اختياري)')}</span>
          <input
            value={contestId}
            onChange={(event) => setContestId(event.target.value)}
            placeholder="1900"
            dir="ltr"
            inputMode="numeric"
          />
        </label>
        <button type="submit" className="btn btn--primary btn--sm" disabled={status === 'loading'}>
          <IconUsers width={15} height={15} />
          {status === 'loading' ? t('بنجيب البيانات…') : t('حلّل الفريق')}
        </button>
      </form>

      {formError && (
        <p className="cf-formerror" role="alert">
          {formError}
        </p>
      )}

      {status === 'loading' && (
        <div className="cf-skeleton" role="status">
          <div className="cf-skeleton__bar" />
          <div className="cf-skeleton__cards">
            <span /><span /><span />
          </div>
          <p className="cf-note">
            {progress
              ? t('بنجيب تسليمات @{h} ({i} من {n})…', { h: progress.handle, i: progress.index + 1, n: progress.total })
              : t('بنجيب بيانات الفريق…')}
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

      {result && (
        <>
          {result.contestAnalysis && (
            <section className="cf-card" aria-labelledby="tt-board-title">
              <h3 className="cf-h3" id="tt-board-title">
                <IconBolt width={16} height={16} />
                {t('scoreboard الفريق في «{c}»', { c: result.contest.name })}
              </h3>
              <div className="cf-table tt-table tt-table--board" role="table" aria-label={t('scoreboard الفريق')}>
                <div className="cf-tr cf-tr--head" role="row">
                  <span role="columnheader">{t('العضو')}</span>
                  <span role="columnheader">{t('محلولة')}</span>
                  <span role="columnheader">{t('محاولات')}</span>
                  <span role="columnheader">{t('غلط')}</span>
                  <span role="columnheader">{t('الجزاء')}</span>
                  <span role="columnheader">{t('المسائل')}</span>
                </div>
                {result.contestMembers.map((member) => (
                  <div className="cf-tr" role="row" key={'board-' + member.handle}>
                    <span role="cell" className="cf-td-name">
                      {result.members.find((m) => m.handle === member.handle)?.name || '@' + member.handle}
                    </span>
                    <span role="cell">{member.solved}</span>
                    <span role="cell">{member.attempts}</span>
                    <span role="cell">{member.wrong}</span>
                    <span role="cell">{member.penalty}′</span>
                    <span role="cell" className="cf-td-probs">
                      {member.solvedIndexes.length ? member.solvedIndexes.join(' · ') : t('مفيش')}
                    </span>
                  </div>
                ))}
              </div>
              <p className="cf-note">
                {t('إجمالي الفريق: {s} من {n} مسألة، وجزاء تقديري {p} دقيقة.', {
                  s: result.contestAnalysis.solvedCount,
                  n: result.contestAnalysis.problemsCount,
                  p: result.contestAnalysis.penaltyTotal,
                })}{' '}
                <Link to={`/cf-postmortem?handles=${result.members.map((m) => m.handle).join(',')}&contest=${result.contest.id}`}>
                  {t('افتح تحليل ما بعد الجولة')}
                </Link>
              </p>
            </section>
          )}

          <section className="cf-card" aria-labelledby="tt-matrix-title">
            <h3 className="cf-h3" id="tt-matrix-title">
              <IconTarget width={16} height={16} />
              {t('خريطة نقاط ضعف الفريق')}
            </h3>
            {result.profile.matrix.length === 0 ? (
              <p className="cf-note">{t('مفيش بيانات كفاية لبناء الخريطة — محتاجين تسليمات فيها وسوم معروفة.')}</p>
            ) : (
              <div className="tt-matrix" role="table" aria-label={t('خريطة نقاط ضعف الفريق')}>
                <div className="tt-matrix__row tt-matrix__row--head" role="row">
                  <span role="columnheader">{t('الموضوع')}</span>
                  {result.members.map((member) => (
                    <span role="columnheader" key={'h-' + member.handle}>
                      {member.name || '@' + member.handle}
                    </span>
                  ))}
                  <span role="columnheader">{t('الحالة')}</span>
                </div>
                {result.profile.matrix.map((row) => (
                  <div className="tt-matrix__row" role="row" key={'mx-' + row.topic}>
                    <span role="cell" className="tt-matrix__topic">
                      {row.topic}
                    </span>
                    {row.cells.map((cell) => (
                      <span
                        role="cell"
                        key={'cell-' + row.topic + cell.handle}
                        className={'tt-cell' + (cell.strong ? ' tt-cell--strong' : cell.solved ? ' tt-cell--mid' : ' tt-cell--weak')}
                        title={t('{s} من {a} محاولة', { s: cell.solved, a: cell.attempts })}
                      >
                        {cell.solved}/{cell.attempts}
                      </span>
                    ))}
                    <span role="cell">
                      {row.covered ? (
                        <span className="cf-pill cf-pill--ok">{t('مغطّى')}</span>
                      ) : (
                        <span className="cf-pill cf-pill--bad">{t('مفيش حد قوي')}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {result.profile.gaps.length > 0 && (
              <p className="cf-note">
                {t('مواضيع مفيهاش حد قوي في الفريق: {list}. دي أولوية التدريب الجاي.', {
                  list: result.profile.gaps.slice(0, 5).join('، '),
                })}
              </p>
            )}
          </section>

          {result.strategy && (
            <section className="cf-card" aria-labelledby="tt-strategy-title">
              <h3 className="cf-h3" id="tt-strategy-title">
                <IconBolt width={16} height={16} />
                {t('استراتيجية الجولة')}
              </h3>
              <div className="cf-table tt-table tt-table--plan" role="table" aria-label={t('استراتيجية الجولة')}>
                <div className="cf-tr cf-tr--head" role="row">
                  <span role="columnheader">#</span>
                  <span role="columnheader">{t('المسألة')}</span>
                  <span role="columnheader">{t('المستوى')}</span>
                  <span role="columnheader">{t('الموضوع')}</span>
                  <span role="columnheader">{t('مين يبدأ')}</span>
                  <span role="columnheader">{t('حد الدقايق')}</span>
                </div>
                {result.strategy.plan.map((item) => (
                  <div className="cf-tr" role="row" key={'plan-' + item.index}>
                    <span role="cell" className="cf-td-code">{item.index}</span>
                    <span role="cell" className="cf-td-name">{item.name}</span>
                    <span role="cell">{t(item.level === 'Easy' ? 'سهل' : item.level === 'Medium' ? 'متوسط' : 'صعب')}</span>
                    <span role="cell">{item.topic ?? '—'}</span>
                    <span role="cell" className="cf-td-name">
                      {item.assignee
                        ? result.members.find((m) => m.handle === item.assignee)?.name || '@' + item.assignee
                        : '—'}
                    </span>
                    <span role="cell">{item.minutes}′</span>
                  </div>
                ))}
              </div>
              <p className="cf-note">
                {t('التوزيع مبني على أداء كل عضو في موضوع المسألة، ولو مفيش قوة واضحة بيوزّع بالتساوي. الحد الزمني تقديري.')}
              </p>
            </section>
          )}

          <p className="cf-note cf-note--foot">
            {t('كل الأرقام من تسليمات Codeforces الحقيقية للأعضاء. مفيش بيانات محفوظة على السيرفر — الفريق بيتخزن في المتصفح بس.')}
            {savedTeam ? ' ' + t('الفريق اتحفظ في المتصفح.') : ''}
          </p>
        </>
      )}
    </AppShell>
  );
}
