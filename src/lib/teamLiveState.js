/**
 * حالة لوحة القائد: تحميل، فشل، مش في فريق، ولا جاهزة؟
 *
 * قبل كده كان فيه حالتين بس: «فيه فريق» و«مفيش». أي فشل في الطلب كان بيتحوّل
 * لـnull، فالصفحة كانت تقول لعضو فريق «محتاج تكون في فريق عشان اللوحة تفتح.»
 * — رسالة غلط في نص مسابقة، والطالب يحسب إنه اتشال من الفريق. ونفس الحكاية
 * في لوحة الفريق نفسها: فشلها كان بيخلي الصفحة تبان فاضية من غير أي كلمة.
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات من غير متصفح.
 */
export function teamLiveState({ loading = false, team = null, teamError = null, board = null, boardError = null } = {}) {
  if (loading) return 'loading';
  if (teamError) return 'team-failed';
  if (!team) return 'no-team';
  if (boardError) return 'board-failed';
  if (board) return 'ready';
  // في فريق، بس مفيش مسابقة مختارة لسه.
  return 'idle';
}
