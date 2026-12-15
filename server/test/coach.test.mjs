import test from 'node:test';
import assert from 'node:assert/strict';
import { ruleBasedCoach, createCoach } from '../src/lib/coach.js';

const INPUT = {
  verdict: 'wrong_answer',
  testsPassed: 3,
  testsTotal: 10,
  topic: 'DP',
  difficulty: 'Medium',
  language: 'cpp',
};

test('التغذية الحتمية بتشتغل من غير أي مفتاح', async () => {
  const coach = createCoach({});
  const out = await coach.coach(INPUT);
  assert.equal(out.provider, 'rules');
  assert.match(out.why_ar, /نتيجة غلط|حالة حدية/);
  assert.equal(out.topic_to_review, 'DP');
  assert.match(out.next_step_ar, /البرمجة الديناميكية/);
});

test('كل نوع فشل ليه تفسير مختلف', () => {
  const tle = ruleBasedCoach({ ...INPUT, verdict: 'time_limit' });
  const rte = ruleBasedCoach({ ...INPUT, verdict: 'runtime_error' });
  const ce = ruleBasedCoach({ ...INPUT, verdict: 'compile_error' });
  assert.match(tle.why_ar, /بطيء|التعقيد/);
  assert.match(rte.why_ar, /فهرس|قسمة/);
  assert.match(ce.why_ar, /المترجم/);
  assert.notEqual(tle.why_ar, rte.why_ar);
});

test('نسبة النجاح بتغيّر الرسالة', () => {
  const high = ruleBasedCoach({ ...INPUT, testsPassed: 9, testsTotal: 10 });
  const low = ruleBasedCoach({ ...INPUT, testsPassed: 1, testsTotal: 10 });
  assert.match(high.why_ar, /قريبة|حدية/);
  assert.match(low.why_ar, /من بدري|الفكرة نفسها/);
});

test('من غير أعداد تستات مفيش أي كلام عنها', () => {
  const out = ruleBasedCoach({ verdict: 'wrong_answer', topic: 'Greedy' });
  assert.doesNotMatch(out.why_ar, /عدّيت/);
});

test('LLM ناجح: بيستخدم النص بتاعه وبيقول المصدر', async () => {
  const coach = createCoach({
    provider: 'gemini',
    apiKey: 'k',
    fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'شرح من الموديل' }] } }] }) }),
  });
  const out = await coach.coach(INPUT);
  assert.equal(out.provider, 'gemini');
  assert.equal(out.llm_text, 'شرح من الموديل');
  assert.ok(out.why_ar); // القواعد موجودة كضمان
});

test('LLM فشل: بيرجع للقواعد بهدوء', async () => {
  const coach = createCoach({
    provider: 'groq',
    apiKey: 'k',
    fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  });
  const out = await coach.coach(INPUT);
  assert.equal(out.provider, 'rules');
  assert.equal(out.llm_failed, true);
});

test('LLM بيرمي استثناء: مفيش استثناء بيطلع للمستخدم', async () => {
  const coach = createCoach({
    provider: 'groq',
    apiKey: 'k',
    fetchImpl: async () => {
      throw new Error('network');
    },
  });
  const out = await coach.coach(INPUT);
  assert.equal(out.provider, 'rules');
});

test('مفيش أي تسريب لبيانات تستات أو كود حد تاني', async () => {
  const out = await createCoach({}).coach(INPUT);
  const blob = JSON.stringify(out);
  assert.doesNotMatch(blob, /input|output|expected|testcase|hidden|code/i);
  // المفاتيح المسموحة بس
  assert.deepEqual(Object.keys(out).sort(), ['next_step_ar', 'provider', 'topic_to_review', 'why_ar']);
});

test('مفتاح موجود لكن المزوّد rules: مفيش أي نداء شبكة', async () => {
  let called = 0;
  const coach = createCoach({
    provider: 'rules',
    apiKey: 'k',
    fetchImpl: async () => {
      called += 1;
      return { ok: true, json: async () => ({}) };
    },
  });
  await coach.coach(INPUT);
  assert.equal(called, 0);
});
