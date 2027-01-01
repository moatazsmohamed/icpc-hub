/**
 * مراجعات المجتمع على الحلول.
 * قواعد العمل (زي ما هي في RLS بالحرف، وشوف lib/submissionAccess.js):
 *   • ممنوع تراجع حل نفسك.
 *   • تراجع حل حد في فريقك، وبشرط إنه سامح زمايله يشوفوا التسليم.
 *   • تقدر تشوف مراجعات حلك، أو مراجعات تسليم مسموح لك تشوفه.
 * النص بيتنضف قبل التخزين (control chars + طول)، والـ XSS بيتعالج عند العرض
 * في React + CSP.
 */
import { Router } from 'express';
import { checkId } from '../lib/ids.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, paginationSchema, reviewSchema } from '../lib/validate.js';
import { conflict, forbidden, notFound } from '../lib/errors.js';
import { requireAuth } from '../lib/auth.js';
import { reviewLimiter } from '../lib/rateLimit.js';
import { cleanText } from '../lib/sanitize.js';
import { securityEvent } from '../lib/logger.js';
import { resolveSubmissionAccess } from '../lib/submissionAccess.js';

export const reviewsRouter = Router();

const NOT_SHARED = 'صاحب التسليم لسه ماسمحش لزمايله في الفريق يشوفوا التسليم ده';

reviewsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const { limit, offset } = parse(paginationSchema, req.query);
    const rawSubmissionId = req.query.submission_id;
    if (!rawSubmissionId || typeof rawSubmissionId !== 'string') {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'لازم تحدد submission_id' },
      });
    }
    // نفس قاعدة المسارات: معرّف مش UUID = طلب غلط (400)، مش 500 من Postgres.
    const submissionId = checkId(rawSubmissionId, 'معرّف التسليم');

    const { data: submission } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, shared_with_team')
      .eq('id', submissionId)
      .maybeSingle();
    if (!submission) throw notFound('التسليم مش موجود');

    const access = await resolveSubmissionAccess(supabaseAdmin, req.user, submission);
    if (!access.canView) {
      if (access.teammateOfOwner) throw forbidden(NOT_SHARED);
      throw forbidden('مش مسموح تشوف مراجعات التسليم ده');
    }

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
      .select('id, user_id, verdict, shared_with_team')
      .eq('id', body.submission_id)
      .maybeSingle();
    if (!submission) throw notFound('التسليم مش موجود');
    if (submission.user_id === req.user.id) throw forbidden('مينفعش تراجع حل نفسك');

    const access = await resolveSubmissionAccess(supabaseAdmin, req.user, submission);
    if (!access.canReview) {
      await securityEvent('review.outsider_attempt', {
        user_id: req.user.id,
        submission_id: body.submission_id,
        reason: access.teammateOfOwner ? 'not_shared' : 'not_teammate',
      });
      throw forbidden(access.teammateOfOwner ? NOT_SHARED : 'المراجعة لزمايلك في الفريق بس');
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
