/**
 * مسار التعلّم: ترتيب المواضيع من الأضعف، حساب النِسب، ورد ناقص ما يقعش الصفحة.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { normalisePath, percentOf, topicStatus } from './learningPath.js';

test('percentOf بيحسب النسبة ويحمي من القسمة على صفر', () => {
  assert.equal(percentOf(0, 10), 0);
  assert.equal(percentOf(5, 10), 50);
  assert.equal(percentOf(10, 10), 100);
  assert.equal(percentOf(12, 10), 100);
  assert.equal(percentOf(1, 0), 0);
  assert.equal(percentOf('3', '4'), 75);
  assert.equal(percentOf(null, undefined), 0);
});

test('normalisePath بيرتّب المواضيع من الأضعف وبيحسب الإجمالي', () => {
  const path = normalisePath({
    solved: 12,
    total: 496,
    weakestTopic: 'Graphs',
    strongestTopic: 'Math',
    topics: [
      { topic: 'Math', total: 40, solvedCount: 30 },
      { topic: 'DP', total: 50, solvedCount: 10 },
      { topic: 'Graphs', total: 20, solvedCount: 0 },
    ],
    next: [{ id: 'p1', slug: 'p1', title: 'مسألة', difficulty: 'Medium', topic: 'Graphs' }],
  });

  assert.deepEqual(path.topics.map((t) => t.topic), ['Graphs', 'DP', 'Math']);
  assert.equal(path.topics[0].percent, 0);
  assert.equal(path.topics[1].percent, 20);
  assert.equal(path.topics[2].percent, 75);
  assert.equal(path.percent, 2);
  assert.equal(path.weakestTopic, 'Graphs');
  assert.equal(path.strongestTopic, 'Math');
  assert.equal(path.next.length, 1);
});

test('normalisePath بيستحمل رد ناقص أو فاضي', () => {
  for (const bad of [null, undefined, {}, { topics: null }, { topics: [null, {}, { topic: '  ' }] }]) {
    const path = normalisePath(bad);
    assert.equal(path.solved, 0);
    assert.equal(path.total, 0);
    assert.equal(path.percent, 0);
    assert.deepEqual(path.topics, []);
    assert.deepEqual(path.next, []);
    assert.equal(path.weakestTopic, null);
    assert.equal(path.strongestTopic, null);
  }
});

test('normalisePath بيرشّ المسائل اللي من غير عنوان أو slug', () => {
  const path = normalisePath({ next: [{ id: 'x' }, { slug: 'ok', title: 'تمام' }, null] });
  assert.deepEqual(path.next.map((p) => p.slug), ['ok']);
});

test('topicStatus بيفرّق بين لسه وبدأ وخلص', () => {
  assert.equal(topicStatus({ total: 0, solved: 0 }), 'empty');
  assert.equal(topicStatus({ total: 10, solved: 0 }), 'empty');
  assert.equal(topicStatus({ total: 10, solved: 3 }), 'started');
  assert.equal(topicStatus({ total: 10, solved: 10 }), 'done');
  assert.equal(topicStatus(null), 'empty');
});
