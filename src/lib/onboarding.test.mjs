import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVELS,
  STEPS,
  START_LEVEL_KEY,
  firstTip,
  saveLevel,
  savedLevel,
  starterPicks,
} from './onboarding.js';

/**
 * صفحة البداية — القواعد اللي لازم تفضل ثابتة:
 *   ثلاث مستويات، اختيار 3 مسائل من مستوى الطالب نفسه، نتيجة ثابتة بين الزيارات،
 *   والمستوى المختار بيتخزن على الجهاز من غير ما الصفحة تقع لو التخزين مقفول.
 */

function fakeStorage(initial) {
  const store = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    dump: () => Object.fromEntries(store),
  };
}

const problems = [
  { id: 'a', slug: 'zebra', title: 'Z', topic: 'Arrays', difficulty: 'Easy' },
  { id: 'b', slug: 'alpha', title: 'A', topic: 'Arrays', difficulty: 'Easy' },
  { id: 'c', slug: 'mike', title: 'M', topic: 'Strings', difficulty: 'Easy' },
  { id: 'd', slug: 'kilo', title: 'K', topic: 'Graphs', difficulty: 'Easy' },
  { id: 'e', slug: 'hot', title: 'H', topic: 'Graphs', difficulty: 'Hard' },
  { id: 'f', slug: 'mid', title: 'Mid', topic: 'DP', difficulty: 'Medium' },
];

test('الثلاث مستويات موجودة وبصعوبات مختلفة', () => {
  assert.equal(LEVELS.length, 3);
  assert.deepEqual(
    LEVELS.map((level) => level.difficulty),
    ['Easy', 'Medium', 'Hard'],
  );
  assert.equal(new Set(LEVELS.map((level) => level.key)).size, 3);
  for (const level of LEVELS) {
    assert.ok(level.label.length > 0);
    assert.ok(level.blurb.length > 20);
  }
});

test('خطوات الشرح ثلاث خطوات لكل واحدة عنوان وشرح', () => {
  assert.equal(STEPS.length, 3);
  for (const step of STEPS) {
    assert.ok(step.title.length > 0);
    assert.ok(step.body.length > 20);
  }
});

test('النصيحة الأولى مختلفة لكل مستوى وغير فاضية', () => {
  const tips = LEVELS.map((level) => firstTip(level.key));
  for (const tip of tips) assert.ok(tip.length > 20);
  assert.equal(new Set(tips).size, 3);
  assert.ok(firstTip('مش-موجود').length > 20);
});

test('اختيار المسائل بيجيب 3 من نفس المستوى', () => {
  const picks = starterPicks(problems, 'beginner', 3);
  assert.equal(picks.length, 3);
  for (const pick of picks) assert.equal(pick.difficulty, 'Easy');
});

test('الاختيار بيفضّل مواضيع مختلفة قبل ما يكرر موضوع', () => {
  const picks = starterPicks(problems, 'beginner', 3);
  const topics = picks.map((pick) => pick.topic);
  assert.equal(new Set(topics).size, 3);
});

test('الاختيار ثابت مهما كان ترتيب المسائل الداخل', () => {
  const forward = starterPicks(problems, 'beginner', 3).map((pick) => pick.slug);
  const backward = starterPicks([...problems].reverse(), 'beginner', 3).map((pick) => pick.slug);
  assert.deepEqual(forward, backward);
});

test('لو المسائل أقل من 3 بيرجع اللي موجود', () => {
  const picks = starterPicks(problems.filter((p) => p.difficulty === 'Hard'), 'advanced', 3);
  assert.equal(picks.length, 1);
  assert.equal(picks[0].slug, 'hot');
});

test('مفيش مسائل من المستوى؟ بيرجع قائمة فاضية بدل ما يقع', () => {
  assert.deepEqual(starterPicks(problems, 'advanced', 3).map((p) => p.slug), ['hot']);
  assert.deepEqual(starterPicks([], 'beginner', 3), []);
  assert.deepEqual(starterPicks(null, 'beginner', 3), []);
});

test('المستوى بيتخزن وبيتقرأ تاني', () => {
  const storage = fakeStorage();
  assert.equal(savedLevel(storage), null);
  saveLevel(storage, 'intermediate');
  assert.equal(savedLevel(storage), 'intermediate');
  assert.equal(storage.dump()[START_LEVEL_KEY], 'intermediate');
});

test('قيمة مستوى غلط في التخزين بتتجاهل', () => {
  const storage = fakeStorage({ [START_LEVEL_KEY]: 'خبير' });
  assert.equal(savedLevel(storage), null);
  saveLevel(storage, 'خبير');
  assert.equal(storage.dump()[START_LEVEL_KEY], 'خبير');
  assert.equal(savedLevel(storage), null);
});

test('التخزين المقفول مش بيوقع الصفحة', () => {
  const broken = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };
  assert.equal(savedLevel(broken), null);
  assert.doesNotThrow(() => saveLevel(broken, 'advanced'));
  assert.equal(savedLevel(undefined), null);
  assert.doesNotThrow(() => saveLevel(undefined, 'advanced'));
});
