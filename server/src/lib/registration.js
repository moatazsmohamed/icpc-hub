/**
 * بناء طلب إنشاء الحساب — في ملف لوحده عشان يتختبر من غير سيرفر ولا شبكة.
 *
 * القواعد اللي هنا:
 *   1) الدور: student أو coach، وبييجي من اختيار المستخدم في التسجيل. القايمة
 *      في السكيما (registerSchema) بترفض أي حاجة تانية، و'admin' مش منها:
 *      الترقية لـ admin من قاعدة البيانات بس. القيمة الافتراضية student.
 *      وTrigger handle_new_user بيعيد نفس الفحص (خط دفاع تاني).
 *   2) email_confirm: false — الحساب مابيفتحش غير بعد تأكيد الإيميل. قبل كده
 *      كان true، يعني أي حد بيسجل بإيميل مش بتاعه بيدخل على طول.
 */
import { cleanText } from './sanitize.js';

export const REGISTER_ACCEPTED_MESSAGE =
  'لو الإيميل ده مش مستخدم قبل كده، هنبعتلك رسالة تأكيد. الحساب مش هيفتح غير بعد ما تأكد الإيميل.';

/**
 * @param {{email:string,password:string,name:string,handle?:string,university?:string}} body
 */
export function buildCreateUserPayload(body) {
  return {
    email: body.email,
    password: body.password,
    email_confirm: false,
    user_metadata: {
      name: cleanText(body.name, { max: 80, multiline: false }),
      handle: body.handle ?? null,
      // الدور من اختيار التسجيل، والقيمة الافتراضية student
      role: body.role === 'coach' ? 'coach' : 'student',
      university: body.university ? cleanText(body.university, { max: 120, multiline: false }) : null,
    },
  };
}

/** نفس الرد في كل الحالات (نجاح أو إيميل مستخدم) — عشان مايتعرفش مين مسجّل. */
export function registerResponseBody() {
  return { message: REGISTER_ACCEPTED_MESSAGE };
}
