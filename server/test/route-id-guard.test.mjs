/**
 * حارس ثابت (static guard) على مسارات الـ API.
 *
 * العيب الأصلي: `GET /api/duels/demo-duel` كان بيوصل لـ Postgres، اللي بيرفض
 * النص في عمود uuid (22P02)، والـ error handler بيرجّعه 500. الاختبار ده بيمنع
 * رجوع النمط في أي مسار جديد: أي `req.params.id` لازم يعدي على `checkId`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROUTES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'routes');
const ROUTE_FILES = readdirSync(ROUTES_DIR).filter((f) => f.endsWith('.js'));

// استثناء واحد مقصود: teamContestFor بتفحص المعرّف بنفسها وترجّع 404.
const GUARDED_ELSEWHERE = /teamContestFor\(\s*req\.user,\s*req\.params\.id/;

function offendersFor(pattern) {
  const offenders = [];
  for (const file of ROUTE_FILES) {
    const lines = readFileSync(join(ROUTES_DIR, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!line.includes(pattern)) return;
      if (line.includes(`checkId(${pattern}`)) return;
      if (GUARDED_ELSEWHERE.test(line)) return;
      offenders.push(`${file}:${i + 1}  ${line.trim()}`);
    });
  }
  return offenders;
}

test('كل req.params.id بيترفض قبل الداتابيز لو مش UUID', () => {
  const offenders = offendersFor('req.params.id');
  assert.deepEqual(offenders, [], `مسارات بتوصل المعرّف للداتابيز من غير فحص:\n${offenders.join('\n')}`);
});

test('كل req.params.problemId كمان', () => {
  const offenders = offendersFor('req.params.problemId');
  assert.deepEqual(offenders, [], `مسارات بتوصل معرّف المسألة للداتابيز من غير فحص:\n${offenders.join('\n')}`);
});

test('الفحص بيشوف الملفات فعلًا (مش بيمشي على لستة فاضية)', () => {
  assert.ok(ROUTE_FILES.length >= 10, `عدد ملفات المسارات قليل: ${ROUTE_FILES.length}`);
  const withIds = ROUTE_FILES.filter((f) => readFileSync(join(ROUTES_DIR, f), 'utf8').includes('req.params.id'));
  assert.ok(withIds.length >= 3, `مفيش ملفات فيها req.params.id: ${withIds.join(', ')}`);
});

test('معرّف جاي من الـquery بيتفحص قبل ما يوصل للداتابيز', () => {
  const offenders = [];
  for (const file of ROUTE_FILES) {
    const lines = readFileSync(join(ROUTES_DIR, file), 'utf8').split('\n');
    const fromQuery = new Set();
    for (const line of lines) {
      const m = line.match(/const\s+(\w+)\s*=\s*.*req\.query\./);
      if (m) fromQuery.add(m[1]);
    }
    lines.forEach((line, i) => {
      const m = line.match(/\.eq\(\s*'([a-z_]*id)'\s*,\s*(\w+)\s*\)/);
      if (!m) return;
      if (!fromQuery.has(m[2])) return;
      offenders.push(`${file}:${i + 1}  ${line.trim()}`);
    });
  }
  assert.deepEqual(
    offenders,
    [],
    `query param بيوصل لعمود id من غير فحص:\n${offenders.join('\n')}`,
  );
});

test('المعرّفات اللي بتيجي من الـquery في reviews وteams بتعدي على checkId', () => {
  const reviews = readFileSync(join(ROUTES_DIR, 'reviews.js'), 'utf8');
  const teams = readFileSync(join(ROUTES_DIR, 'teams.js'), 'utf8');
  assert.match(reviews, /checkId\(rawSubmissionId, 'معرّف التسليم'\)/);
  assert.match(teams, /checkId\(rawContestId, 'معرّف المسابقة'\)/);
});
