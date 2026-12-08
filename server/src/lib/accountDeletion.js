/**
 * قواعد حذف الحساب — منطق نقي عشان يتختبر من غير قاعدة بيانات.
 *
 * الحذف نهائي، فكل رفض هنا بيحصل قبل أي لمسة للداتابيز.
 */

/** كلمة التأكيد اللي لازم المستخدم يكتبها بإيده. */
export const DELETE_CONFIRM_WORD = 'DELETE';

/**
 * {ok: boolean, message?: string} — بترجع أول سبب رفض بس، بالترتيب اللي
 * المستخدم يشوفه منطقي: التأكيد، الباسورد، وبعدها الإيميل.
 */
export function validateDeleteRequest({ password, confirm } = {}) {
  const word = String(confirm ?? '').trim();
  if (word !== DELETE_CONFIRM_WORD) {
    return { ok: false, message: `اكتب ${DELETE_CONFIRM_WORD} في خانة التأكيد قبل حذف الحساب.` };
  }
  if (!String(password ?? '').length) {
    return { ok: false, message: 'كلمة المرور مطلوبة لتأكيد الحذف.' };
  }
  return { ok: true };
}

/**
 * رسالة منع الحذف لو المستخدم مدرب لفريق. الفرق بتمنع الحذف على مستوى
 * قاعدة البيانات (teams.coach_id ON DELETE RESTRICT)، فبنقولها بالعربي
 * بدل ما نسيب المستخدم يشوف خطأ قاعدة بيانات.
 */
export function teamBlockMessage(teams) {
  const names = (teams ?? []).map((team) => team?.name).filter(Boolean);
  if (!names.length) return null;
  return `انت مدرب لفريق ${names.join('، ')} — احذف الفريق أو انقل ملكيته الأول، وبعدها اقدر تحذف حسابك.`;
}
