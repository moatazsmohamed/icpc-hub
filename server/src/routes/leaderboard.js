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
import { userLeaderboard, publicBoardRows, rankRows, BOARD_PERIODS } from '../lib/ranking.js';
import { remember } from '../lib/microCache.js';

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

/**
 * /api/leaderboard/public — ترتيب عام من غير تسجيل دخول.
 *
 * المقياس مجموع نقاط المسائل المختلفة المحلولة (مش عدد التسليمات)، وكل مسألة
 * بتتحسب مرة واحدة. بيرجّع الاسم والـ handle بس — مفيش إيميل ولا أي بيانات
 * خاصة، والـ handle هو اللي بيتبني منه رابط البروفايل العام /u/<handle>.
 */
leaderboardRouter.get('/public', async (req, res, next) => {
  try {
    const period = BOARD_PERIODS.includes(String(req.query.period)) ? String(req.query.period) : 'all';
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    // نفس الحساب بيتكرر مع كل زائر، وأغلى جزء فيه قراءة لحد ٢٠ ألف تسليم.
    // كاش ٣٠ ثانية في الذاكرة (المفتاح بيفصل بين الفترات) — والخطأ مايتخزنش:
    // بنرميه جوه الدالة عشان الكاش ما يعلّقش على فشل عابر.
    const [{ data: accepted }, { data: problems }, { data: users }] = await remember(
      `public-board:${period}`,
      async () => {
        const results = await Promise.all([
          supabaseAdmin
            .from('submissions')
            .select('user_id, problem_id, verdict, judged_at')
            .eq('verdict', 'accepted')
            .limit(20000),
          supabaseAdmin.from('problems').select('id, points, difficulty').eq('is_published', true),
          supabaseAdmin.from('users').select('id, handle, name'),
        ]);
        const failed = results.find((result) => result.error);
        if (failed) throw failed.error;
        return results;
      },
      { ttlMs: 30_000, max: 8 },
    );

    const rows = rankRows(
      publicBoardRows({
        accepted: accepted ?? [],
        problems: problems ?? [],
        users: users ?? [],
        period,
      }),
    );

    res.json({
      period,
      total_ranked: rows.length,
      updated_at: new Date().toISOString(),
      rows: rows.slice(0, limit),
    });
  } catch (err) {
    next(err);
  }
});
