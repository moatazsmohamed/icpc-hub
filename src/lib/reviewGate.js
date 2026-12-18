/**
 * مين يقدر يراجع التسليم، وإيه الرسالة اللي تتعرض؟
 *
 * قبل كده كان فيه حالتين: «تقدر تراجع» و«مش تقدر». ولما طلب فريق المراجع
 * يفشل، قايمة الزمايل تبقى فاضية، فالصفحة تقول لزميل «مش من زمايلك في الفريق،
 * فمش تقدر تراجعه» — رسالة عن العلاقة بينما المشكلة كانت في الشبكة. زميل
 * بيحسب إنه اتشال من الفريق بدل ما يعمل تحديث.
 *
 * الدالة نقيّة عشان الاختبار يغطي الحالات من غير متصفح.
 */
export function reviewGate({
  isOwner = false,
  reviewed = false,
  teamLoaded = false,
  teamFailed = false,
  mayReview = false,
  isTeammate = false,
  sharedWithTeam = false,
} = {}) {
  if (isOwner) return 'owner';
  if (reviewed) return 'reviewed';
  if (mayReview) return 'can-review';
  if (!teamLoaded) return 'loading';
  // الفشل قبل أي استنتاج عن العلاقة: مش عارفين الزمايل، فمش بنقول حاجة عنهم.
  if (teamFailed) return 'team-failed';
  if (isTeammate && !sharedWithTeam) return 'not-shared';
  return 'not-teammate';
}

/** نص الحالة اللي بتتعرض تحت الفورم، أو null لو مفيش حاجة تتقال. */
export function reviewGateMessage(state) {
  if (state === 'can-review') return 'لسه ماراجعتش التسليم ده. اختار تقييم واكتب ملاحظتك عشان تفيد زميلك.';
  if (state === 'team-failed') return 'مش قادر أتأكد من أعضاء فريقك دلوقتي — جرّب تحديث الصفحة بعد شوية.';
  if (state === 'not-shared') return 'صاحب التسليم لسه ماسمحش لزمايله في الفريق يراجعوا التسليم ده.';
  if (state === 'not-teammate') return 'مش من زمايلك في الفريق، فمش تقدر تراجعه.';
  return null;
}
