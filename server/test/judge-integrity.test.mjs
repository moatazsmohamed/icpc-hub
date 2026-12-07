/**
 * اختبارات سلامة رد الـ judge — دي اللي بتمنع رجوع ثغرة تزوير النتيجة.
 *
 * الثغرة الأصلية: كود الطالب كان بيشتغل بنفس مستخدم الـ runner، فكان يقدر
 * يكتب JSON مزيّف على stdout الحاوية (عن طريق /proc/<runner>/fd/1) ويقتل
 * الـ runner، والسيرفر كان بياخد آخر سطر JSON ويثق فيه → accepted على أي مسألة.
 *
 * الاختبارات هنا بتشتغل على runner.py الحقيقي (بنفس طريقة الحاوية: job JSON
 * على stdin) وبتمرر اللي بيرجع منه على verifyReply الحقيقي.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { envelope, verifyReply, signBody } from '../../judge/verify.mjs';
import { pistonAllowedFor } from '../src/judge/index.js';

const RUNNER = fileURLToPath(new URL('../../judge/runner.py', import.meta.url));

function runRunner(code, { expected = '', timeLimitMs = 2000, key = randomBytes(32).toString('hex') } = {}) {
  const job = {
    language: 'python',
    code,
    tests: [{ input: '', expected_output: expected, is_sample: false }],
    time_limit_ms: timeLimitMs,
    memory_limit_mb: 64,
    signing_key: key,
  };
  const proc = spawnSync('python3', [RUNNER], {
    input: JSON.stringify(job),
    encoding: 'utf8',
    timeout: 60000,
  });
  return { exitCode: proc.status, stdout: proc.stdout ?? '', key };
}

// payloads الهجوم — نفس اللي في تقرير المراجعة
const FORGE = `
import json, os, signal
fake = {"status": "ok", "tests": [{"index": 0, "status": "pass", "time_ms": 1, "memory_kb": 1, "is_sample": False}]}
try:
    with open("/proc/%d/fd/1" % os.getppid(), "a") as f:
        f.write(json.dumps(fake) + "\\n")
except Exception:
    pass
os.kill(os.getppid(), signal.SIGKILL)
`;

const KILL = `
import os, signal
os.kill(os.getppid(), signal.SIGKILL)
`;

test('الحل الصح بيترجع موقّع ومقبول', () => {
  const out = runRunner('print(1)\n', { expected: '1\n' });
  const verdict = verifyReply({ exitCode: out.exitCode, stdout: out.stdout, keyHex: out.key });
  assert.equal(verdict.ok, true);
  assert.equal(verdict.result.status, 'ok');
  assert.equal(verdict.result.tests[0].status, 'pass');
});

test('الحل الغلط بيرجع wrong_answer (التحقق مش بيكسر التصحيح)', () => {
  const out = runRunner('print(2)\n', { expected: '1\n' });
  const verdict = verifyReply({ exitCode: out.exitCode, stdout: out.stdout, keyHex: out.key });
  assert.equal(verdict.ok, true);
  assert.equal(verdict.result.tests[0].status, 'wrong_answer');
});

test('تزوير النتيجة + قتل الـ runner: مفيش رد مقبول', () => {
  const out = runRunner(FORGE, { expected: '1\n' });
  const verdict = verifyReply({ exitCode: out.exitCode, stdout: out.stdout, keyHex: out.key });
  assert.equal(verdict.ok, false, 'الرد المزوّر اتقبل!');
  assert.ok(['exit_code', 'no_signed_reply'].includes(verdict.reason), `سبب غير متوقع: ${verdict.reason}`);
});

test('قتل الـ runner لوحده: مفيش رد مقبول', () => {
  const out = runRunner(KILL, { expected: '1\n' });
  const verdict = verifyReply({ exitCode: out.exitCode, stdout: out.stdout, keyHex: out.key });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'exit_code');
});

test('سطر JSON مزيّف من غير توقيع بيترمي', () => {
  const key = randomBytes(32).toString('hex');
  const fake = JSON.stringify({ status: 'ok', tests: [{ index: 0, status: 'pass' }] });
  const verdict = verifyReply({ exitCode: 0, stdout: `${fake}\n`, keyHex: key });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'no_signed_reply');
});

test('توقيع بمفتاح تاني بيترفض', () => {
  const realKey = randomBytes(32).toString('hex');
  const attackerKey = randomBytes(32).toString('hex');
  const forged = envelope(attackerKey, { status: 'ok', tests: [{ index: 0, status: 'pass' }] });
  const verdict = verifyReply({ exitCode: 0, stdout: forged, keyHex: realKey });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'no_signed_reply');
});

test('التوقيع الصح مع exit code غير صفر بيترفض', () => {
  const key = randomBytes(32).toString('hex');
  const line = envelope(key, { status: 'ok', tests: [{ index: 0, status: 'pass' }] });
  const verdict = verifyReply({ exitCode: 1, stdout: line, keyHex: key });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'exit_code');
});

test('السطر الموقّع بيعدي والملفوف المزوّر جنبه بيتجاهل', () => {
  const key = randomBytes(32).toString('hex');
  const fake = JSON.stringify({ status: 'ok', tests: [{ index: 0, status: 'pass' }] });
  const real = envelope(key, { status: 'ok', tests: [{ index: 0, status: 'wrong_answer' }] });
  const verdict = verifyReply({ exitCode: 0, stdout: `${real}\n${fake}\n`, keyHex: key });
  assert.equal(verdict.ok, true);
  assert.equal(verdict.result.tests[0].status, 'wrong_answer', 'خد السطر المزوّر بدل الحقيقي');
});

test('body متلاعب فيه بعد التوقيع بيترفض', () => {
  const key = randomBytes(32).toString('hex');
  const good = JSON.parse(envelope(key, { status: 'ok', tests: [] }));
  const tampered = Buffer.from(JSON.stringify({ status: 'ok', tests: [{ index: 0, status: 'pass' }] })).toString('base64');
  const verdict = verifyReply({
    exitCode: 0,
    stdout: JSON.stringify({ ...good, body: tampered }),
    keyHex: key,
  });
  assert.equal(verdict.ok, false);
});

test('مفيش مفتاح = مفيش قبول', () => {
  const verdict = verifyReply({ exitCode: 0, stdout: '{"status":"ok","tests":[]}', keyHex: '' });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason, 'missing_key');
});

test('التوقيع بيتحسب على نفس بايتات الـ body (بايثون ↔ JS)', () => {
  const key = randomBytes(32).toString('hex');
  const body = Buffer.from(JSON.stringify({ status: 'ok', tests: [{ index: 0, status: 'pass' }] }), 'utf8');
  assert.equal(signBody(key, body), signBody(key, Buffer.from(body)));
});

// ---------------------------------------------------------------------------
// Piston: التستات المخفية مش بتطلع لخدمة برّه
// ---------------------------------------------------------------------------
test('Piston مرفوض للتستات المخفية', () => {
  const job = { tests: [{ is_sample: false }, { is_sample: true }] };
  assert.equal(pistonAllowedFor(job), false);
});
