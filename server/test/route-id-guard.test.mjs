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
