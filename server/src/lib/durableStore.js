/**
 * عدّادات حدود الاستخدام في قاعدة البيانات بدل ذاكرة العملية.
 *
 * ليه؟ النسخة الواحدة في الذاكرة بتشتغل صح على سيرفر طويل العمر، لكن على
 * Vercel كل نسخة (serverless) بتحسب لوحدها، فمهاجم بيوزّع طلباته على نسخ
 * مختلفة بيعدّي الحد. الجداول والدوال هنا بتخلي العدّاد واحد لكل النسخ.
 *
 * المبدأ في حالة الفشل: لو قاعدة البيانات مش رادة، بنرجّع null والسيرفر
 * بيرجع للذاكرة (fail open للحد، fail closed للخدمة) — الحد بيخف مش الموقع.
 *
 * الدوال نفسها متعرّفة في server/sql/2026-12-08-durable-rate-limits.sql.
 */
import { supabaseAdmin } from './supabase.js';
import { config } from '../config.js';
import { log } from './logger.js';

const ERROR_LOG_INTERVAL_MS = 60 * 1000;
let lastErrorAt = 0;

/** هل نستخدم العدّادات الدائمة؟ الاختبارات بتشتغل في الذاكرة دايمًا. */
export function durableLimitsEnabled(env = config) {
  return env.RATE_LIMIT_STORE === 'db' && env.NODE_ENV !== 'test';
}

function noteError(operation, message) {
  const now = Date.now();
  if (now - lastErrorAt < ERROR_LOG_INTERVAL_MS) return;
  lastErrorAt = now;
  log.warn('ratelimit.store_failed', { operation, message });
}

async function rpc(name, args, operation) {
  try {
    const { data, error } = await supabaseAdmin.rpc(name, args);
    if (error) {
      noteError(operation, error.message);
      return null;
    }
    return data;
  } catch (err) {
    noteError(operation, err?.message ?? String(err));
    return null;
  }
}

function firstRow(data) {
  if (!data) return null;
  return Array.isArray(data) ? data[0] ?? null : data;
}

/** زوّد عدّاد في نافذة زمنية ثابتة: {hits, resetAt} أو null لو الداتابيز وقعت. */
export async function hit(bucket, key, windowMs) {
  const row = firstRow(await rpc('rate_limit_hit', { p_bucket: bucket, p_key: key, p_window_ms: windowMs }, 'hit'));
  if (!row) return null;
  return { hits: Number(row.hits ?? 0), resetAt: row.reset_at ? new Date(row.reset_at) : new Date(Date.now() + windowMs) };
}

/** اقرأ العدّاد من غير ما تزوّده. */
export async function peek(bucket, key, windowMs) {
  const data = await rpc('rate_limit_peek', { p_bucket: bucket, p_key: key, p_window_ms: windowMs }, 'peek');
  if (data === null || data === undefined) return null;
  return Number(Array.isArray(data) ? data[0] ?? 0 : data);
}

/** صفّر العدّاد (بعد دخول ناجح مثلًا). */
export async function clear(bucket, key) {
  const data = await rpc('rate_limit_clear', { p_bucket: bucket, p_key: key }, 'clear');
  return data !== null;
}

/** {locked, retryAfterMs} من غير ما تسجّل محاولة. */
export async function loginCheck(throttleKey) {
  const row = firstRow(await rpc('login_check', { p_key: throttleKey }, 'login_check'));
  if (!row) return null;
  return { locked: Boolean(row.locked), retryAfterMs: Number(row.retry_after_ms ?? 0) };
}

/** سجّل محاولة فاشلة، وارجع حالة القفل بعدها. */
export async function loginAttempt(throttleKey, { windowMs, maxAttempts, lockoutMs }) {
  const row = firstRow(
    await rpc(
      'login_attempt',
      { p_key: throttleKey, p_window_ms: windowMs, p_max: maxAttempts, p_lockout_ms: lockoutMs },
      'login_attempt',
    ),
  );
  if (!row) return null;
  return { locked: Boolean(row.locked), retryAfterMs: Number(row.retry_after_ms ?? 0) };
}

export async function loginReset(throttleKey) {
  const data = await rpc('login_reset', { p_key: throttleKey }, 'login_reset');
  return data !== null;
}

/** مفتاح القفل: إيميل + IP، بالإيميل lowercase عشان A@x و a@x يبقوا نفس الحساب. */
export function throttleKey(email, ip) {
  return `${String(email ?? '').trim().toLowerCase()}|${String(ip ?? '')}`;
}

/**
 * التأخير التدريجي على الإيميل لوحده، محسوب من عدد الفشل في النافذة.
 * أول softLimit فشل من غير تأخير، وبعدها بيتضاعف لحد maxDelayMs.
 */
export function emailDelayFromHits(hits, { softLimit, baseDelayMs = 250, maxDelayMs = 5000 }) {
  const count = Number(hits ?? 0);
  if (!Number.isFinite(count) || count < softLimit) return 0;
  const over = count - softLimit;
  return Math.min(maxDelayMs, baseDelayMs * 2 ** over);
}
