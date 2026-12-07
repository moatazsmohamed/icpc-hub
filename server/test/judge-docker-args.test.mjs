/**
 * اختبار وحدة لأعلام `docker run` بتاعة الـ judge.
 *
 * مش محتاج Docker على الجهاز: بنفحص المصفوفة اللي بتتبني، وده اللي بيتنفذ
 * فعلًا على الـ VPS. الهدف: أي محاولة ترجّع الحاوية لـ root أو تفتح
 * capability زيادة تفشل هنا.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { dockerArgs, DEFAULT_RUN_AS } from '../../judge/dockerArgs.mjs';

const args = dockerArgs({ name: 'icpc-judge-abcd1234', image: 'icpc-judge-cpp:latest', memMb: 256 });
const valueOf = (flag) => args[args.indexOf(flag) + 1];
const countOf = (flag) => args.filter((a) => a === flag).length;

test('الحاوية بتشتغل بمستخدم غير root', () => {
  assert.equal(countOf('--user'), 1, 'لازم --user يتحط مرة واحدة');
  const user = valueOf('--user');
  assert.equal(user, DEFAULT_RUN_AS);
  const [uid, gid] = user.split(':');
  assert.notEqual(uid, '0', 'uid 0 = root، ممنوع');
  assert.equal(uid, '65534');
  assert.equal(gid, '65534');
});

test('مفيش أي capability مضافة، والكابابيليتي كلها مقفولة', () => {
  assert.equal(countOf('--cap-add'), 0, 'مفيش --cap-add مسموح بعد ما الحاوية بقت غير root');
  assert.equal(countOf('--cap-drop'), 1);
  assert.equal(valueOf('--cap-drop'), 'ALL');
  assert.equal(args.includes('--privileged'), false);
});

test('العزل الأساسي موجود سطر بسطر', () => {
  assert.equal(valueOf('--network'), 'none');
  assert.equal(args.includes('--read-only'), true);
  assert.equal(valueOf('--tmpfs'), '/tmp:rw,nosuid,nodev,size=128m');
  assert.equal(valueOf('--security-opt'), 'no-new-privileges');
  assert.equal(valueOf('--ipc'), 'none');
  assert.equal(valueOf('--pids-limit'), '64');
  assert.equal(valueOf('--ulimit'), 'nofile=128:128');
});

test('حدود الموارد: ذاكرة بهامش الكومبايلر، ومفيش swap', () => {
  assert.equal(valueOf('--memory'), '768m');
  assert.equal(valueOf('--memory-swap'), valueOf('--memory'));
  assert.equal(valueOf('--cpus'), '0.5');
});

test('كل حاوية بتتشال بعد التسليم والصورة هي آخر وسيط', () => {
  assert.equal(args.includes('--rm'), true);
  assert.equal(valueOf('--name'), 'icpc-judge-abcd1234');
  assert.equal(args.at(-1), 'icpc-judge-cpp:latest');
  assert.equal(args[0], 'run');
});

test('مستخدم التشغيل قابل للتغيير من JUDGE_RUN_AS', () => {
  const custom = dockerArgs({
    name: 'icpc-judge-x',
    image: 'icpc-judge-python:latest',
    memMb: 64,
    runAs: '1000:1000',
  });
  assert.equal(custom[custom.indexOf('--user') + 1], '1000:1000');
  assert.equal(custom[custom.indexOf('--memory') + 1], '576m');
});
