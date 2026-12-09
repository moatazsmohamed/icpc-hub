/**
 * قواعد تغيير دور مستخدم — قرار نقي (من غير DB) عشان يتاختبر لوحده.
 *
 * الدورة الحياتية للأدوار:
 *   • التسجيل بيبدأ student دايمًا (شوف registration.js).
 *   • الأدمن بس يرقّي student → coach (أو يعيّن admin) من لوحة الإدارة،
 *     وكل تغيير بيتسجل في audit_log (admin.role_changed).
 *   • المستخدم يقدر يطلب دور مدرب (POST /api/auth/coach-request) —
 *     الطلب بيتسجل بس، ومابيغيّرش الدور.
 * القواعد هنا بتمنع: التغيير على النفس (قفل حساب بالغلط + وضوح الرقابة)،
 * والدور المجهول، وتنزيل آخر أدمن على المنصة.
 */

export const ASSIGNABLE_ROLES = ['student', 'coach', 'admin'];

/**
 * @param {{actorId:string, targetId:string, targetRole:string, nextRole:string, adminCount:number}} input
 * @returns {{ok:true, changed:boolean} | {ok:false, status:number, message:string}}
 */
export function roleChangeDecision({ actorId, targetId, targetRole, nextRole, adminCount }) {
  if (!ASSIGNABLE_ROLES.includes(nextRole)) {
    return { ok: false, status: 400, message: 'الدور مش معروف' };
  }
  if (actorId === targetId) {
    return { ok: false, status: 400, message: 'مينفعش تغيّر دور حسابك بنفسك' };
  }
  if (targetRole === nextRole) {
    return { ok: true, changed: false };
  }
  if (targetRole === 'admin' && nextRole !== 'admin' && (adminCount ?? 0) <= 1) {
    return { ok: false, status: 409, message: 'ده الأدمن الوحيد على المنصة — عيّن أدمن تاني الأول' };
  }
  return { ok: true, changed: true };
}
