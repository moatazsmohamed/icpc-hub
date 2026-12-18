import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/AppShell';
import { IconSend, IconUsers, IconCheck, IconLock } from '../components/Icons';
import {
  communityAnnouncements,
  communityRecentPosts,
  postAnnouncement,
  updatePost,
  deletePost,
} from '../lib/endpoints.js';
import { canAnnounce, canManagePost, sortNewest, timeAgo, roleLabel } from '../lib/community.js';
import { getSession } from '../lib/session.js';
import { useT, useLanguage } from '../i18n/index.js';
import { useResource } from '../lib/hooks.js';
import '../styles/community.css';

/**
 * المجتمع — لوحة الإعلانات العامة.
 *
 * القراءة لأي مستخدم مسجّل. الكتابة للمدرب والأدمن بس (نفس قاعدة السيرفر)،
 * والتعديل والحذف لصاحب الإعلان أو الأدمن. الأزرار هنا بتظهر لصاحبها بس،
 * والسيرفر بيفرض القاعدة في الآخر.
 */

const PAGE = 20;
const EXCERPT = 220;

/** مقتطف قصير من نص السؤال — الفيد ملخص، مش نسخة من الصفحة. */
function excerpt(text) {
  const value = String(text ?? '');
  return value.length > EXCERPT ? `${value.slice(0, EXCERPT).trimEnd()}…` : value;
}

export default function Community() {
  const t = useT();
  const lang = useLanguage();
  const user = getSession()?.user ?? null;
  const role = user?.role ?? null;
  const canPost = canAnnounce(role);

  // فيد أحدث النقاشات: بيتقرا من الـAPI اللي بيحترم نفس قواعد القراءة (مفيش
  // محذوف ولا مسألة مقفولة)، والفشل هنا مابيوقفش الإعلانات.
  // الفشل هنا مابيوقفش الإعلانات، بس برضه مايتقالش «مفيش نقاشات» لو النداء وقع.
  const { data: recent, loading: recentLoading, error: recentError } = useResource(
    () => (user ? communityRecentPosts({ limit: 6 }) : Promise.resolve({ items: [] })),
    { deps: [user?.id] },
  );

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', body: '' });
  const [editing, setEditing] = useState(null);

  const load = useCallback(async (offset = 0) => {
    // الزائر مش هيعمل نداء للمجتمع: الإعلانات والمناقشات للمسجلين، والنداء
    // من غير جلسة بيرجع 401 وبيطلع رسالة خطأ حمرا على صفحة عامة.
    if (!user) {
      setItems([]);
      setTotal(0);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await communityAnnouncements({ limit: PAGE, offset });
      const next = data?.items ?? [];
      setItems((prev) => sortNewest(offset === 0 ? next : [...prev, ...next]));
      setTotal(data?.total ?? next.length);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    load(0);
  }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await postAnnouncement({ title: form.title.trim(), body: form.body.trim() });
      setItems((prev) => sortNewest([created, ...prev]));
      setTotal((n) => n + 1);
      setForm({ title: '', body: '' });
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
      const updated = await updatePost(id, {
        body: editing.body.trim(),
        ...(editing.title !== undefined ? { title: editing.title.trim() } : {}),
      });
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updated } : item)));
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
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((n) => Math.max(0, n - 1));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title={t('المجتمع')} crumb={t('إعلانات ونقاش')}>
      <div className="cm">
        <header className="cm-head">
          <span className="cm-head__icon">
            <IconUsers width={20} height={20} />
          </span>
          <div>
            <h1 className="cm-head__title">{t('مجتمع ICPC Hub')}</h1>
            <p className="cm-head__line">
              {t('إعلانات المدربين والأدمن عن المسابقات والمواعيد، والنقاش على المسائل جوه صفحة كل مسألة.')}
            </p>
          </div>
        </header>

        {!user && (
          <div className="cm-note">
            <IconLock width={16} height={16} />
            <span>
              {t('المجتمع للمسجّلين.')} <Link to="/login">{t('سجّل الدخول')}</Link>
            </span>
          </div>
        )}

        {user && !canPost && (
          <div className="cm-note">
            <IconLock width={16} height={16} />
            <span>{t('الإعلانات بينشرها المدرب أو الأدمن. تقدر تسأل وتناقش في صفحة أي مسألة.')}</span>
          </div>
        )}

        {canPost && (
          <form className="cm-composer" onSubmit={submit}>
            <label className="cm-field">
              <span className="cm-field__label">{t('عنوان الإعلان')}</span>
              <input
                className="input"
                value={form.title}
                maxLength={140}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={t('مثال: موعد المحاكاة القادمة')}
                required
              />
            </label>
            <label className="cm-field">
              <span className="cm-field__label">{t('النص')}</span>
              <textarea
                className="input cm-textarea"
                value={form.body}
                maxLength={4000}
                rows={4}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                placeholder={t('اكتب التفاصيل هنا')}
                required
              />
            </label>
            <div className="cm-composer__foot">
              <span className="cm-hint">{t('بيظهر لكل المستخدمين المسجّلين.')}</span>
              <button className="btn btn--primary btn--sm" type="submit" disabled={busy}>
                <IconSend width={15} height={15} />
                {busy ? t('بيتنشر…') : t('انشر الإعلان')}
              </button>
            </div>
          </form>
        )}

        {error && (
          <div className="cm-note cm-note--error" role="alert">
            {error.status === 401
              ? t('محتاج تسجيل دخول عشان تشوف المجتمع.')
              : error.status === 429
                ? t('عدد المحاولات كتير، استنى شوية وجرّب تاني.')
                : t('مش قادر أوصل للمجتمع دلوقتي. جرّب تاني بعد شوية.')}
          </div>
        )}

        <ul className="cm-list">
          {items.map((item) => {
            const mine = canManagePost({ userId: user?.id, role, post: item });
            const isEditing = editing?.id === item.id;
            return (
              <li className="cm-item" key={item.id}>
                <div className="cm-item__head">
                  <span className="cm-avatar" aria-hidden="true">
                    {(item.author?.name ?? '؟').slice(0, 1)}
                  </span>
                  <span className="cm-item__who">
                    <span className="cm-item__name">{item.author?.name ?? t('مستخدم')}</span>
                    <span className="cm-item__role">{t(roleLabel(item.author?.role))}</span>
                  </span>
                  <time className="cm-item__time" dateTime={item.created_at}>
                    {timeAgo(item.created_at, Date.now(), { t, lang })}
                  </time>
                </div>

                {isEditing ? (
                  <div className="cm-edit">
                    {editing.title !== undefined && (
                      <input
                        className="input"
                        value={editing.title}
                        maxLength={140}
                        onChange={(e) => setEditing((v) => ({ ...v, title: e.target.value }))}
                      />
                    )}
                    <textarea
                      className="input cm-textarea"
                      value={editing.body}
                      maxLength={4000}
                      rows={4}
                      onChange={(e) => setEditing((v) => ({ ...v, body: e.target.value }))}
                    />
                    <div className="cm-item__actions">
                      <button className="btn btn--primary btn--sm" type="button" onClick={() => saveEdit(item.id)} disabled={busy}>
                        <IconCheck width={15} height={15} />
                        {t('حفظ')}
                      </button>
                      <button className="btn btn--ghost btn--sm" type="button" onClick={() => setEditing(null)}>
                        {t('إلغاء')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {item.title && <h2 className="cm-item__title">{item.title}</h2>}
                    <p className="cm-item__body">{item.body}</p>
                    {item.edited_at && <span className="cm-item__edited">{t('اتعدّل')}</span>}
                    {mine && (
                      <div className="cm-item__actions">
                        <button
                          className="btn btn--ghost btn--sm"
                          type="button"
                          onClick={() =>
                            setEditing({
                              id: item.id,
                              body: item.body,
                              ...(item.title ? { title: item.title } : {}),
                            })
                          }
                        >
                          {t('تعديل')}
                        </button>
                        <button className="btn btn--ghost btn--sm cm-danger" type="button" onClick={() => remove(item.id)} disabled={busy}>
                          {t('حذف')}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>

        {user && !loading && !items.length && !error && (
          <p className="cm-empty">{t('مفيش إعلانات لسه. أول إعلان بيظهر هنا.')}</p>
        )}

        {loading && <p className="cm-empty">{t('بيحمّل…')}</p>}

        {!loading && items.length < total && (
          <button className="btn btn--secondary btn--sm" type="button" onClick={() => load(items.length)}>
            {t('هات المزيد')}
          </button>
        )}

        {user && (
          <section className="cm-recent" aria-labelledby="cm-recent-title">
            <h2 className="cm-recent__title" id="cm-recent-title">
              {t('أحدث النقاشات')}
            </h2>
            <p className="cm-hint">{t('آخر الأسئلة اللي الطلاب سألوها في صفحة المسائل.')}</p>

            {recentLoading && !recent?.items?.length ? (
              <p className="cm-empty">{t('بيحمّل…')}</p>
            ) : recent?.items?.length ? (
              <ul className="cm-list">
                {recent.items.map((post) => (
                  <li className="cm-item" key={post.id}>
                    <div className="cm-item__head">
                      <span className="cm-avatar" aria-hidden="true">
                        {(post.author?.name ?? '؟').slice(0, 1)}
                      </span>
                      <span className="cm-item__who">
                        <span className="cm-item__name">{post.author?.name ?? t('مستخدم')}</span>
                        <span className="cm-item__role">{t(roleLabel(post.author?.role))}</span>
                      </span>
                      <time className="cm-item__time" dateTime={post.created_at}>
                        {timeAgo(post.created_at, Date.now(), { t, lang })}
                      </time>
                    </div>
                    <p className="cm-item__body">{excerpt(post.body)}</p>
                    {post.problem?.slug && (
                      <Link to={`/problem/${post.problem.slug}`} className="cm-recent__link">
                        {t('في مسألة: {name}', { name: post.problem.title ?? post.problem.slug })}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            ) : recentError ? (
              <p className="cm-empty">{t('مش قادر أجيب النقاشات دلوقتي — الـAPI مش متاح. جرّب تحديث الصفحة.')}</p>
            ) : (
              <p className="cm-empty">{t('مفيش نقاشات لسه. أول سؤال في صفحة أي مسألة بيظهر هنا.')}</p>
            )}
          </section>
        )}
      </div>
    </AppShell>
  );
}
