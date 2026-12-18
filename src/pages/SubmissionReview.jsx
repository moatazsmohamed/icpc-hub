import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconStar, IconCheck, IconCode, IconSend, IconUsers } from '../components/Icons';
import { ApiUnavailable } from '../lib/api.js';
import { createReview, getSubmission, listAllProblems, listReviews, myTeam, setSubmissionSharing } from '../lib/endpoints.js';
import { timeAgo } from '../lib/community.js';
import { whenLabel } from '../lib/adapters.js';
import { getSession } from '../lib/session.js';
import {
  averageRating,
  canReviewSubmission,
  findMyReview,
  isSubmissionOwner,
  isTeammateOfSubmission,
  memberIdsFromTeam,
  shownRating,
} from '../lib/reviews.js';
import { useT, useLanguage } from '../i18n/index.js';
import '../styles/submissions.css';
import '../styles/community.css';
import './SubmissionReview.css';

/**
 * صفحة التسليم — تفاصيل الحل، حالة المراجعة، وفيد المراجعات من الزملاء.
 *
 * البيانات من /api/submissions/:id، والمراجعات من /api/reviews. السيرفر هو
 * اللي بيحكم مين يشوف ومين يراجع (زميل في الفريق بس، ومينفعش تراجع حلك).
 * الواجهة بتستخدم نفس القواعد من lib/reviews.js عشان تخفي الفورم قبل ما
 * المستخدم يحاول ويرجع له 403.
 */

const PAGE = 20;
const RATING_LABELS = {
  1: 'محتاج شغل كتير',
  2: 'محتاج شغل',
  3: 'مقبول',
  4: 'كويس',
  5: 'ممتاز',
};
const VERDICT_AR = {
  accepted: 'مقبول',
  wrong_answer: 'جواب غلط',
  time_limit: 'تجاوز الوقت',
  memory_limit: 'تجاوز الذاكرة',
  runtime_error: 'خطأ وقت التشغيل',
  compilation_error: 'خطأ ترجمة',
  pending: 'بيتصحح',
  internal_error: 'التصحيح مش متاح',
};
const LANGUAGE_LABELS = { cpp: 'C++17', python: 'Python 3', java: 'Java 17' };

function loadErrorText(err, what, t) {
  if (err instanceof ApiUnavailable) return t('السيرفر مش متاح دلوقتي. جرّب تاني بعد شوية.');
  if (err?.status === 401) return t('محتاج تسجيل دخول عشان تشوف التسليم ده.');
  if (err?.status === 403) return t('صاحب التسليم لسه ماسمحش لزمايله في الفريق يشوفوا التسليم ده.');
  if (err?.status === 404) return t('التسليم ده مش موجود.');
  if (err?.status === 429) return t('عدد المحاولات كتير، استنى شوية وجرّب تاني.');
  return what === 'reviews'
    ? t('مش قادر أجيب المراجعات دلوقتي. جرّب تاني.')
    : t('مش قادر أجيب التسليم دلوقتي. جرّب تاني بعد شوية.');
}

function submitErrorText(err, t) {
  if (err instanceof ApiUnavailable) return t('السيرفر مش متاح دلوقتي. جرّب تاني بعد شوية.');
  if (err?.status === 401) return t('محتاج تسجيل دخول عشان تراجع.');
  if (err?.status === 403) return t('المراجعة لزمايلك في الفريق بس.');
  if (err?.status === 429) return t('عدد المحاولات كتير، استنى شوية وجرّب تاني.');
  if (err?.status === 400) return t('اختار تقييم واكتب ملاحظتك الأول.');
  return t('مش قادر أسجّل المراجعة دلوقتي. جرّب تاني.');
}

function Stars({ value, label }) {
  return (
    <span className="sr-stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <IconStar
          key={n}
          width={14}
          height={14}
          className={n <= value ? 'sr-star sr-star--on' : 'sr-star'}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export default function SubmissionReview() {
  const { id } = useParams();
  const t = useT();
  const lang = useLanguage();
  const user = getSession()?.user ?? null;
  const userId = user?.id ?? null;

  const [sub, setSub] = useState(null);
  const [subLoading, setSubLoading] = useState(true);
  const [subError, setSubError] = useState(null);
  const [problems, setProblems] = useState(() => new Map());

  const [reviews, setReviews] = useState([]);
  const [total, setTotal] = useState(0);
  const [revLoading, setRevLoading] = useState(true);
  const [revError, setRevError] = useState(null);

  // أعضاء فريقي — بيحددوا مين يقدر يراجع، بنفس قاعدة السيرفر.
  const [memberIds, setMemberIds] = useState([]);
  const [teamLoaded, setTeamLoaded] = useState(false);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  // بعد ما تراجع من الصفحة دي: { rating } ، أو { rating: null } لو السيرفر قال إنك راجعت قبل كده.
  const [submitted, setSubmitted] = useState(null);

  // السماح للزمايل: بيتقرأ من التسليم نفسه، وصاحبه بس هو اللي يغيّره.
  const [shared, setShared] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState(false);

  const loadSubmission = useCallback(async () => {
    setSubLoading(true);
    setSubError(null);
    try {
      const data = await getSubmission(id);
      setSub(data);
      setShared(Boolean(data?.shared_with_team));
    } catch (err) {
      setSub(null);
      setSubError(err);
    } finally {
      setSubLoading(false);
    }
  }, [id]);

  const loadReviews = useCallback(
    async (offset = 0) => {
      setRevLoading(true);
      setRevError(null);
      try {
        const data = await listReviews(id, { limit: PAGE, offset });
        const next = data?.items ?? [];
        setReviews((prev) => (offset === 0 ? next : [...prev, ...next]));
        setTotal(data?.total ?? next.length);
      } catch (err) {
        setRevError(err);
      } finally {
        setRevLoading(false);
      }
    },
    [id],
  );

  // تبدأ من أول التسليم: لو مفيش جلسة مفيش طلبات خالص.
  useEffect(() => {
    setSub(null);
    setReviews([]);
    setTotal(0);
    setRevLoading(true);
    setRating(0);
    setComment('');
    setSubmitted(null);
    setSubmitError(null);
    setShared(false);
    setShareError(false);
    if (!userId) return;
    loadSubmission();
  }, [id, userId, loadSubmission]);

  // أسماء المسائل عشان السطر يقول اسم المسألة، زي صفحة سجل التسليمات.
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    listAllProblems()
      .then((d) => {
        if (!cancelled) setProblems(new Map((d?.items ?? []).map((p) => [p.id, p])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // فريقي: مينفعش تراجع غير زميل في نفس الفريق، فبنجيب الأعضاء قبل ما نعرض الفورم.
  // مفيش فريق (404) = مفيش مراجعة، ومش خطأ نعرضه للمستخدم.
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    setTeamLoaded(false);
    myTeam()
      .then((d) => {
        if (!cancelled) setMemberIds(memberIdsFromTeam(d));
      })
      .catch(() => {
        if (!cancelled) setMemberIds([]);
      })
      .finally(() => {
        if (!cancelled) setTeamLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // المراجعات بتتحمّل بعد ما التسليم يتأكد إنه متاح لك.
  useEffect(() => {
    if (sub) loadReviews(0);
  }, [sub, loadReviews]);

  const isOwner = isSubmissionOwner(sub, userId);
  const isTeammate = isTeammateOfSubmission({ sub, userId, memberIds });
  const myReview = findMyReview(reviews, userId);
  const reviewed = Boolean(myReview) || submitted !== null;
  const shown = shownRating(myReview, submitted);
  const fullyLoaded = reviews.length >= total;
  const average = fullyLoaded ? averageRating(reviews) : null;
  const mayReview = canReviewSubmission({ sub, userId, memberIds });

  const submit = async (e) => {
    e.preventDefault();
    const text = comment.trim();
    if (busy || isOwner || !mayReview || !rating || !text) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await createReview({ submissionId: id, rating, comment: text });
      setSubmitted({ rating });
      setComment('');
      setRating(0);
      loadReviews(0);
    } catch (err) {
      if (err?.status === 409) {
        // السيرفر بيقول إنك راجعت قبل كده: نعرض ده ونحدّث القايمة بدل ما نعرض خطأ.
        setSubmitted({ rating: null });
        loadReviews(0);
      } else {
        setSubmitError(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleShare = async (e) => {
    const next = e.target.checked;
    if (shareBusy) return;
    setShareBusy(true);
    setShareError(false);
    try {
      const data = await setSubmissionSharing(id, next);
      setShared(Boolean(data?.shared_with_team));
    } catch {
      setShareError(true);
    } finally {
      setShareBusy(false);
    }
  };

  const problem = sub ? problems.get(sub.problem_id) ?? null : null;
  const accepted = sub?.verdict === 'accepted';

  return (
    <AppShell title={t('سجل التسليمات')} crumb={t('ملفي الشخصي')}>
      <div className="sr">
        <Link to="/submissions" className="sr-back">
          {t('رجوع لسجل التسليمات')}
        </Link>

        {!user && (
          <div className="sb-note">
            <Link to="/login">{t('سجّل الدخول')}</Link> {t('عشان تشوف التسليم والمراجعات.')}
          </div>
        )}

        {user && subLoading && <p className="sb-empty">{t('بيحمّل التسليم…')}</p>}

        {user && subError && (
          <div className="cm-note cm-note--error" role="alert">
            <span>{loadErrorText(subError, 'submission', t)}</span>
            <button className="btn btn--secondary btn--sm" type="button" onClick={loadSubmission}>
              {t('جرّب تاني')}
            </button>
          </div>
        )}

        {user && sub && (
          <>
            <section className="sr-card" aria-labelledby="sr-title">
              <div className="sr-card__top">
                <h1 id="sr-title" className="sr-title">
                  {problem?.slug ? (
                    <Link to={`/problem/${problem.slug}`}>{problem.title}</Link>
                  ) : (
                    problem?.title ?? t('مسألة')
                  )}
                </h1>
                <span className={`sb-verdict ${accepted ? 'sb-verdict--ok' : 'sb-verdict--bad'}`}>
                  {accepted && <IconCheck width={13} height={13} />}
                  {t(VERDICT_AR[sub.verdict] ?? 'التصحيح مش متاح')}
                </span>
              </div>
              <p className="sr-meta">
                {LANGUAGE_LABELS[sub.language] ?? sub.language ?? '—'}
                {Number.isFinite(sub.runtime_ms) ? ` · ${(sub.runtime_ms / 1000).toFixed(2)}s` : ''}
                {sub.tests_total ? ` · ${sub.tests_passed ?? 0} / ${sub.tests_total}` : ''}
                {sub.created_at ? ` · ${whenLabel(sub.created_at)}` : ''}
              </p>
            </section>

            <section className="sr-card" aria-labelledby="sr-status">
              <h2 id="sr-status" className="sr-h2">
                <IconUsers width={16} height={16} />
                {t('حالة المراجعة')}
              </h2>

              {isOwner && (
                <div className="sr-share">
                  <label className="sr-share__row">
                    <input
                      type="checkbox"
                      className="sr-share__box"
                      checked={shared}
                      onChange={toggleShare}
                      disabled={shareBusy}
                    />
                    <span className="sr-share__text">
                      <span className="sr-share__title">
                        {t('اسمح لزمايلي في الفريق يشوفوا التسليم ده ويراجعوه')}
                      </span>
                      <span className="sr-share__hint">
                        {t('من غير ما تسمح، مفيش زميل يقدر يفتح الكود أو يبعت مراجعة. تقدر تقفلها في أي وقت.')}
                      </span>
                    </span>
                  </label>
                  <span className={`sr-share__state ${shared ? 'sr-share__state--on' : ''}`}>
                    {shareBusy
                      ? t('بيتحدّث…')
                      : shared
                        ? t('مفتوح لزمايلك في الفريق')
                        : t('مقفول على نفسك')}
                  </span>
                  {shareError && (
                    <div className="cm-note cm-note--error" role="alert">
                      {t('مش قادر أغيّر الإعداد دلوقتي. جرّب تاني.')}
                    </div>
                  )}
                </div>
              )}

              {isOwner && (
                <p className="sr-status">
                  {t('ده تسليمك. أي مراجعة من زمايلك بتظهر تحت.')}
                </p>
              )}

              {!isOwner && reviewed && (
                <div className="sr-status sr-status--done">
                  <span className="sr-status__line">
                    <IconCheck width={15} height={15} />
                    {t('راجعت التسليم ده. شكرًا لمساهمتك.')}
                  </span>
                  {shown ? (
                    <span className="sr-status__rating">
                      <Stars value={shown} label={t('تقييمك {n} من 5', { n: shown })} />
                      <span>{t(RATING_LABELS[shown])}</span>
                    </span>
                  ) : null}
                </div>
              )}

              {!isOwner && !reviewed && mayReview && (
                <p className="sr-status">
                  {t('لسه ماراجعتش التسليم ده. اختار تقييم واكتب ملاحظتك عشان تفيد زميلك.')}
                </p>
              )}

              {!isOwner && !reviewed && teamLoaded && !mayReview && (
                <p className="sr-status">
                  {isTeammate && !sub.shared_with_team
                    ? t('صاحب التسليم لسه ماسمحش لزمايله في الفريق يراجعوا التسليم ده.')
                    : t('مش من زمايلك في الفريق، فمش تقدر تراجعه.')}
                </p>
              )}

              {!revLoading && !revError && (
                <p className="sr-summary">
                  {total ? t('عدد المراجعات: {n}', { n: total }) : t('لسه مفيش مراجعات.')}
                  {average ? ` · ${t('متوسط التقييم: {avg} من 5', { avg: average })}` : ''}
                </p>
              )}

              {!isOwner && !reviewed && mayReview && (
                <form className="sr-form" onSubmit={submit}>
                  <div className="sr-field">
                    <span className="cm-field__label" id="sr-rating-label">
                      {t('التقييم')}
                    </span>
                    <div className="sr-rates" role="radiogroup" aria-labelledby="sr-rating-label">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          role="radio"
                          aria-checked={rating === n}
                          className={`sr-rate ${rating === n ? 'sr-rate--on' : ''}`}
                          onClick={() => setRating(n)}
                          disabled={busy}
                        >
                          <span className="sr-rate__num">{n}</span>
                          <span className="sr-rate__text">{t(RATING_LABELS[n])}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="cm-field">
                    <span className="cm-field__label">{t('الملاحظة')}</span>
                    <textarea
                      className="input cm-textarea"
                      value={comment}
                      maxLength={2000}
                      rows={4}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={t('مثال: الحل صح، بس ممكن تقلل الحلقات في الآخر')}
                      disabled={busy}
                      required
                    />
                  </label>

                  {submitError && (
                    <div className="cm-note cm-note--error" role="alert">
                      {submitErrorText(submitError, t)}
                    </div>
                  )}

                  <div className="cm-composer__foot">
                    <span className="cm-hint">{t('الملاحظة بتظهر لكل زملاء الفريق.')}</span>
                    <button
                      className="btn btn--primary btn--sm"
                      type="submit"
                      disabled={busy || !rating || !comment.trim()}
                    >
                      <IconSend width={15} height={15} />
                      {busy ? t('بيتسجّل…') : t('سجّل المراجعة')}
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section className="sr-card" aria-labelledby="sr-feed">
              <h2 id="sr-feed" className="sr-h2">
                {t('المراجعات')}
              </h2>

              {revLoading && reviews.length === 0 && <p className="sb-empty">{t('بيحمّل المراجعات…')}</p>}

              {revError && (
                <div className="cm-note cm-note--error" role="alert">
                  <span>{loadErrorText(revError, 'reviews', t)}</span>
                  <button className="btn btn--secondary btn--sm" type="button" onClick={() => loadReviews(0)}>
                    {t('جرّب تاني')}
                  </button>
                </div>
              )}

              {!revLoading && !revError && reviews.length === 0 && (
                <p className="sb-empty">
                  {isOwner
                    ? t('لسه مفيش مراجعات على حلك. لما زميلك يراجعه هيظهر هنا.')
                    : t('لسه مفيش مراجعات على التسليم ده. أول مراجعة تفيد زميلك.')}
                </p>
              )}

              {reviews.length > 0 && (
                <ul className="cm-list sr-feed">
                  {reviews.map((r) => {
                    const name = r.reviewer?.name ?? r.reviewer?.handle ?? t('زميل');
                    const mine = r.reviewer_id === userId;
                    return (
                      <li className="cm-item" key={r.id}>
                        <div className="cm-item__head">
                          <span className="cm-avatar" aria-hidden="true">
                            {name.slice(0, 1)}
                          </span>
                          <span className="cm-item__who">
                            <span className="cm-item__name">{mine ? t('إنت') : name}</span>
                            {r.reviewer?.handle && <span className="cm-item__role">@{r.reviewer.handle}</span>}
                          </span>
                          <time className="cm-item__time" dateTime={r.created_at}>
                            {timeAgo(r.created_at, Date.now(), { t, lang })}
                          </time>
                        </div>
                        <Stars value={Number(r.rating)} label={t('التقييم {n} من 5', { n: r.rating })} />
                        <p className="sr-comment">{r.comment}</p>
                      </li>
                    );
                  })}
                </ul>
              )}

              {reviews.length < total && !revLoading && (
                <button
                  className="btn btn--secondary btn--sm"
                  type="button"
                  onClick={() => loadReviews(reviews.length)}
                >
                  {t('هات المزيد')}
                </button>
              )}
            </section>

            <section className="sr-card" aria-labelledby="sr-code">
              <h2 id="sr-code" className="sr-h2">
                <IconCode width={16} height={16} />
                {t('الكود')}
              </h2>
              {sub.code ? (
                <pre className="sr-code" dir="ltr">
                  {sub.code}
                </pre>
              ) : (
                <p className="sb-empty">{t('الكود مش متاح للتسليم ده.')}</p>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
