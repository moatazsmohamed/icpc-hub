/**
 * بناء طلب إنشاء الحساب — في ملف لوحده عشان يتختبر من غير سيرفر ولا شبكة.
 *
 * القواعد اللي هنا:
 *   1) الدور: student دايمًا عند التسجيل. العميل مايبعتش دور أصلًا
 *      (registerSchema مفيهوش حقل role، وأي role جاي بيتشال)، والترقية
 *      لـ coach/admin بأدمن بس ومسجلة في audit_log. Trigger
 *      handle_new_user بيفرض نفس القاعدة (خط دفاع تاني ضد أي تسجيل
 *      مباشر على GoTrue من غير ما يعدي على الـ API).
 *   2) email_confirm: true — الحساب بيفتح من أول لحظة (قرار معتز: أي بريد
 *      بصيغة صحيحة يدخل عادي، وتأكيد البريد اختياري). بنبعت رسالة التأكيد
 *      برضه، لكن الحساب مش مستنيها: الحالة بتظهر كبادج «غير مؤكد» بس.
 */
import { cleanText } from './sanitize.js';

export const REGISTER_ACCEPTED_MESSAGE =
  'لو الإيميل ده مش مستخدم قبل كده، الحساب اتعمل وبقى شغال من دلوقتي. بعتنالك رسالة تأكيد — لو أكدت الإيميل هيختفي بادج «غير مؤكد» من حسابك.';

/**
 * @param {{email:string,password:string,name:string,handle?:string,university?:string}} body
 */
export function buildCreateUserPayload(body) {
  return {
    email: body.email,
    password: body.password,
    // الحساب شغال فورًا: التأكيد اختياري وبيظهر كبادج بس.
    email_confirm: true,
    user_metadata: {
      name: cleanText(body.name, { max: 80, multiline: false }),
      handle: body.handle ?? null,
      // student دايمًا: أي دور جاي من العميل بيتجاهل (شوف الترويسة)
      role: 'student',
      university: body.university ? cleanText(body.university, { max: 120, multiline: false }) : null,
    },
  };
}

/** نفس الرد في كل الحالات (نجاح أو إيميل مستخدم) — عشان مايتعرفش مين مسجّل. */
export function registerResponseBody() {
  return { message: REGISTER_ACCEPTED_MESSAGE };
}

/**
 * طلب رسالة تأكيد الإيميل بعد التسجيل.
 *
 * Supabase مش بيبعت رسالة تأكيد لوحده لما الحساب بيتعمل من الـ admin API،
 * فلازم نطلبها صريح بعد كده. الوجهة بعد التأكيد هي صفحة الدخول مع علامة
 * `confirmed=1` اللي بتطلع للطالب رسالة إن حسابه اتفتح.
 */
export const SIGNUP_CONFIRMED_PATH = '/login?confirmed=1';

/**
 * @param {string} email
 * @param {string} siteUrl — أصل الموقع بدون سلاش في الآخر
 */
export function buildSignupConfirmRequest(email, siteUrl) {
  return {
    type: 'signup',
    email,
    options: { emailRedirectTo: `${siteUrl}${SIGNUP_CONFIRMED_PATH}` },
  };
}
