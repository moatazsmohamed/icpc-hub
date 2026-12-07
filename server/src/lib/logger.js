/**
 * تسجيل منظّم (JSON في سطر واحد) + تنبيه على الأحداث المشبوهة.
 *
 * ليه JSON: عشان أي أداة تحليل (أو Supabase logs / journalctl) تقدر تفلتر
 * بالحقول بدل ما تعمل grep في نص حر. وبنخلي كل سطر فيه request_id عشان
 * نقدر نربط الطلب بكل حاجة حصلت جواه.
 */
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

const SECRET_KEYS = new Set([
  'password', 'token', 'access_token', 'refresh_token', 'authorization',
  'apikey', 'service_role_key', 'code', 'stdin', 'expected_output',
]);

/** بيمسح أي قيمة ممكن تكون سر أو كود طالب قبل ما تتكتب في اللوج. */
export function redact(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return '[deep]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SECRET_KEYS.has(k.toLowerCase()) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string' && value.length > 500) return `${value.slice(0, 500)}…`;
  return value;
}

function emit(level, event, fields = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...redact(fields),
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event, fields) => emit('info', event, fields),
  warn: (event, fields) => emit('warn', event, fields),
  error: (event, fields) => emit('error', event, fields),
};

/**
 * حدث أمني. بيتسجل دايماً، ولو فيه webhook بيتبعت عليه تنبيه.
 * ممنوع تمرر كود الطالب أو أي سر هنا — الحدث والوصف بس.
 */
export async function securityEvent(event, fields = {}) {
  emit('warn', `security.${event}`, fields);
  const url = config.ALERT_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: `⚠️ ICPC Hub — ${event}`,
        fields: redact(fields),
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    emit('warn', 'security.alert_failed', { event, error: String(err) });
  }
}

export const newRequestId = () => randomUUID();
