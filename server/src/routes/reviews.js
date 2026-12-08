/**
 * مراجعات المجتمع على الحلول.
 * قواعد العمل (زي ما هي في RLS بالحرف):
 *   • ممنوع تراجع حل نفسك.
 *   • تراجع حل حد في فريقك بس.
 *   • تقدر تشوف مراجعات حلك أو مراجعاتك إنت.
 * النص بيتنضف قبل التخزين (control chars + طول)، والـ XSS بيتعالج عند العرض
 * في React + CSP.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, paginationSchema, reviewSchema } from '../lib/validate.js';
import { conflict, forbidden, notFound } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { reviewLimiter } from '../lib/rateLimit.js';
import { cleanText } from '../lib/sanitize.js';
import { securityEvent } from '../lib/logger.js';

export const reviewsRouter = Router();

async function teammateOf(userId, otherId) {
  const { data } = await supabaseAdmin
    .from('team_members')
    .select('team_id')
    .eq('user_id', userId);
  const myTeams = (data ?? []).map((r) => r.team_id);
  if (!myTeams.length) return false;
  const { data: other } = await supabaseAdmin
    .from('team_members')
    .select('team_id')
    .eq('user_id', otherId)
    .in('team_id', myTeams)
    .limit(1);
  return Array.isArray(other) && other.length > 0;
}

reviewsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const { limit, offset } = parse(paginationSchema, req.query);
    const submissionId = req.query.submission_id;
    if (!submissionId || typeof submissionId !== 'string') {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'لازم تحدد submission_id' },
      });
    }

    const { data: submission } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id')
      .eq('id', submissionId)
      .maybeSingle();
    if (!submission) throw notFound('التسليم مش موجود');

    const allowed =
      submission.user_id === req.user.id ||
      isAdmin(req.user) ||
      (await teammateOf(req.user.id, submission.user_id));
    if (!allowed) throw forbidden('مش مسموح تشوف مراجعات التسليم ده');

    const { data, error, count } = await supabaseAdmin
      .from('reviews')
      .select('id, submission_id, reviewer_id, comment, rating, created_at, reviewer:users(name, handle)', {
        count: 'exact',
      })
      .eq('submission_id', submissionId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;

    res.json({ items: data ?? [], total: count ?? 0, limit, offset });
  } catch (err) {
    next(err);
  }
});

reviewsRouter.post('/', requireAuth, reviewLimiter, async (req, res, next) => {
  try {
    const body = parse(reviewSchema, req.body);

    const { data: submission } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, verdict')
      .eq('id', body.submission_id)
      .maybeSingle();
    if (!submission) throw notFound('التسليم مش موجود');
    if (submission.user_id === req.user.id) throw forbidden('مينفعش تراجع حل نفسك');
    if (!(await teammateOf(req.user.id, submission.user_id))) {
      await securityEvent('review.outsider_attempt', {
        user_id: req.user.id,
        submission_id: body.submission_id,
      });
      throw forbidden('المراجعة لزمايلك في الفريق بس');
    }

    const { data, error } = await supabaseAdmin
      .from('reviews')
      .insert({
        submission_id: body.submission_id,
        reviewer_id: req.user.id,
        comment: cleanText(body.comment, { max: 2000 }),
        rating: body.rating,
      })
      .select('id, created_at')
      .single();

    if (error) {
      if (String(error.code) === '23505') throw conflict('إنت راجعت التسليم ده قبل كده');
      throw error;
    }

    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
});
