/**
 * /api/contests/:slug/feed — آخر التسليمات في المحاكاة، للعرض اللحظي.
 *
 * بيرجّع أحداث مجمّعة بس: اسم الفريق + كود المسألة + النتيجة + وقتها.
 * مفيش أي كود طالب ولا أي بيانات تست. الـ "أول حل" بيتحدد هنا من ترتيب
 * الوقت الفعلي (مش من أي حاجة جاية من العميل).
 *
 * راوتر منفصل عشان مسار /:slug/feed ما يتعارضش مع /:slug في contests.js.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { notFound } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { formatMinutes } from '../lib/scoreboard.js';

export const contestFeedRouter = Router();

contestFeedRouter.get('/:slug/feed', requireAuth, async (req, res, next) => {
  try {
    const { data: contest, error } = await supabaseAdmin
      .from('contests')
      .select('id, slug, start_time, end_time, is_public')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!contest || (!contest.is_public && !isAdmin(req.user))) throw notFound('المسابقة مش موجودة');

    const [{ data: links }, { data: submissions }, { data: teams }, { data: members }] = await Promise.all([
      supabaseAdmin.from('contest_problems').select('code, problem_id').eq('contest_id', contest.id),
      supabaseAdmin
        .from('submissions')
        .select('id, user_id, problem_id, verdict, created_at')
        .eq('contest_id', contest.id)
        .neq('verdict', 'pending')
        .order('created_at', { ascending: false })
        .limit(60),
      supabaseAdmin.from('teams').select('id, name'),
      supabaseAdmin.from('team_members').select('team_id, user_id'),
    ]);

    const codeOf = new Map((links ?? []).map((link) => [link.problem_id, link.code]));
    const teamOfUser = new Map((members ?? []).map((m) => [m.user_id, m.team_id]));
    const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]));

    const rows = submissions ?? [];

    // أول قبول لكل مسألة = أول صف accepted في ترتيب الوقت (الأقدم)
    const firstAccepted = new Map();
    for (const row of [...rows].reverse()) {
      if (row.verdict !== 'accepted') continue;
      if (!firstAccepted.has(row.problem_id)) firstAccepted.set(row.problem_id, row.id);
    }

    const start = new Date(contest.start_time).getTime();
    const items = rows
      .filter((row) => row.verdict === 'accepted' || row.verdict === 'wrong_answer')
      .slice(0, 20)
      .map((row) => {
        const minutes = Math.max(0, Math.round((new Date(row.created_at).getTime() - start) / 60000));
        return {
          team: teamName.get(teamOfUser.get(row.user_id)) ?? 'فريق',
          code: codeOf.get(row.problem_id) ?? '?',
          verdict: row.verdict,
          minutes,
          display: formatMinutes(minutes),
          is_first: row.verdict === 'accepted' && firstAccepted.get(row.problem_id) === row.id,
          at: row.created_at,
        };
      });

    res.json({ items, frozen: !isAdmin(req.user) && new Date() < new Date(contest.end_time) });
  } catch (err) {
    next(err);
  }
});
