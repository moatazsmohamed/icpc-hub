/**
 * منطق صفحة مراجعات التسليم — نقي عشان يتختبر من غير React ولا شبكة.
 *
 * القواعد دي بتطابق السيرفر (server/src/lib/submissionAccess.js) بالحرف:
 *   • ممنوع تراجع حل نفسك.
 *   • تراجع حل زميل في فريقك، وبشرط إنه سامح زمايله يشوفوا التسليم
 *     (`shared_with_team`). من غير السماح مفيش كود ومفيش مراجعة.
 *   • تقدر تشوف مراجعات حلك أو مراجعاتك إنت.
 * والواجهة بتستخدمها عشان تخفي الفورم قبل ما المستخدم يحاول ويرجع له 403.
 */

/** التقييمات المسموحة — نفس مدى zod وcheck اللي في الداتابيز. */
export const RATING_VALUES = [1, 2, 3, 4, 5];

/** ids أعضاء الفريق من رد /api/teams/mine. */
export function memberIdsFromTeam(dashboard) {
  const members = dashboard?.members;
  if (!Array.isArray(members)) return [];
  return members.map((m) => m?.id).filter(Boolean);
}

/** صاحب التسليم؟ (المقارنة بالـ user_id اللي راجع من السيرفر). */
export function isSubmissionOwner(sub, userId) {
  return Boolean(sub && userId && sub.user_id === userId);
}

/** الزميل في نفس الفريق؟ (عضو في team_members — المدرب مش عضو). */
export function isTeammateOfSubmission({ sub, userId, memberIds }) {
  if (!sub || !userId) return false;
  if (sub.user_id === userId) return false;
  const ids = new Set(memberIds ?? []);
  return ids.has(userId) && ids.has(sub.user_id);
}

/**
 * يشوف الكود؟ صاحبه دايماً، والزميل بس لو صاحب التسليم سمح.
 * (المدرب والأدمن السيرفر بيرجّعلهم الكود من غير الشرط ده.)
 */
export function canViewSubmissionCode({ sub, userId, memberIds }) {
  if (!sub || !userId) return false;
  if (sub.user_id === userId) return true;
  return Boolean(sub.shared_with_team) && isTeammateOfSubmission({ sub, userId, memberIds });
}

/**
 * يقدر يراجع؟ لازم: مسجل دخول + التسليم مش بتاعه + زميل في نفس الفريق
 * + صاحب التسليم سامح. المدرب مش عضو في team_members، فمش بيقدر يراجع.
 */
export function canReviewSubmission({ sub, userId, memberIds }) {
  if (!sub || !userId) return false;
  if (sub.user_id === userId) return false;
  if (!sub.shared_with_team) return false;
  return isTeammateOfSubmission({ sub, userId, memberIds });
}

/** مراجعة المستخدم الحالي من القايمة المحمّلة (أو null). */
export function findMyReview(reviews, userId) {
  if (!userId || !Array.isArray(reviews)) return null;
  return reviews.find((r) => r.reviewer_id === userId) ?? null;
}

/** متوسط التقييم بمنزلة عشرية واحدة، أو null لو مفيش تقييمات. */
export function averageRating(reviews) {
  const list = (Array.isArray(reviews) ? reviews : []).filter((r) => Number(r?.rating) > 0);
  if (!list.length) return null;
  const sum = list.reduce((acc, r) => acc + Number(r.rating), 0);
  return (sum / list.length).toFixed(1);
}

/**
 * التقييم اللي بيتعرض للمستخدم: مراجعته من السيرفر، أو اللي لسه بعته في الصفحة.
 * `sent` هو { rating } بعد نجاح الإرسال، أو { rating: null } لو السيرفر قال 409.
 */
export function shownRating(myReview, sent) {
  if (myReview) return Number(myReview.rating) || null;
  return sent && sent.rating ? Number(sent.rating) : null;
}
