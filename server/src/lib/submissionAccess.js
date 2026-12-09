/**
 * مين يشوف تسليم مين، ومين يراجعه — قرار واحد للسيرفر كله.
 *
 * الثغرة اللي بيتقفلها: قبل كده أي زميل في نفس الفريق كان يقدر يفتح كود
 * زميله ويبعت مراجعة عليه من غير إذنه. دلوقتي الكود ملك صاحبه، والسماح
 * (`shared_with_team`) بيتخزن مع التسليم نفسه، وافتراضيًا مقفول.
 *
 *   يشوف:     صاحب التسليم، أو الأدمن، أو المدرب بتاعه، أو زميل في نفس
 *              الفريق وصاحب التسليم سامح.
 *   يراجع:    زميل في نفس الفريق بس، وبشرط السماح، ومش على حله هو.
 *
 * نفس القواعد في SQL في supabase/migrations/0007_submission_sharing.sql
 * (can_view_submission و can_review) — الاتنين لازم يفضلوا متطابقين.
 */

/** القرار النقي: يشوف التسليم ولا لأ. */
export function canViewSubmission({
  submission,
  viewer,
  coachOfOwner = false,
  teammateOfOwner = false,
  isAdminUser = false,
}) {
  if (!submission || !viewer?.id) return false;
  if (submission.user_id === viewer.id) return true;
  if (isAdminUser) return true;
  if (coachOfOwner) return true;
  return Boolean(submission.shared_with_team) && Boolean(teammateOfOwner);
}

/** القرار النقي: يراجع التسليم ولا لأ. */
export function canReviewSubmission({ submission, viewer, teammateOfOwner = false }) {
  if (!submission || !viewer?.id) return false;
  if (submission.user_id === viewer.id) return false;
  if (!submission.shared_with_team) return false;
  return Boolean(teammateOfOwner);
}

/** الزميل بيشارك صاحب التسليم فريق؟ (عضوية في team_members، مش المدرب) */
export async function teammateOfOwner(supabase, viewerId, ownerId) {
  if (!viewerId || !ownerId || viewerId === ownerId) return false;
  const { data: mine } = await supabase.from('team_members').select('team_id').eq('user_id', viewerId);
  const myTeams = (mine ?? []).map((r) => r.team_id);
  if (!myTeams.length) return false;
  const { data: other } = await supabase
    .from('team_members')
    .select('team_id')
    .eq('user_id', ownerId)
    .in('team_id', myTeams)
    .limit(1);
  return Array.isArray(other) && other.length > 0;
}

/** المشاهد مدرب لصاحب التسليم؟ */
export async function coachesOwner(supabase, viewerId, ownerId) {
  if (!viewerId || !ownerId) return false;
  const { data } = await supabase
    .from('teams')
    .select('id, team_members!inner(user_id)')
    .eq('coach_id', viewerId)
    .eq('team_members.user_id', ownerId)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

/**
 * القرار بعد ما نجيب الحقائق من الداتابيز. بترجع كمان `teammateOfOwner` عشان
 * المسار يفرّق بين "مش موجود" و"زميل بس مفيش سماح" في رسالة الخطأ.
 */
export async function resolveSubmissionAccess(supabase, viewer, submission) {
  const denied = { canView: false, canReview: false, teammateOfOwner: false, coachOfOwner: false };
  if (!submission || !viewer?.id) return denied;
  if (submission.user_id === viewer.id) {
    return { canView: true, canReview: false, teammateOfOwner: false, coachOfOwner: false };
  }

  const isAdminUser = viewer.role === 'admin';
  const teammate = await teammateOfOwner(supabase, viewer.id, submission.user_id);
  const coach = teammate || isAdminUser ? false : await coachesOwner(supabase, viewer.id, submission.user_id);

  return {
    canView: canViewSubmission({
      submission,
      viewer,
      coachOfOwner: coach,
      teammateOfOwner: teammate,
      isAdminUser,
    }),
    canReview: canReviewSubmission({ submission, viewer, teammateOfOwner: teammate }),
    teammateOfOwner: teammate,
    coachOfOwner: coach,
  };
}
