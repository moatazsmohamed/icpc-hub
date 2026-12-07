/**
 * المسابقات والـ scoreboard.
 * الـ scoreboard بيتحسب في السيرفر (service role) لأن الطالب مالوش صلاحية
 * يقرا تسليمات غيره — والـ RLS بتمنع ده عمدًا. النتيجة اللي بترجع للعميل
 * أرقام مجمّعة بس (عدد محلول + عقوبة + حالة كل مسألة)، مفيش أي كود.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';
import { computeScoreboard, formatMinutes } from '../lib/scoreboard.js';

export const contestsRouter = Router();

contestsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    let builder = supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      .order('start_time', { ascending: false })
      .limit(50);
    if (!isAdmin(req.user)) builder = builder.eq('is_public', true);

    const { data, error } = await builder;
    if (error) throw error;
    res.json({ items: data ?? [] });
  } catch (err) {
    next(err);
  }
});

async function loadContest(slug) {
  const { data: contest, error } = await supabaseAdmin
    .from('contests')
    .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return contest;
}

contestsRouter.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!contest || (!contest.is_public && !isAdmin(req.user))) throw notFound('المسابقة مش موجودة');

    const { data: links, error } = await supabaseAdmin
      .from('contest_problems')
      .select('code, ordinal, problem:problems(id, slug, title, topic, difficulty, points)')
      .eq('contest_id', contest.id)
      .order('ordinal');
    if (error) throw error;

    let mine = [];
    if (req.user) {
      const { data } = await supabaseAdmin
        .from('submissions')
        .select('id, problem_id, verdict, points, created_at')
        .eq('contest_id', contest.id)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });
      mine = data ?? [];
    }

    res.json({
      contest,
      problems: (links ?? []).map((l) => ({ code: l.code, ...l.problem })),
      my_submissions: mine,
    });
  } catch (err) {
    next(err);
  }
});

contestsRouter.get('/:slug/scoreboard', requireAuth, async (req, res, next) => {
  try {
    const contest = await loadContest(req.params.slug);
    if (!contest || (!contest.is_public && !isAdmin(req.user))) throw notFound('المسابقة مش موجودة');

    const [{ data: links }, { data: teams }, { data: members }, { data: submissions }] = await Promise.all([
      supabaseAdmin
        .from('contest_problems')
        .select('code, problem_id')
        .eq('contest_id', contest.id)
        .order('ordinal'),
      supabaseAdmin.from('teams').select('id, name, university'),
      supabaseAdmin.from('team_members').select('team_id, user_id'),
      supabaseAdmin
        .from('submissions')
        .select('user_id, problem_id, verdict, created_at')
        .eq('contest_id', contest.id),
    ]);

    const rows = computeScoreboard({
      contest,
      problems: (links ?? []).map((l) => ({ code: l.code, problem_id: l.problem_id })),
      teams: teams ?? [],
      members: members ?? [],
      submissions: submissions ?? [],
      isAdmin: isAdmin(req.user),
    });

    res.json({
      contest: { id: contest.id, name: contest.name, start_time: contest.start_time, end_time: contest.end_time },
      columns: (links ?? []).map((l) => l.code),
      rows: rows.map((row) => ({
        ...row,
        cells: Object.fromEntries(
          Object.entries(row.cells).map(([code, cell]) => [
            code,
            { ...cell, display: cell.status === 'solved' ? formatMinutes(cell.time) : cell.attempts || '' },
          ]),
        ),
      })),
      frozen: !isAdmin(req.user) && new Date() < new Date(contest.end_time),
    });
  } catch (err) {
    next(err);
  }
});
