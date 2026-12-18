/**
 * فاليديشن المعرّفات اللي بتيجي من المسار (`:id`).
 *
 * ليه؟ Postgres بيرفض أي نص مش UUID في عمود uuid برسالة 22P02، والـ error
 * handler بيرجّمها 500 «حصل خطأ في السيرفر». يعني `GET /api/duels/demo-duel`
 * كانت بترجع 500 بدل 400/404 — خطأ في السيرفر بيتسجل في Sentry كل مرة حد
 * يكتب لينك غلط، والمستخدم بيشوف رسالة ملهاش معنى.
 *
 * القاعدة: أي معرّف من المسار يتفحص هنا **قبل** أي استعلام، والرد 400
 * برسالة تقول إن المعرّف نفسه مش صالح.
 */
import { badRequest } from './errors.js';

/** UUID بأي نسخة (v1–v8) — نفس الشكل اللي Supabase بيولّده. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return UUID_RE.test(String(value ?? ''));
}

/**
 * بيرجّع المعرّف زي ما هو لو UUID، وغير كده بيرمي 400.
 * `label` بيظهر في الرسالة: «معرّف التحدي مش صالح».
 */
export function checkId(id, label = 'المعرّف') {
  if (!isUuid(id)) throw badRequest(`${label} مش صالح`);
  return String(id);
}
