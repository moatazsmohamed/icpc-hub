/**
 * خريطة المهارات وخطة التعلّم — قراءة بس.
 *
 *   GET /api/contests/:slug/analysis   تحليل بعد المسابقة لكل متسابق
 *   GET /api/me/skill-map              خريطتك إنت من كل تسليماتك (مش مسابقة واحدة)
 *
 * الخصوصية: المتسابق بيشوف تحليله هو بس. المدرب/الأدمن (صاحب المسابقة أو
 * الأدمن) بيشوف كل المشاركين — بنفس قاعدة canAccessContest، عشان المسابقة
 * الخاصة تفضل خاصة.
 *
 * الحساب كله في lib/skillAnalysis.js (دالة نقية)، والراوتر هنا بيجمع
 * البيانات بس. مفيش أي رقم بيتولّد من عندنا: كل حاجة من submissions/problems.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { forbidden, notFound } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { canAccessContest } from '../lib/contestAccess.js';
import { SEALED_MESSAGE, sealedForViewer } from '../lib/contestSeal.js';
import { buildContestAnalysis, buildLearningPlan, buildSkillMap, strongTopics, weakTopics } from '../lib/skillAnalysis.js';

export const analysisRouter = Router();

/** أقصى عدد تسليمات بنقراها لتحليل واحد — تحليل مسابقة أو ملف شخصي. */
const SUBMISSION_LIMIT = 2000;
/** أقصى عدد مسائل من البنك بتدخل اختيار الخطة. */
const BANK_LIMIT = 2000;

const BANK_COLUMNS = 'id, slug, title, topic, difficulty, points';

async function loadBank() {
  const { data, error } = await supabaseAdmin
    .from('problems')
    .select(BANK_COLUMNS)
    .eq('is_published', true)
    .order('difficulty', { ascending: true })
    .limit(BANK_LIMIT);
  if (error) throw error;
  return data ?? [];
}

analysisRouter.get('/contests/:slug/analysis', requireAuth, async (req, res, next) => {
  try {
    const { data: contest, error } = await supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_by')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!contest) throw notFound('المسابقة مش موجودة');
    if (!(await canAccessContest(supabaseAdmin, req.user, contest))) throw notFound('المسابقة مش موجودة');

    // مسابقة لسه مابدأتش: قايمة مسائلها نفسها سر — نفس اللي بيعمله
    // /api/contests/:slug (problems: sealed ? [] : …) و/api/teams/contests/:id.
    // التحليل بيرجّع لكل مسألة الـslug والعنوان والموضوع والصعوبة، فمن غير
    // الفحص ده أي طالب مسجّل كان يقرا محتوى الجولة قبل بدايتها (والمسائل نفسها
    // مقفولة في البنك). صاحب المسابقة والأدمن بيشوفوا عادي.
    if (sealedForViewer({ contest, user: req.user, isAdminUser: isAdmin(req.user) })) {
      throw forbidden(SEALED_MESSAGE);
    }

    const viewerSeesAll = isAdmin(req.user) || contest.created_by === req.user.id;

    const [{ data: links, error: linksError }, { data: subs, error: subsError }] = await Promise.all([
      supabaseAdmin
        .from('contest_problems')
        .select('code, ordinal, problem:problems(id, slug, title, topic, difficulty, points)')
        .eq('contest_id', contest.id)
        .order('ordinal'),
      supabaseAdmin
        .from('submissions')
        .select('user_id, problem_id, verdict, created_at')
        .eq('contest_id', contest.id)
        .order('created_at', { ascending: false })
        .limit(SUBMISSION_LIMIT),
    ]);
    if (linksError) throw linksError;
    if (subsError) throw subsError;

    const problems = (links ?? []).map((link) => ({ code: link.code, ...link.problem })).filter((p) => p.id);

    // المشاركين: اللي عندهم تسليم فعلي في المسابقة. اللاعب بيشوف نفسه بس.
    const participantIds = [...new Set((subs ?? []).map((s) => s.user_id))];
    const visibleIds = viewerSeesAll ? participantIds : participantIds.filter((id) => id === req.user.id);

    let people = [];
    if (visibleIds.length) {
      const { data: users, error: usersError } = await supabaseAdmin
        .from('users')
        .select('id, name, handle')
        .in('id', visibleIds);
      if (usersError) throw usersError;
      people = (users ?? []).map((user) => ({ user_id: user.id, name: user.name, handle: user.handle }));
    }

    const bank = await loadBank();
    const visibleSubs = (subs ?? []).filter((sub) => visibleIds.includes(sub.user_id));
    const analysis = buildContestAnalysis({
      contest,
      problems,
      submissions: visibleSubs,
      participants: people,
      bank,
    });

    res.json({
      ...analysis,
      scope: viewerSeesAll ? 'all' : 'me',
      participants_total: participantIds.length,
    });
  } catch (err) {
    next(err);
  }
});

analysisRouter.get('/me/skill-map', requireAuth, async (req, res, next) => {
  try {
    const [{ data: subs, error: subsError }, bank] = await Promise.all([
      supabaseAdmin
        .from('submissions')
        .select('problem_id, verdict, created_at, contest_id')
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false })
        .limit(SUBMISSION_LIMIT),
      loadBank(),
    ]);
    if (subsError) throw subsError;

    const topicOf = new Map(bank.map((problem) => [problem.id, problem.topic]));
    // المسائل اللي مش في البنك المنشور (مسودة/اتشالت) بتتجاهل — خريطة المهارات
    // لازم تعكس البنك الحالي اللي الطالب بيتدرب عليه.
    const problems = bank.map((problem) => ({ id: problem.id, topic: problem.topic }));
    const usable = (subs ?? []).filter((sub) => topicOf.has(sub.problem_id));

    const skillMap = buildSkillMap({ problems, submissions: usable });
    const weak = weakTopics(skillMap, 3);
    const plan = buildLearningPlan({ weak, bank });

    const solved = new Set(usable.filter((s) => s.verdict === 'accepted').map((s) => s.problem_id));

    res.json({
      skill_map: skillMap,
      weak,
      strong: strongTopics(skillMap, 3),
      plan,
      totals: {
        submissions: usable.length,
        attempted: new Set(usable.map((s) => s.problem_id)).size,
        solved: solved.size,
      },
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
