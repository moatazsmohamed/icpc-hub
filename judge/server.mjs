#!/usr/bin/env node
/**
 * judge/server.mjs — خدمة التصحيح اللي بتشتغل على الـ VPS.
 *
 * ليه خدمة منفصلة عن الـ API؟
 *   اللي بيشغّل docker بيملك صلاحية مكافئة لـ root على الجهاز. عشان كده
 *   السيرفر ده مالوش أي مفتاح Supabase ولا اتصال بالداتابيز — بياخد كود
 *   وتستات ويرجّع نتيجة، وخلاص. لو الـ judge اتاخد، مفيش داتا مستخدمين
 *   موجودة عليه.
 *
 * الحماية:
 *   • تروكن Bearer (مقارنة بوقت ثابت) — لازم يطابق JUDGE_TOKEN
 *   • حد لحجم الطلب (2MB) وعدد التستات (60) وحجم كل تست (256KB)
 *   • تزامن محدود (2) وطابور محدود (20) — أي زيادة بترجع 429
 *   • كل تنفيذ في container جديد بيتشال بعد ما يخلص (--rm)
 *   • إعدادات العزل نفسها اللي في دليل الأمان (شوف dockerArgs)
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { timingSafeEqual, randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 2358);
const HOST = process.env.HOST || '127.0.0.1';
const TOKEN = process.env.JUDGE_TOKEN || '';
const MAX_CONCURRENCY = Number(process.env.MAX_CONCURRENCY || 2);
const MAX_QUEUE = Number(process.env.MAX_QUEUE || 20);
const BODY_LIMIT = 2 * 1024 * 1024;
const DOCKER_BIN = process.env.DOCKER_BIN || 'docker';

const IMAGES = {
  cpp: process.env.IMAGE_CPP || 'icpc-judge-cpp:latest',
  python: process.env.IMAGE_PYTHON || 'icpc-judge-python:latest',
  java: process.env.IMAGE_JAVA || 'icpc-judge-java:latest',
};

const LIMITS = {
  maxCodeBytes: 65536,
  maxTests: 60,
  maxTestBytes: 256 * 1024,
  minTimeMs: 100,
  maxTimeMs: 15000,
  minMemoryMb: 16,
  maxMemoryMb: 1024,
};

if (!TOKEN || TOKEN.length < 16) {
  console.error('JUDGE_TOKEN لازم يكون موجود وطوله 16 حرف على الأقل');
  process.exit(1);
}

const log = (level, event, fields = {}) =>
  console.log(JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }));

function tokenOk(header) {
  const given = String(header || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function validateJob(job) {
  const errors = [];
  if (!job || typeof job !== 'object') return ['job غير صالح'];
  if (!IMAGES[job.language]) errors.push('لغة غير مدعومة');
  if (typeof job.code !== 'string' || !job.code.trim()) errors.push('الكود فاضي');
  else if (Buffer.byteLength(job.code, 'utf8') > LIMITS.maxCodeBytes) errors.push('الكود كبير');
  if (!Array.isArray(job.tests) || job.tests.length === 0) errors.push('مفيش تستات');
  else if (job.tests.length > LIMITS.maxTests) errors.push('عدد التستات كبير');
  else {
    for (const t of job.tests) {
      if (typeof t?.expected_output !== 'string') errors.push('تست بدون expected_output');
      else if (Buffer.byteLength(t.expected_output, 'utf8') > LIMITS.maxTestBytes) errors.push('مخرجات التست كبيرة');
      if (t?.input !== undefined && t.input !== null) {
        if (typeof t.input !== 'string') errors.push('input مش نص');
        else if (Buffer.byteLength(t.input, 'utf8') > LIMITS.maxTestBytes) errors.push('مدخلات التست كبيرة');
      }
    }
  }
  const time = Number(job.time_limit_ms);
  if (!Number.isFinite(time) || time < LIMITS.minTimeMs || time > LIMITS.maxTimeMs) errors.push('time_limit_ms غلط');
  const mem = Number(job.memory_limit_mb);
  if (!Number.isFinite(mem) || mem < LIMITS.minMemoryMb || mem > LIMITS.maxMemoryMb) errors.push('memory_limit_mb غلط');
  return errors;
}

/**
 * إعدادات الحاوية — دي اللي في دليل الأمان بند 2، سطر بسطر.
 * أي تغيير هنا لازم يتوثق في docs/security.md.
 */
function dockerArgs({ name, image, memMb }) {
  const memory = `${memMb + 512}m`; // هامش للكومبايلر فوق حد المسألة
  return [
    'run',
    '--rm',
    '--interactive',
    '--name', name,
    '--network', 'none',                         // مفيش شبكة خالص
    '--memory', memory,
    '--memory-swap', memory,                     // مفيش swap
    '--cpus', '0.5',                             // نص معالج
    '--read-only',                               // نظام ملفات للقراءة فقط
    '--tmpfs', '/tmp:rw,nosuid,nodev,size=128m', // المجلد المؤقت الوحيد
    '--security-opt', 'no-new-privileges',
    '--cap-drop', 'ALL',
    '--user', '65534:65534',                     // nobody
    '--pids-limit', '64',
    '--ulimit', 'nofile=128:128',
    '--ipc', 'none',
    '--env', 'HOME=/tmp',
    '--env', 'TMPDIR=/tmp',
    image,
  ];
}

function runDocker(job) {
  const name = `icpc-judge-${randomUUID().slice(0, 8)}`;
  const image = IMAGES[job.language];
  const tests = job.tests.length;
  const overallTimeout =
    Math.min(20000, Math.max(8000, job.time_limit_ms * 3)) + tests * (job.time_limit_ms + 1500) + 10000;

  return new Promise((resolve) => {
    const child = spawn(DOCKER_BIN, dockerArgs({ name, image, memMb: job.memory_limit_mb }), {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      spawn(DOCKER_BIN, ['kill', name], { stdio: 'ignore' }).on('close', () => {});
    }, overallTimeout);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < 4 * 1024 * 1024) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < 8192) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, status: 500, error: `docker مش متاح: ${err.message}` });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) return resolve({ ok: false, status: 504, error: 'التنفيذ تعدى الوقت المسموح' });

      // آخر سطر JSON في الـ stdout (لو فيه تحذيرات من docker)
      const lines = stdout.trim().split('\n').filter(Boolean);
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
          const parsed = JSON.parse(lines[i]);
          return resolve({ ok: true, result: parsed });
        } catch {
          /* جرّب السطر اللي قبله */
        }
      }
      resolve({
        ok: false,
        status: 500,
        error: `الـ runner مارجّعش JSON (exit ${code})`,
        detail: stderr.slice(0, 500),
      });
    });

    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(job));
  });
}

// ---------------------------------------------------------------------------
// طابور + تزامن
// ---------------------------------------------------------------------------
let running = 0;
const queue = [];

function schedule(job) {
  return new Promise((resolve) => {
    if (running >= MAX_CONCURRENCY && queue.length >= MAX_QUEUE) {
      return resolve({ ok: false, status: 429, error: 'الطابور مليان' });
    }
    queue.push({ job, resolve });
    pump();
  });
}

function pump() {
  while (running < MAX_CONCURRENCY && queue.length) {
    const { job, resolve } = queue.shift();
    running += 1;
    const started = Date.now();
    runDocker(job)
      .then((res) => {
        log(res.ok ? 'info' : 'error', 'judge.run', {
          language: job.language,
          tests: job.tests.length,
          duration_ms: Date.now() - started,
          ok: res.ok,
          status: res.result?.status,
          error: res.error,
        });
        resolve(res);
      })
      .finally(() => {
        running -= 1;
        pump();
      });
  }
}

// ---------------------------------------------------------------------------
// فحص Docker والصور (cached)
// ---------------------------------------------------------------------------
let dockerCache = { at: 0, value: null };
function dockerHealthy() {
  const now = Date.now();
  if (now - dockerCache.at < 30000 && dockerCache.value) return Promise.resolve(dockerCache.value);
  return new Promise((resolve) => {
    const child = spawn(DOCKER_BIN, ['info', '--format', '{{.ServerVersion}}'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c) => (out += c.toString()));
    child.on('error', () => {
      dockerCache = { at: now, value: { ok: false, version: null } };
      resolve(dockerCache.value);
    });
    child.on('close', (code) => {
      dockerCache = { at: now, value: { ok: code === 0, version: code === 0 ? out.trim() : null } };
      resolve(dockerCache.value);
    });
  });
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  const send = (status, body) => {
    const payload = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(payload);
  };

  if (req.method === 'GET' && req.url === '/healthz') {
    return dockerHealthy().then((docker) =>
      send(docker.ok ? 200 : 503, {
        ok: docker.ok,
        docker: docker.ok,
        docker_version: docker.version,
        images: IMAGES,
        queue: { running, waiting: queue.length },
      }),
    );
  }

  if (req.method !== 'POST' || req.url !== '/run') {
    return send(404, { error: 'not found' });
  }

  if (!tokenOk(req.headers.authorization)) {
    log('warn', 'judge.unauthorized', { ip: req.socket.remoteAddress });
    return send(401, { error: 'unauthorized' });
  }

  let body = '';
  let tooLarge = false;
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > BODY_LIMIT) {
      tooLarge = true;
      req.destroy();
    }
  });

  req.on('end', async () => {
    if (tooLarge) return send(413, { error: 'الطلب كبير' });

    let job;
    try {
      job = JSON.parse(body);
    } catch {
      return send(400, { error: 'JSON غير صالح' });
    }

    const errors = validateJob(job);
    if (errors.length) return send(400, { error: 'job غير صالح', details: errors });

    const result = await schedule(job);
    if (!result.ok) return send(result.status, { error: result.error, detail: result.detail });

    const payload = result.result;
    if (payload.status === 'internal_error') {
      return send(500, { error: 'خطأ داخلي في الـ runner', detail: payload.error });
    }
    return send(200, payload);
  });
});

server.listen(PORT, HOST, () => {
  log('info', 'judge.started', { host: HOST, port: PORT, max_concurrency: MAX_CONCURRENCY, images: IMAGES });
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    log('info', 'judge.stopping', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
