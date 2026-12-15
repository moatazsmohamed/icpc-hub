/**
 * مين يقدر يشوف مسابقة، ومين يظهر في ترتيبها.
 *
 * المشكلة اللي الملف ده بيقفلها (كانت في المراجعة):
 *   • أي مستخدم مسجل كان يقدر يبعت تسليم على أي مسابقة لو معاه الـ contest_id،
 *     حتى لو المسابقة خاصة وبتاعة مدرب تاني — يعني "يشترك في مسابقة مش بتاعته".
 *   • الـ scoreboard والـ feed كانوا بيجيبوا *كل* فرق المنصة (الاسم والجامعة
 *     وكل محاولة على كل مسألة) ويعرضوهم في ترتيب أي مسابقة — حتى فرق مالهاش
 *     أي تسليم في المسابقة دي.
 *
 * القاعدة:
 *   • مسابقة عامة (is_public) → أي حد مسجل.
 *   • مسابقة فريق (team_id) → مدرب الفريق وأعضاؤه والأدمن بس. الفحص على
 *     الفريق نفسه مش على اللي أنشأ، لأن الأدمن ممكن ينشئ المسابقة لفريق.
 *   • مسابقة خاصة قديمة (من غير team_id) → الأدمن، اللي أنشأها (المدرب)،
 *     وأعضاء فريقه بس.
 *   • الترتيب → الفرق اللي عندها تسليم فعلي في المسابقة دي بس.
 */
import { isAdmin } from './auth.js';

/**
 * القرار النهائي كدالة نقية (من غير أي I/O) — دي اللي عليها الاختبارات.
 */
export function contestAccessDecision({
  user,
  contest,
  isAdminUser = false,
  isCreator = false,
  isCoachTeamMember = false,
  isTeamMember = false,
}) {
  if (!contest) return false;
  if (isAdminUser) return true;
  if (contest.is_public) return true;
  if (!user?.id) return false;
  return Boolean(isCreator || isCoachTeamMember || isTeamMember);
}

/**
 * نفس القرار لكن بجمع الحقائق من الداتابيز (service role).
 * `contest` لازم يكون فيه is_public و created_by.
 */
export async function canAccessContest(supabase, user, contest) {
  if (!contest) return false;
  if (isAdmin(user)) return contestAccessDecision({ user, contest, isAdminUser: true });
  if (contest.is_public) return true;
  if (!user?.id) return false;

  const isCreator = Boolean(contest.created_by) && contest.created_by === user.id;
  if (isCreator) return contestAccessDecision({ user, contest, isCreator: true });

  // مسابقة فريق: العضوية في الفريق نفسه (أو كونه مدربه) هي الصلاحية.
  if (contest.team_id) {
    const { data: team, error: teamError } = await supabase
      .from('teams')
      .select('id, coach_id')
      .eq('id', contest.team_id)
      .maybeSingle();
    if (teamError) throw teamError;
    if (!team) return false;
    if (team.coach_id === user.id) {
      return contestAccessDecision({ user, contest, isCoachTeamMember: true });
    }
    const { data: membership, error: memberError } = await supabase
      .from('team_members')
      .select('team_id')
      .eq('team_id', team.id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (memberError) throw memberError;
    return contestAccessDecision({ user, contest, isTeamMember: Boolean(membership) });
  }

  // مسابقة خاصة أنشأها مدرب = مسابقة فريقه: أعضاء الفريق بس.
  if (!contest.created_by) return false;
  const { data: teams, error } = await supabase
    .from('teams')
    .select('id')
    .eq('coach_id', contest.created_by);
  if (error) throw error;
  const teamIds = (teams ?? []).map((team) => team.id);
  if (!teamIds.length) return false;

  const { data: membership, error: memberError } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', user.id)
    .in('team_id', teamIds)
    .limit(1)
    .maybeSingle();
  if (memberError) throw memberError;

  return contestAccessDecision({ user, contest, isCoachTeamMember: Boolean(membership) });
}

/** الفرق اللي عندها تسليم واحد على الأقل في المسابقة (members + submissions). */
export function participatingTeamIds({ members, submissions }) {
  const teamOfUser = new Map((members ?? []).map((m) => [m.user_id, m.team_id]));
  const ids = new Set();
  for (const submission of submissions ?? []) {
    const teamId = teamOfUser.get(submission.user_id);
    if (teamId) ids.add(teamId);
  }
  return ids;
}

/** نفس القايمة بس مصفوفة فرق جاهزة للـ scoreboard. */
export function onlyParticipatingTeams({ teams, members, submissions }) {
  const ids = participatingTeamIds({ members, submissions });
  return (teams ?? []).filter((team) => ids.has(team.id));
}
