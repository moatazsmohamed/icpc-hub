/**
 * عميل الـ judge service اللي شغال على الـ VPS (Docker sandbox).
 *
 * ليه service منفصل؟ عشان السيرفر اللي بيمسك مفتاح Docker (وده مكافئ لصلاحية
 * root على الجهاز) ما يكونش هو نفسه السيرفر اللي ماسك مفتاح Supabase.
 * الـ API بيبعت للـ judge {كود + تستات} بتروكن، وبياخد نتيجة. خلاص.
 */
import { config } from '../config.js';
import { assertLanguage } from './languages.js';

const AUTH = () => ({ authorization: `Bearer ${config.JUDGE_SERVICE_TOKEN}` });

export async function judgeServiceHealthy() {
  try {
    const res = await fetch(`${config.JUDGE_SERVICE_URL}/healthz`, {
      headers: AUTH(),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.docker === true;
  } catch {
    return false;
  }
}

export async function runOnJudgeService(job) {
  assertLanguage(job.language);
  const res = await fetch(`${config.JUDGE_SERVICE_URL}/run`, {
    method: 'POST',
    headers: { ...AUTH(), 'content-type': 'application/json' },
    body: JSON.stringify({
      language: job.language,
      code: job.code,
      tests: job.tests.map((t) => ({
        input: t.input ?? '',
        expected_output: t.expected_output,
        is_sample: Boolean(t.is_sample),
      })),
      time_limit_ms: job.time_limit_ms,
      memory_limit_mb: job.memory_limit_mb,
    }),
    signal: AbortSignal.timeout(config.JUDGE_TIMEOUT_MS),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('judge service رفض التوكن');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`judge service ${res.status}: ${text.slice(0, 200)}`);
    // بنمرر كود الـ judge service (مثلًا judge_integrity) عشان الـ worker
    // يسجّل حدث أمني بدل ما يعتبره عطل عادي.
    try {
      err.code = JSON.parse(text)?.code ?? `judge_http_${res.status}`;
    } catch {
      err.code = `judge_http_${res.status}`;
    }
    throw err;
  }

  const body = await res.json();
  return { backend: 'docker', ...body };
}
