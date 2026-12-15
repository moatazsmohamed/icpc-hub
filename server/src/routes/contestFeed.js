/**
 * /api/contests/:slug/feed — آخر التسليمات في المحاكاة، للعرض اللحظي.
 *
 * بيرجّع أحداث مجمّعة بس: اسم الفريق + كود المسألة + النتيجة + وقتها.
 * مفيش أي كود طالب ولا أي بيانات تست. الـ "أول حل" بيتحدد هنا من ترتيب
 * الوقت الفعلي (مش من أي حاجة جاية من العميل).
 *
 * الـ freeze: الـ feed بيحترم نفس قاعدة الـ scoreboard بالظبط (آخر
 * freeze_minutes نتايجها مخفية عن غير الأدمن). البناء كله في
 * lib/contestFeed.js عشان يتختبر من غير شبكة.
 *
 * راوتر منفصل عشان مسار /:slug/feed ما يتعارضش مع /:slug في contests.js.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { notFound } from '../lib/errors.js';
import { optionalAuth, isAdmin } from '../lib/auth.js';
import { canAccessContest } from '../lib/contestAccess.js';
import { buildFeedItems, feedCutoffIso } from '../lib/contestFeed.js';

export const contestFeedRouter = Router();

// الـ feed لمسابقة عامة متاح للزوار (أحداث مجمّعة، والـ freeze محترم)،
// والخاصة مقفولة بـ canAccessContest تحت.
contestFeedRouter.get('/:slug/feed', optionalAuth, async (req, res, next) => {
  try {
    const { data: contest, error } = await supabaseAdmin
      .from('contests')
      .select('id, slug, start_time, end_time, freeze_minutes, is_public, created_by, team_id')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!(await canAccessContest(supabaseAdmin, req.user, contest))) throw notFound('المسابقة مش موجودة');

    const [{ data: links }, { data: submissions }, { data: teams }, { data: members }] = await Promise.all([
      supabaseAdmin.from('contest_problems').select('code, problem_id').eq('contest_id', contest.id),
      (() => {
        // القطع في الاستعلام نفسه: بناخد آخر ٦٠ تسليم **ظاهر**، مش آخر ٦٠
        // تسليم وبعدين نفلتر — وإلا الـ feed يفضى في آخر دقايق مسابقة مزدحمة.
        const cutoffIso = feedCutoffIso({ contest, isAdmin: isAdmin(req.user) });
        let query = supabaseAdmin
          .from('submissions')
          .select('id, user_id, problem_id, verdict, created_at')
          .eq('contest_id', contest.id)
          .neq('verdict', 'pending');
        if (cutoffIso) query = query.lte('created_at', cutoffIso);
        return query.order('created_at', { ascending: false }).limit(60);
      })(),
      supabaseAdmin.from('teams').select('id, name'),
      supabaseAdmin.from('team_members').select('team_id, user_id'),
    ]);

    const memberIds = new Set((members ?? []).map((m) => m.user_id));
    const soloIds = [...new Set((submissions ?? []).map((s) => s.user_id))].filter((id) => !memberIds.has(id));
    const { data: soloUsers } = soloIds.length
      ? await supabaseAdmin.from('users').select('id, name, handle').in('id', soloIds)
      : { data: [] };

    const { items } = buildFeedItems({
      contest,
      links: links ?? [],
      submissions: submissions ?? [],
      teams: teams ?? [],
      members: members ?? [],
      users: soloUsers ?? [],
      isAdmin: isAdmin(req.user),
    });

    res.json({ items, frozen: !isAdmin(req.user) && new Date() < new Date(contest.end_time) });
  } catch (err) {
    next(err);
  }
});
