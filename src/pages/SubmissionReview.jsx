import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconStar, IconCheck, IconCode, IconSend, IconUsers } from '../components/Icons';
import { api, ApiUnavailable } from '../lib/api.js';
import { getSubmission, listAllProblems } from '../lib/endpoints.js';
import { timeAgo } from '../lib/community.js';
import { whenLabel } from '../lib/adapters.js';
import { getSession } from '../lib/session.js';
import '../styles/submissions.css';
import '../styles/community.css';
import './SubmissionReview.css';

/**
 * صفحة التسليم — تفاصيل الحل، حالة المراجعة، وفيد المراجعات من الزملاء.
 *
 * البيانات من /api/submissions/:id، والمراجعات من /api/reviews. السيرفر هو
 * اللي بيحكم مين يشوف ومين يراجع (زميل في الفريق بس، ومينفعش تراجع حلك).
 * الواجهة بتخفي الفورم في الحالات دي عشان الرسالة تكون واضحة من الأول.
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

function loadErrorText(err, what) {
  if (err instanceof ApiUnavailable) return 'السيرفر مش متاح دلوقتي. جرّب تاني بعد شوية.';
  if (err?.status === 401) return 'محتاج تسجيل دخول عشان تشوف التسليم ده.';
  if (err?.status === 403) return 'مش مسموحلك تشوف مراجعات التسليم ده.';
  if (err?.status === 404) return 'التسليم ده مش موجود.';
  if (err?.status === 429) return 'عدد المحاولات كتير، استنى شوية وجرّب تاني.';
  return what === 'reviews'
    ? 'مش قادر أجيب المراجعات دلوقتي. جرّب تاني.'
    : 'مش قادر أجيب التسليم دلوقتي. جرّب تاني بعد شوية.';
}

function submitErrorText(err) {
  if (err instanceof ApiUnavailable) return 'السيرفر مش متاح دلوقتي. جرّب تاني بعد شوية.';
  if (err?.status === 401) return 'محتاج تسجيل دخول عشان تراجع.';
  if (err?.status === 403) return 'المراجعة لزمايلك في الفريق بس.';
  if (err?.status === 429) return 'عدد المحاولات كتير، استنى شوية وجرّب تاني.';
  if (err?.status === 400) return 'اختار تقييم واكتب ملاحظتك الأول.';
  return 'مش قادر أسجّل المراجعة دلوقتي. جرّب تاني.';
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

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  // بعد ما تراجع من الصفحة دي: { rating } ، أو { rating: null } لو السيرفر قال إنك راجعت قبل كده.
  const [submitted, setSubmitted] = useState(null);

  const loadSubmission = useCallback(async () => {
    setSubLoading(true);
    setSubError(null);
    try {
      setSub(await getSubmission(id));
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
        const qs = new URLSearchParams({
          submission_id: id,
          limit: String(PAGE),
          offset: String(offset),
        }).toString();
        const data = await api.get(`/api/reviews?${qs}`);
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

  // المراجعات بتتحمّل بعد ما التسليم يتأكد إنه متاح لك.
  useEffect(() => {
    if (sub) loadReviews(0);
  }, [sub, loadReviews]);

  const isOwner = Boolean(sub && userId && sub.user_id === userId);
  const myReview = userId ? reviews.find((r) => r.reviewer_id === userId) ?? null : null;
  const reviewed = Boolean(myReview) || submitted !== null;
  const shownRating = myReview ? Number(myReview.rating) : (submitted?.rating ?? null);
  const fullyLoaded = reviews.length >= total;
  const average =
    fullyLoaded && reviews.length
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
      : null;

  const submit = async (e) => {
    e.preventDefault();
    const text = comment.trim();
    if (busy || isOwner || !rating || !text) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await api.post('/api/reviews', { submission_id: id, rating, comment: text });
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

  const problem = sub ? problems.get(sub.problem_id) ?? null : null;
  const accepted = sub?.verdict === 'accepted';

  return (
    <AppShell title="سجل التسليمات" crumb="ملفي الشخصي">
      <div className="sr">
        <Link to="/submissions" className="sr-back">
          رجوع لسجل التسليمات
        </Link>

        {!user && (
          <div className="sb-note">
            <Link to="/login">سجّل الدخول</Link> عشان تشوف التسليم والمراجعات.
          </div>
        )}

        {user && subLoading && <p className="sb-empty">بيحمّل التسليم…</p>}

        {user && subError && (
          <div className="cm-note cm-note--error" role="alert">
            <span>{loadErrorText(subError, 'submission')}</span>
            <button className="btn btn--secondary btn--sm" type="button" onClick={loadSubmission}>
              جرّب تاني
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
                    problem?.title ?? 'مسألة'
                  )}
                </h1>
                <span className={`sb-verdict ${accepted ? 'sb-verdict--ok' : 'sb-verdict--bad'}`}>
                  {accepted && <IconCheck width={13} height={13} />}
                  {VERDICT_AR[sub.verdict] ?? 'التصحيح مش متاح'}
                </span>
              </div>
              <p className="sr-meta">
                {LANGUAGE_LABELS[sub.language] ?? sub.language ?? '—'}
                {Number.isFinite(sub.runtime_ms) ? ` · ${(sub.runtime_ms / 1000).toFixed(2)}s` : ''}
                {sub.tests_total ? ` · ${sub.tests_passed ?? 0} من ${sub.tests_total} اختبار` : ''}
                {sub.created_at ? ` · ${whenLabel(sub.created_at)}` : ''}
              </p>
            </section>

            <section className="sr-card" aria-labelledby="sr-status">
              <h2 id="sr-status" className="sr-h2">
                <IconUsers width={16} height={16} />
                حالة المراجعة
              </h2>

              {isOwner && (
                <p className="sr-status">
                  ده تسليمك. زمايلك في الفريق بيراجعوه، والمراجعات بتظهر تحت.
                </p>
              )}

              {!isOwner && reviewed && (
                <div className="sr-status sr-status--done">
                  <span className="sr-status__line">
                    <IconCheck width={15} height={15} />
                    راجعت التسليم ده. شكرًا لمساهمتك.
                  </span>
                  {shownRating ? (
                    <span className="sr-status__rating">
                      <Stars value={shownRating} label={`تقييمك ${shownRating} من 5`} />
                      <span>{RATING_LABELS[shownRating]}</span>
                    </span>
                  ) : null}
                </div>
              )}

              {!isOwner && !reviewed && (
                <p className="sr-status">
                  لسه ماراجعتش التسليم ده. اختار تقييم واكتب ملاحظتك عشان تفيد زميلك.
                </p>
              )}

              {!revLoading && !revError && (
                <p className="sr-summary">
                  {total ? `عدد المراجعات: ${total}` : 'لسه مفيش مراجعات.'}
                  {average ? ` · متوسط التقييم: ${average} من 5` : ''}
                </p>
              )}

              {!isOwner && !reviewed && (
                <form className="sr-form" onSubmit={submit}>
                  <div className="sr-field">
                    <span className="cm-field__label" id="sr-rating-label">
                      التقييم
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
                          <span className="sr-rate__text">{RATING_LABELS[n]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="cm-field">
                    <span className="cm-field__label">الملاحظة</span>
                    <textarea
                      className="input cm-textarea"
                      value={comment}
                      maxLength={2000}
                      rows={4}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="مثال: الحل صح، بس ممكن تقلل الحلقات في الآخر"
                      disabled={busy}
                      required
                    />
                  </label>

                  {submitError && (
                    <div className="cm-note cm-note--error" role="alert">
                      {submitErrorText(submitError)}
                    </div>
                  )}

                  <div className="cm-composer__foot">
                    <span className="cm-hint">الملاحظة بتظهر لكل زملاء الفريق.</span>
                    <button
                      className="btn btn--primary btn--sm"
                      type="submit"
                      disabled={busy || !rating || !comment.trim()}
                    >
                      <IconSend width={15} height={15} />
                      {busy ? 'بيتسجّل…' : 'سجّل المراجعة'}
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section className="sr-card" aria-labelledby="sr-feed">
              <h2 id="sr-feed" className="sr-h2">
                المراجعات
              </h2>

              {revLoading && reviews.length === 0 && <p className="sb-empty">بيحمّل المراجعات…</p>}

              {revError && (
                <div className="cm-note cm-note--error" role="alert">
                  <span>{loadErrorText(revError, 'reviews')}</span>
                  <button className="btn btn--secondary btn--sm" type="button" onClick={() => loadReviews(0)}>
                    جرّب تاني
                  </button>
                </div>
              )}

              {!revLoading && !revError && reviews.length === 0 && (
                <p className="sb-empty">
                  {isOwner
                    ? 'لسه مفيش مراجعات على حلك. لما زميلك يراجعه هيظهر هنا.'
                    : 'لسه مفيش مراجعات على التسليم ده. أول مراجعة تفيد زميلك.'}
                </p>
              )}

              {reviews.length > 0 && (
                <ul className="cm-list sr-feed">
                  {reviews.map((r) => {
                    const name = r.reviewer?.name ?? r.reviewer?.handle ?? 'زميل';
                    const mine = r.reviewer_id === userId;
                    return (
                      <li className="cm-item" key={r.id}>
                        <div className="cm-item__head">
                          <span className="cm-avatar" aria-hidden="true">
                            {name.slice(0, 1)}
                          </span>
                          <span className="cm-item__who">
                            <span className="cm-item__name">{mine ? 'إنت' : name}</span>
                            {r.reviewer?.handle && <span className="cm-item__role">@{r.reviewer.handle}</span>}
                          </span>
                          <time className="cm-item__time" dateTime={r.created_at}>
                            {timeAgo(r.created_at)}
                          </time>
                        </div>
                        <Stars value={Number(r.rating)} label={`التقييم ${r.rating} من 5`} />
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
                  هات المزيد
                </button>
              )}
            </section>

            <section className="sr-card" aria-labelledby="sr-code">
              <h2 id="sr-code" className="sr-h2">
                <IconCode width={16} height={16} />
                الكود
              </h2>
              {sub.code ? (
                <pre className="sr-code" dir="ltr">
                  {sub.code}
                </pre>
              ) : (
                <p className="sb-empty">الكود مش متاح للتسليم ده.</p>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
