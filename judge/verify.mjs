/**
 * verify.mjs — التحقق من رد الـ runner.
 *
 * ليه ده موجود؟
 *   الـ runner بيطبع ردّه على stdout الحاوية، وأي حاجة كود الطالب بيقدر يكتبها
 *   في المكان ده مش دليل على إن الـ runner هو اللي كتبها. قبل الإصلاح كان
 *   السيرفر بياخد آخر سطر JSON من الـ stdout ويثق فيه، فكود الطالب كان بيطبع
 *   {"status":"ok","tests":[...pass...]} ويقتل الـ runner، والنتيجة تتقبل.
 *
 *   دلوقتي: كل job ليه مفتاح عشوائي (32 بايت) بيتولّد في ذاكرة الـ server،
 *   وبيتبعت للـ runner على stdin جوه الـ job نفسه — مش في env ولا في argv ولا
 *   على قرص. الـ runner بيوقّع الرد بـ HMAC-SHA256 على بايتات الـ body، والسيرفر
 *   بيقبل الرد بس لو:
 *     • الحاوية خرجت بـ exit code = 0 (مفيش قتل ولا انهيار)،
 *     • فيه سطر توقيعه صح،
 *     • والـ status جوه الـ payload قيمة معروفة.
 *   أي سطر تاني — حتى لو JSON سليم — بيترمي.
 *
 * الشكل على السلك (سطر واحد ASCII، عشان مفيش مشاكل ترميز بين بايثون وJS):
 *   {"body":"<base64 لـ UTF-8 JSON>","sig":"<hex>","v":1}
 * والتوقيع محسوب على البايتات اللي جوه body بالظبط، مش على إعادة تسلسل.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const REPLY_VERSION = 1;
export const MAX_REPLY_BYTES = 4 * 1024 * 1024;
const ALLOWED_STATUS = new Set(['ok', 'compilation_error', 'internal_error']);

/** توقيع البايتات (body) بالمفتاح. */
export function signBody(keyHex, bodyBytes) {
  return createHmac('sha256', Buffer.from(keyHex, 'hex')).update(bodyBytes).digest('hex');
}

/** بيبني السطر اللي الـ runner بيطبعه — مستخدم في الاختبارات. */
export function envelope(keyHex, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  return JSON.stringify({ v: REPLY_VERSION, body: body.toString('base64'), sig: signBody(keyHex, body) });
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  if (!left.length || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * @param {{exitCode: number, stdout: string, keyHex: string}} input
 * @returns {{ok: true, result: object} | {ok: false, reason: string}}
 */
export function verifyReply({ exitCode, stdout, keyHex }) {
  if (typeof keyHex !== 'string' || !/^[0-9a-f]{64}$/i.test(keyHex)) {
    return { ok: false, reason: 'missing_key' };
  }
  if (exitCode !== 0) return { ok: false, reason: 'exit_code', exitCode };
  if (typeof stdout !== 'string' || stdout.length > MAX_REPLY_BYTES) {
    return { ok: false, reason: 'stdout_invalid' };
  }

  const lines = stdout.split('\n').filter((line) => line.trim());
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    let parsed;
    try {
      parsed = JSON.parse(lines[i]);
    } catch {
      continue; // سطر مش JSON — نتجاهله (ممكن يكون تحذير من docker)
    }
    if (!parsed || parsed.v !== REPLY_VERSION) continue;
    if (typeof parsed.body !== 'string' || typeof parsed.sig !== 'string') continue;

    let bodyBytes;
    try {
      bodyBytes = Buffer.from(parsed.body, 'base64');
    } catch {
      continue;
    }
    // السطر اللي توقيعه غلط بيترمي — ده بالظبط سطر المزوّر.
    if (!safeEqualHex(parsed.sig, signBody(keyHex, bodyBytes))) continue;

    let payload;
    try {
      payload = JSON.parse(bodyBytes.toString('utf8'));
    } catch {
      continue;
    }
    if (!payload || typeof payload !== 'object') continue;
    if (!ALLOWED_STATUS.has(payload.status)) return { ok: false, reason: 'bad_status' };
    return { ok: true, result: payload };
  }

  return { ok: false, reason: 'no_signed_reply' };
}
