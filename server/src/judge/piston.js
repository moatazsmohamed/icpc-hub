/**
 * Piston — محرك التصحيح الاحتياطي.
 *
 * ليه fallback؟ لو الـ VPS وقع أو Docker مش متاح، المنصة تفضل بتصحح بدل ما
 * تقف. بس لازم نكون واضحين في الفرق:
 *
 *   Docker على VPS (الأساسي): إحنا اللي بنتحكم في العزل — network none،
 *   read-only، cap-drop=ALL، مستخدم غير root. وده اللي بيتقيّم في جائزة الأمان.
 *
 *   Piston العام (emkc.org): خدمة مجانية بدون مفتاح، العزل بتاعها هي مسؤولة
 *   عنه مش إحنا، وفيه rate limit (حوالي 5 طلبات/ثانية لكل IP)، ومفيش أي ضمان
 *   على إن التستات مش بتتخزن عندهم. عشان كده هو fallback للديمو، ومش
 *   المفروض يبقى الأساسي وقت التحكيم.
 */
import { config } from '../config.js';
import { LANGUAGES, assertLanguage } from './languages.js';
import { outputsMatch, firstDifference } from './verdict.js';

let runtimeCache = null;
let runtimeCacheAt = 0;
const RUNTIME_TTL_MS = 10 * 60 * 1000;

async function pickRuntime(language) {
  const meta = LANGUAGES[language];
  const now = Date.now();
  if (!runtimeCache || now - runtimeCacheAt > RUNTIME_TTL_MS) {
    const res = await fetch(`${config.PISTON_URL}/runtimes`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`piston runtimes ${res.status}`);
    runtimeCache = await res.json();
    runtimeCacheAt = now;
  }
  const candidates = runtimeCache.filter((r) => r.language === meta.piston.language);
  if (!candidates.length) throw new Error(`piston مش بيدعم ${language}`);
  return candidates.sort((a, b) =>
    String(b.version).localeCompare(String(a.version), undefined, { numeric: true }),
  )[0];
}

async function executeOnce({ language, version, fileName, code, stdin, timeLimitMs, memoryLimitMb }) {
  const res = await fetch(`${config.PISTON_URL}/execute`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      language,
      version,
      files: [{ name: fileName, content: code }],
      stdin,
      compile_timeout: Math.min(10000, timeLimitMs * 3),
      run_timeout: timeLimitMs,
      memory_limit: memoryLimitMb * 1024 * 1024,
    }),
    signal: AbortSignal.timeout(config.PISTON_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`piston execute ${res.status}`);
  return res.json();
}

export async function runOnPiston(job) {
  const meta = assertLanguage(job.language);
  const runtime = await pickRuntime(job.language);
  const tests = [];

  for (const [index, test] of job.tests.entries()) {
    const started = Date.now();
    let data;
    try {
      data = await executeOnce({
        language: runtime.language,
        version: runtime.version,
        fileName: meta.fileName,
        code: job.code,
        stdin: test.input ?? '',
        timeLimitMs: job.time_limit_ms,
        memoryLimitMb: job.memory_limit_mb,
      });
    } catch {
      tests.push({ index, status: 'internal_error', time_ms: null, memory_kb: null, is_sample: Boolean(test.is_sample) });
      break;
    }

    const compile = data.compile ?? {};
    if (compile.code !== 0 && compile.code !== null && compile.code !== undefined && compile.stderr) {
      return {
        backend: 'piston',
        status: 'compilation_error',
        compile_output: String(compile.stderr).slice(0, 4000),
        tests: [],
      };
    }

    const run = data.run ?? {};
    const timeMs = run.wall_time ?? Date.now() - started;
    const memoryKb = run.memory ? Math.round(run.memory / 1024) : null;

    let status = 'pass';
    if (run.signal === 'SIGKILL' || run.signal === 'SIGXCPU') status = 'time_limit';
    else if (run.code !== 0) status = 'runtime_error';
    else if (!outputsMatch(run.stdout, test.expected_output)) status = 'wrong_answer';

    const entry = { index, status, time_ms: timeMs, memory_kb: memoryKb, is_sample: Boolean(test.is_sample) };
    if (test.is_sample && status !== 'pass') {
      entry.actual_preview = String(run.stdout ?? '').slice(0, 300);
      entry.expected_preview = String(test.expected_output ?? '').slice(0, 300);
      entry.diff_index = firstDifference(run.stdout, test.expected_output)?.index ?? null;
    }
    tests.push(entry);

    // أول فشل بيوقف — مش بنحرق باقي التستات على الفاضي
    if (status !== 'pass') break;
  }

  return { backend: 'piston', status: 'ok', tests };
}
