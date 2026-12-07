/**
 * /api/leaderboard — ترتيب الطلاب على المنصة.
 *
 * محتاج تسجيل دخول عشان "ترتيبك" يبقى معروف. بيرجّع أرقام مجمّعة بس:
 * عدد المسائل المحلولة لكل طالب، مفيش أي كود ولا بيانات شخصية.
 *
 * حد معروف: بيقرأ التسليمات المقبولة بس (حد أقصى 5000 صف) — مناسب لحجم
 * الديمو، ولو المنصة كبرت يتحوّل لـ view أو materialized view في Postgres.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { requireAuth } from '../lib/auth.js';
import { userLeaderboard } from '../lib/ranking.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const [{ data: submissions, error }, { count }] = await Promise.all([
      supabaseAdmin
        .from('submissions')
        .select('user_id, problem_id, verdict')
        .eq('verdict', 'accepted')
        .limit(5000),
      supabaseAdmin.from('users').select('id', { count: 'exact', head: true }),
    ]);
    if (error) throw error;

    res.json(userLeaderboard(submissions ?? [], { totalUsers: count ?? 0, userId: req.user.id }));
  } catch (err) {
    next(err);
  }
});
