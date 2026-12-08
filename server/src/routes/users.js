/**
 * /api/users — البروفايل العام لأي طالب.
 *
 * بيرجّع الاسم والـ handle والجامعة وعدد المسائل المحلولة ونقاطه ومركزه في
 * الترتيب وآخر التسليمات المقبولة. مفيش إيميل ولا كود ولا أي بيانات خاصة،
 * ومفيش أي حقل محتاج تسجيل دخول — الصفحة دي بتتشارك بالرابط.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { publicBoardRows, rankRows, profileSummary } from '../lib/ranking.js';

export const usersRouter = Router();

const HANDLE_RE = /^[a-zA-Z0-9_.-]{2,40}$/;

usersRouter.get('/:handle', async (req, res, next) => {
  try {
    const handle = String(req.params.handle || '');
    if (!HANDLE_RE.test(handle)) {
      return res.status(400).json({ error: { code: 'validation_error', message: 'الـ handle غير صالح' } });
    }

    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('id, handle, name, university, faculty, created_at')
      .ilike('handle', handle)
      .maybeSingle();
    if (userError) throw userError;
    if (!user) {
      return res.status(404).json({ error: { code: 'not_found', message: 'مفيش طالب بالـ handle ده' } });
    }

    const [{ data: accepted, error: subError }, { data: problems, error: probError }, { data: users, error: usersError }] =
      await Promise.all([
        supabaseAdmin
          .from('submissions')
          .select('user_id, problem_id, verdict, judged_at')
          .eq('verdict', 'accepted')
          .limit(20000),
        supabaseAdmin.from('problems').select('id, slug, title, points, difficulty').eq('is_published', true),
        supabaseAdmin.from('users').select('id, handle, name'),
      ]);
    if (subError) throw subError;
    if (probError) throw probError;
    if (usersError) throw usersError;

    const boardRows = publicBoardRows({ accepted: accepted ?? [], problems: problems ?? [], users: users ?? [] });
    const problemsById = new Map((problems ?? []).map((p) => [p.id, p]));

    const seen = new Set();
    const recent = [];
    for (const row of accepted ?? []) {
      if (row.user_id !== user.id) continue;
      if (seen.has(row.problem_id)) continue;
      seen.add(row.problem_id);
      const problem = problemsById.get(row.problem_id);
      if (!problem) continue;
      recent.push({
        problem_id: problem.id,
        slug: problem.slug,
        title: problem.title,
        difficulty: problem.difficulty,
        points: problem.points,
        accepted_at: row.judged_at,
      });
    }
    recent.sort((a, b) => String(b.accepted_at).localeCompare(String(a.accepted_at)));

    res.json(profileSummary({ user, boardRows, recent: recent.slice(0, 10) }));
  } catch (err) {
    next(err);
  }
});
