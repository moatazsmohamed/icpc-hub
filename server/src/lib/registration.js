/**
 * بناء طلب إنشاء الحساب — في ملف لوحده عشان يتختبر من غير سيرفر ولا شبكة.
 *
 * القاعدتين اللي هنا هما الإصلاح بتاع #6:
 *   1) الدور student دايمًا. العميل مابيبعتش دور، ولو بعت حقل role في الـ body
 *      الـ zod بيشيله (مش في السكيما)، وهنا كمان بنكتب student صريح. الترقية
 *      لـ coach بتحصل من الأدمن في قاعدة البيانات بس.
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
      // مش body.role — الدور مابيجيش من العميل خالص
      role: 'student',
      university: body.university ? cleanText(body.university, { max: 120, multiline: false }) : null,
    },
  };
}

/** نفس الرد في كل الحالات (نجاح أو إيميل مستخدم) — عشان مايتعرفش مين مسجّل. */
export function registerResponseBody() {
  return { message: REGISTER_ACCEPTED_MESSAGE };
}
