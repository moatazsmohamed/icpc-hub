import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IconSend, IconCheck, IconLock, IconUsers } from './Icons';
import { problemPosts, createPost, updatePost, deletePost } from '../lib/endpoints.js';
import { canManagePost, timeAgo, roleLabel } from '../lib/community.js';
import { getSession } from '../lib/session.js';
import { useT, useLanguage } from '../i18n/index.js';

/**
 * نقاش المسألة — أسئلة وردود تحت كل مسألة.
 *
 * القفل (مسابقة لسه مابدأتش) بييجي من السيرفر كـ 403 برسالة عربية، فالصفحة
 * بتعرض الرسالة زي ما هي بدل ما تبتكر سبب من عندها.
 */
export default function ProblemDiscussion({ problemId }) {
  const t = useT();
  const lang = useLanguage();
  const user = getSession()?.user ?? null;
  const userId = user?.id ?? null;
  const role = user?.role ?? null;

  const [threads, setThreads] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyBody, setReplyBody] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    if (!problemId) return;
    // من غير تسجيل دخول مفيش طلب خالص: السيرفر بيرجّع 401 والملاحظة تحت كفاية.
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await problemPosts(problemId, { limit: 50 });
      setThreads(data?.items ?? []);
      setTotal(data?.total ?? 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [problemId, userId]);

  useEffect(() => {
    load();
  }, [load]);

  const ask = async (e) => {
    e.preventDefault();
    if (busy || !question.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await createPost({ problemId, body: question.trim() });
      setThreads((prev) => [{ ...created, replies: [] }, ...prev]);
      setTotal((n) => n + 1);
      setQuestion('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const reply = async (parentId) => {
    if (busy || !replyBody.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const created = await createPost({ problemId, parentId, body: replyBody.trim() });
      setThreads((prev) =>
        prev.map((item) => (item.id === parentId ? { ...item, replies: [...item.replies, created] } : item)),
      );
      setReplyTo(null);
      setReplyBody('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async (id) => {
    if (busy || !editing) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await updatePost(id, { body: editing.body.trim() });
      setThreads((prev) =>
        prev.map((item) => {
          if (item.id === id) return { ...item, ...updated };
          return { ...item, replies: item.replies.map((r) => (r.id === id ? { ...r, ...updated } : r)) };
        }),
      );
      setEditing(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deletePost(id);
      setThreads((prev) =>
        prev
          .filter((item) => item.id !== id)
          .map((item) => ({ ...item, replies: item.replies.filter((r) => r.id !== id) })),
      );
      setTotal((n) => Math.max(0, n - 1));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const renderPost = (post, isReply = false) => {
    const mine = canManagePost({ userId: user?.id, role, post });
    const isEditing = editing?.id === post.id;
    return (
      <article className={`cd-post ${isReply ? 'cd-post--reply' : ''}`} key={post.id}>
        <header className="cd-post__head">
          <span className="cd-avatar" aria-hidden="true">
            {(post.author?.name ?? '؟').slice(0, 1)}
          </span>
          <span className="cd-post__who">
            <span className="cd-post__name">{post.author?.name ?? t('مستخدم')}</span>
            <span className="cd-post__role">{t(roleLabel(post.author?.role))}</span>
          </span>
          <time className="cd-post__time" dateTime={post.created_at}>
            {timeAgo(post.created_at, Date.now(), { t, lang })}
          </time>
        </header>

        {isEditing ? (
          <div className="cd-edit">
            <textarea
              className="input cd-textarea"
              rows={3}
              maxLength={4000}
              value={editing.body}
              onChange={(e) => setEditing((v) => ({ ...v, body: e.target.value }))}
            />
            <div className="cd-actions">
              <button className="btn btn--primary btn--sm" type="button" onClick={() => saveEdit(post.id)} disabled={busy}>
                <IconCheck width={14} height={14} />
                {t('حفظ')}
              </button>
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => setEditing(null)}>
                {t('إلغاء')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="cd-post__body">{post.body}</p>
            {post.edited_at && <span className="cd-post__edited">{t('اتعدّل')}</span>}
            <div className="cd-actions">
              {!isReply && (
                <button
                  className="btn btn--ghost btn--sm"
                  type="button"
                  onClick={() => {
                    setReplyTo(replyTo === post.id ? null : post.id);
                    setReplyBody('');
                  }}
                >
                  {t('رد')}
                </button>
              )}
              {mine && (
                <>
                  <button
                    className="btn btn--ghost btn--sm"
                    type="button"
                    onClick={() => setEditing({ id: post.id, body: post.body })}
                  >
                    {t('تعديل')}
                  </button>
                  <button
                    className="btn btn--ghost btn--sm cd-danger"
                    type="button"
                    onClick={() => remove(post.id)}
                    disabled={busy}
                  >
                    {t('حذف')}
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {replyTo === post.id && (
          <form
            className="cd-reply-form"
            onSubmit={(e) => {
              e.preventDefault();
              reply(post.id);
            }}
          >
            <textarea
              className="input cd-textarea"
              rows={2}
              maxLength={4000}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder={t('اكتب ردك')}
              required
            />
            <button className="btn btn--primary btn--sm" type="submit" disabled={busy}>
              <IconSend width={14} height={14} />
              {t('ابعت الرد')}
            </button>
          </form>
        )}
      </article>
    );
  };

  return (
    <section className="cd" aria-label={t('نقاش المسألة')}>
      <header className="cd-head">
        <span className="cd-head__icon">
          <IconUsers width={18} height={18} />
        </span>
        <div>
          <h2 className="cd-head__title">{t('النقاش')}</h2>
          <p className="cd-head__line">
            {total > 0 ? t('{n} سؤال على المسألة', { n: total }) : t('أول سؤال على المسألة دي')}
          </p>
        </div>
      </header>

      {user ? (
        <form className="cd-ask" onSubmit={ask}>
          <textarea
            className="input cd-textarea"
            rows={3}
            maxLength={4000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('اسأل عن المسألة — من غير ما تحط الحل كامل')}
            required
          />
          <div className="cd-ask__foot">
            <span className="cd-hint">{t('السؤال بيظهر لكل المستخدمين المسجّلين.')}</span>
            <button className="btn btn--primary btn--sm" type="submit" disabled={busy}>
              <IconSend width={14} height={14} />
              {busy ? t('بيبعت…') : t('اسأل')}
            </button>
          </div>
        </form>
      ) : (
        <div className="cd-note">
          <IconLock width={15} height={15} />
          <span>
            {t('النقاش للمسجّلين.')} <Link to="/login">{t('سجّل الدخول')}</Link>
          </span>
        </div>
      )}

      {error && (
        <div className="cd-note cd-note--error" role="alert">
          {error.status === 403
            ? error.message
            : error.status === 429
              ? t('عدد المحاولات كتير، استنى شوية وجرّب تاني.')
              : error.status === 401
                ? t('محتاج تسجيل دخول عشان تشارك في النقاش.')
                : t('مش قادر أجيب النقاش دلوقتي. جرّب تاني بعد شوية.')}
        </div>
      )}

      {loading && user && <p className="cd-empty">{t('بيحمّل…')}</p>}
      {user && !loading && !threads.length && !error && <p className="cd-empty">{t('مفيش أسئلة لسه.')}</p>}

      <div className="cd-threads">
        {threads.map((thread) => (
          <div className="cd-thread" key={thread.id}>
            {renderPost(thread)}
            {thread.replies?.length > 0 && (
              <div className="cd-replies">{thread.replies.map((r) => renderPost(r, true))}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
