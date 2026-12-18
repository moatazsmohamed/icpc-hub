/**
 * /api/community — وحدة المجتمع: نقاش على كل مسألة + لوحة إعلانات عامة.
 *
 * القواعد المطبّقة هنا (وفي RLS كمان):
 *   • كل المسارات محتاجة تسجيل دخول — نفس باقي الـ API.
 *   • أي مستخدم يسأل على مسألة أو يرد على سؤال.
 *   • الإعلان العام للمدرب والأدمن بس.
 *   • التعديل والحذف لصاحب المنشور، والأدمن يحذف أي منشور.
 *   • ممنوع أي كتابة على مسألة مقفولة لمسابقة لسه مابدأتش — القفل موجود في
 *     مسارات المسائل، ولازم يكون هنا كمان وإلا النقاش يبقى باب تسريب.
 *   • حد استخدام لكل مستخدم (postLimiter) ضد السبام.
 */
import { Router } from 'express';
import { checkId } from '../lib/ids.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, postSchema, announcementSchema, postPatchSchema, paginationSchema } from '../lib/validate.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { cleanText } from '../lib/sanitize.js';
import { securityEvent } from '../lib/logger.js';
import { postLimiter } from '../lib/rateLimit.js';
import { loadSealedProblemIds, SEALED_MESSAGE } from '../lib/contestSeal.js';
import { canAnnounce, canManagePost, postKindFor, publicPost, recentQuestions, sealedForUser, threadFrom } from '../lib/community.js';

export const communityRouter = Router();

const SELECT = 'id, kind, problem_id, parent_id, title, body, is_deleted, edited_at, created_at, author:users(id, name, handle, role)';

/** بيرمي 403 لو المسألة مقفولة على المستخدم ده. */
async function assertProblemOpen(req, problemId) {
  if (!problemId) return;
  const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
  if (sealedForUser({ problemId, sealedIds, user: req.user })) {
    await securityEvent('community.sealed_write_attempt', { user_id: req.user.id, problem_id: problemId });
    throw forbidden(SEALED_MESSAGE);
  }
}

/* ---------------- الإعلانات ---------------- */

communityRouter.get('/announcements', requireAuth, async (req, res, next) => {
  try {
    const { limit, offset } = parse(paginationSchema, req.query);
    const { data, error, count } = await supabaseAdmin
      .from('posts')
      .select(SELECT, { count: 'exact' })
      .eq('kind', 'announcement')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;
    res.json({ items: (data ?? []).map(publicPost), total: count ?? 0, limit, offset });
  } catch (err) {
    next(err);
  }
});

communityRouter.post('/announcements', requireAuth, postLimiter, async (req, res, next) => {
  try {
    const body = parse(announcementSchema, req.body);
    if (!canAnnounce(req.user)) {
      await securityEvent('community.announce_forbidden', { user_id: req.user.id, role: req.user.role });
      throw forbidden('الإعلانات للمدرب أو الأدمن بس');
    }
    const { data, error } = await supabaseAdmin
      .from('posts')
      .insert({
        kind: 'announcement',
        author_id: req.user.id,
        title: cleanText(body.title, { max: 140, multiline: false }),
        body: cleanText(body.body, { max: 4000 }),
      })
      .select(SELECT)
      .single();
    if (error) throw error;
    res.status(201).json(publicPost(data));
  } catch (err) {
    next(err);
  }
});

/* ---------------- فيد أحدث النقاشات ---------------- */

/**
 * أحدث الأسئلة عبر كل المسائل — اللي بيتعرض في صفحة المجتمع.
 *
 * القراءة بتحترم نفس القواعد: مسجل دخول، مفيش محذوف، ومفيش مسألة مقفولة على
 * المستخدم ده. بنقرا صفحة أوسع شوية من المطلوب عشان بعد ما نستبعد المقفول
 * يفضل عندنا `limit`، والاستبعاد بيحصل قبل ما أي حاجة ترجع للعميل.
 */
communityRouter.get('/posts', requireAuth, async (req, res, next) => {
  try {
    const { limit, offset } = parse(paginationSchema, req.query);
    const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
    const fetchSize = Math.min(Math.max(limit * 3, limit), 200);

    const { data, error } = await supabaseAdmin
      .from('posts')
      .select(SELECT)
      .eq('kind', 'question')
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + fetchSize - 1);
    if (error) throw error;

    const ids = [...new Set((data ?? []).map((row) => row.problem_id).filter(Boolean))];
    let problems = [];
    if (ids.length) {
      const { data: problemRows, error: problemError } = await supabaseAdmin
        .from('problems')
        .select('id, slug, title')
        .in('id', ids);
      if (problemError) throw problemError;
      problems = problemRows ?? [];
    }

    const items = recentQuestions({ rows: data ?? [], problems, sealedIds, user: req.user }).slice(0, limit);
    res.json({ items, limit, offset });
  } catch (err) {
    next(err);
  }
});

/* ---------------- نقاش المسألة ---------------- */

communityRouter.get('/problems/:problemId/posts', requireAuth, async (req, res, next) => {
  try {
    const problemId = checkId(req.params.problemId, 'معرّف المسألة');
    const { limit, offset } = parse(paginationSchema, req.query);
    await assertProblemOpen(req, problemId);

    const { data: problem } = await supabaseAdmin
      .from('problems')
      .select('id')
      .eq('id', problemId)
      .maybeSingle();
    if (!problem) throw notFound('المسألة مش موجودة');

    const { data: questions, error, count } = await supabaseAdmin
      .from('posts')
      .select(SELECT, { count: 'exact' })
      .eq('kind', 'question')
      .eq('problem_id', problemId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;

    const ids = (questions ?? []).map((q) => q.id);
    let replies = [];
    if (ids.length) {
      const { data: replyRows, error: replyError } = await supabaseAdmin
        .from('posts')
        .select(SELECT)
        .eq('kind', 'reply')
        .in('parent_id', ids)
        .eq('is_deleted', false)
        .order('created_at', { ascending: true });
      if (replyError) throw replyError;
      replies = replyRows ?? [];
    }

    res.json({
      items: threadFrom([...(questions ?? []), ...replies]),
      total: count ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    next(err);
  }
});

communityRouter.post('/posts', requireAuth, postLimiter, async (req, res, next) => {
  try {
    const body = parse(postSchema, req.body);
    await assertProblemOpen(req, body.problem_id);

    const { data: problem } = await supabaseAdmin
      .from('problems')
      .select('id')
      .eq('id', body.problem_id)
      .maybeSingle();
    if (!problem) throw notFound('المسألة مش موجودة');

    let parent = null;
    if (body.parent_id) {
      const { data } = await supabaseAdmin
        .from('posts')
        .select('id, kind, problem_id, is_deleted')
        .eq('id', body.parent_id)
        .maybeSingle();
      if (!data || data.is_deleted) throw notFound('السؤال اللي بترد عليه مش موجود');
      if (data.kind !== 'question') throw badRequest('الرد بيكون على سؤال بس');
      if (data.problem_id !== body.problem_id) throw badRequest('السؤال ده على مسألة تانية');
      parent = data;
    }

    const { data, error } = await supabaseAdmin
      .from('posts')
      .insert({
        kind: postKindFor({ parentId: parent?.id }),
        problem_id: body.problem_id,
        parent_id: parent?.id ?? null,
        author_id: req.user.id,
        body: cleanText(body.body, { max: 4000 }),
      })
      .select(SELECT)
      .single();
    if (error) throw error;
    res.status(201).json(publicPost(data));
  } catch (err) {
    next(err);
  }
});

communityRouter.patch('/posts/:id', requireAuth, async (req, res, next) => {
  try {
    const body = parse(postPatchSchema, req.body);
    const { data: post } = await supabaseAdmin
      .from('posts')
      .select('id, kind, problem_id, author_id, is_deleted')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (!post || post.is_deleted) throw notFound('المنشور مش موجود');
    if (!canManagePost({ user: req.user, post })) throw forbidden('مش مسموح تعدّل المنشور ده');
    if (post.problem_id) await assertProblemOpen(req, post.problem_id);

    const patch = { body: cleanText(body.body, { max: 4000 }), edited_at: new Date().toISOString() };
    if (post.kind === 'announcement' && body.title) {
      patch.title = cleanText(body.title, { max: 140, multiline: false });
    }

    const { data, error } = await supabaseAdmin
      .from('posts')
      .update(patch)
      .eq('id', post.id)
      .select(SELECT)
      .single();
    if (error) throw error;
    res.json(publicPost(data));
  } catch (err) {
    next(err);
  }
});

communityRouter.delete('/posts/:id', requireAuth, async (req, res, next) => {
  try {
    const { data: post } = await supabaseAdmin
      .from('posts')
      .select('id, kind, problem_id, author_id, is_deleted')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (!post || post.is_deleted) throw notFound('المنشور مش موجود');
    if (!canManagePost({ user: req.user, post })) throw forbidden('مش مسموح تحذف المنشور ده');
    if (post.problem_id) await assertProblemOpen(req, post.problem_id);

    // حذف ناعم: النص بيختفي، والسجل بيفضل (مهم للتحقيق في إساءة استخدام).
    const { error } = await supabaseAdmin
      .from('posts')
      .update({ is_deleted: true, updated_at: new Date().toISOString() })
      .eq('id', post.id);
    if (error) throw error;
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
