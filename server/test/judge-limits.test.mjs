/**
 * اختبارات حدود اللغة واختيار نسخة اللغة على Judge0.
 *
 * اللي بيتقفل هنا:
 *   • حل صح بـPython أو Java كان بياخد TLE/MLE لأن المسألة معايرة على C++
 *     — الحدود بقت بتتعاير لكل لغة في مكان واحد.
 *   • Judge0 العام بيضيف نسخ لغات جديدة من غير إعلان، فكان ممكن نفس الحل
 *     ياخد حكم مختلف بعد تحديث عندهم — بقى فيه تثبيت نسخة مع رجوع لأحدث نسخة
 *     لو المثبتة اتشالت.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_MEMORY_MB, MAX_TIME_MS, effectiveLimits } from '../src/judge/limits.js';
import { chooseLanguageId } from '../src/judge/judge0.js';
import { LANGUAGES } from '../src/judge/languages.js';

test('C++ بتاخد حد المسألة زي ما هو', () => {
  const out = effectiveLimits({ language: 'cpp', time_limit_ms: 2000, memory_limit_mb: 256 });
  assert.equal(out.time_limit_ms, 2000);
  assert.equal(out.memory_limit_mb, 256);
  assert.equal(out.applied.time_multiplier, 1);
});

test('Python بتاخد ٣ أضعاف الوقت (المسألة معايرة على C++)', () => {
  const out = effectiveLimits({ language: 'python', time_limit_ms: 2000, memory_limit_mb: 256 });
  assert.equal(out.time_limit_ms, 6000);
  assert.equal(out.applied.base_time_ms, 2000);
  assert.equal(out.applied.time_multiplier, 3);
});

test('Java بتاخد ضعف الوقت وأرضية ذاكرة 512 ميجا للـJVM', () => {
  const out = effectiveLimits({ language: 'java', time_limit_ms: 1000, memory_limit_mb: 128 });
  assert.equal(out.time_limit_ms, 2000);
  assert.equal(out.memory_limit_mb, 512);
});

test('أرضية الذاكرة مابتقللش ذاكرة المسألة لو كانت أكبر', () => {
  const out = effectiveLimits({ language: 'java', time_limit_ms: 2000, memory_limit_mb: 768 });
  assert.equal(out.memory_limit_mb, 768);
});

test('الحدود مابتتعداش سقف المنصة', () => {
  const time = effectiveLimits({ language: 'python', time_limit_ms: 15000, memory_limit_mb: 256 });
  assert.equal(time.time_limit_ms, MAX_TIME_MS);

  const memory = effectiveLimits({ language: 'java', time_limit_ms: 2000, memory_limit_mb: 4000 });
  assert.equal(memory.memory_limit_mb, MAX_MEMORY_MB);
});

test('قيم ناقصة أو غريبة بترجع للافتراضي بدل ما تتكسر', () => {
  const out = effectiveLimits({ language: 'cpp' });
  assert.equal(out.time_limit_ms, 2000);
  assert.equal(out.memory_limit_mb, 256);

  const weird = effectiveLimits({ language: 'cpp', time_limit_ms: 0, memory_limit_mb: 0 });
  assert.equal(weird.time_limit_ms, 2000);
  assert.equal(weird.memory_limit_mb, 256);

  // لغة مش في الجدول = من غير مضاعف، مش خطأ
  const unknown = effectiveLimits({ language: 'rust', time_limit_ms: 2000, memory_limit_mb: 256 });
  assert.equal(unknown.time_limit_ms, 2000);
  assert.equal(unknown.applied.time_multiplier, 1);
});

test('كل لغة مدعومة عندها قواعد حدود ونسخة مثبتة', () => {
  for (const [code, meta] of Object.entries(LANGUAGES)) {
    const out = effectiveLimits({ language: code, time_limit_ms: 2000, memory_limit_mb: 256 });
    assert.ok(out.time_limit_ms >= 2000, `${code}: الحد أقل من حد المسألة`);
    assert.ok(meta.judge0?.pin, `${code}: مفيش نسخة مثبتة`);
    assert.ok(meta.judge0?.namePattern, `${code}: مفيش نمط اسم`);
  }
});

const LIST = [
  { id: 52, name: 'C++ (GCC 7.4.0)' },
  { id: 105, name: 'C++ (GCC 14.1.0)' },
  { id: 92, name: 'Python (3.11.2)' },
  { id: 109, name: 'Python (3.13.2)' },
  { id: 113, name: 'Python (3.14.0)' },
  { id: 62, name: 'Java (OpenJDK 13.0.1)' },
  { id: 91, name: 'Java (JDK 17.0.6)' },
  { id: 63, name: 'JavaScript (Node.js 12.14.0)' },
];

test('chooseLanguageId بيختار النسخة المثبتة، مش أحدث نسخة', () => {
  assert.equal(chooseLanguageId(LIST, LANGUAGES.python), 109, 'Python 3.13.2 هي المثبتة');
  assert.equal(chooseLanguageId(LIST, LANGUAGES.cpp), 105);
  assert.equal(chooseLanguageId(LIST, LANGUAGES.java), 91);
});

test('لو النسخة المثبتة اتشالت من الخدمة، بيرجع لأحدث نسخة', () => {
  const withoutPin = LIST.filter((entry) => entry.name !== 'Python (3.13.2)');
  assert.equal(chooseLanguageId(withoutPin, LANGUAGES.python), 113);
});

test('لغة مش موجودة خالص = null (يتحول لخطأ تصحيح واضح)', () => {
  const onlyJs = [{ id: 63, name: 'JavaScript (Node.js 12.14.0)' }];
  assert.equal(chooseLanguageId(onlyJs, LANGUAGES.java), null);
  assert.equal(chooseLanguageId([], LANGUAGES.cpp), null);
  assert.equal(chooseLanguageId(null, LANGUAGES.cpp), null);
});
