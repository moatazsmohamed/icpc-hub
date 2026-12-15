import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, learningPath, nextProblems, prerequisitesOf } from '../src/lib/knowledgeGraph.js';
import { createGraphCache } from '../src/lib/graphStore.js';

const problems = [
  { id: 'p1', slug: 'dp-easy', title: 'DP Easy', topic: 'DP', difficulty: 'Easy', tags: [] },
  { id: 'p2', slug: 'dp-med', title: 'DP Medium', topic: 'DP', difficulty: 'Medium', tags: [] },
  { id: 'p3', slug: 'dp-hard', title: 'DP Hard', topic: 'DP', difficulty: 'Hard', tags: [] },
  { id: 'g1', slug: 'graph-easy', title: 'Graph Easy', topic: 'Graphs', difficulty: 'Easy', tags: [] },
  { id: 'g2', slug: 'graph-med', title: 'Graph Medium', topic: 'Graphs', difficulty: 'Medium', tags: [] },
];
const solves = [
  { userId: 'u1', problemId: 'p1' },
  { userId: 'u2', problemId: 'p1' },
  { userId: 'u1', problemId: 'p2' },
  { userId: 'u2', problemId: 'p2' },
  { userId: 'u3', problemId: 'p2' },
  { userId: 'u3', problemId: 'p3' },
  { userId: 'u1', problemId: 'g1' },
];

test('buildGraph: بيربط الحلول بالمسائل وبيحسب عدد اللي حلوا', () => {
  const g = buildGraph(problems, solves);
  assert.equal(g.problemCount, 5);
  assert.equal(g.solveCount, 7);
  assert.equal(g.nodes.get('p1').solvers.size, 2);
  assert.deepEqual([...g.byTopic.keys()].sort(), ['DP', 'Graphs']);
});

test('nextProblems: بيقدّم المسائل اللي الناس حلوها مع نفس المسألة', () => {
  const g = buildGraph(problems, solves);
  const next = nextProblems(g, 'p1', { limit: 3 });
  assert.equal(next[0].id, 'p2');
  assert.equal(next[0].together, 2);
});

test('nextProblems: مسألة مش موجودة بترجع فاضي مش crash', () => {
  const g = buildGraph(problems, solves);
  assert.deepEqual(nextProblems(g, 'nope'), []);
});

test('nextProblems: بيحدد العدد المطلوب', () => {
  const g = buildGraph(problems, solves);
  assert.ok(nextProblems(g, 'p1', { limit: 1 }).length <= 1);
});

test('prerequisitesOf: أسهل مسائل نفس الموضوع بس', () => {
  const g = buildGraph(problems, solves);
  const pre = prerequisitesOf(g, 'p3', { limit: 3 });
  assert.deepEqual(pre.map((p) => p.id), ['p1', 'p2']);
});

test('learningPath: بيختار أضعف موضوع ويقترح المسألة اللي بعده', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, ['p1', 'p2', 'p3'], { limit: 2 });
  assert.equal(path.weakestTopic, 'Graphs');
  assert.equal(path.strongestTopic, 'DP');
  assert.deepEqual(path.next.map((p) => p.id), ['g1', 'g2']);
});

test('learningPath: طالب لسه مابدأش → كل المواضيع ضعيفة والمسار من الأول', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, [], { limit: 3 });
  assert.equal(path.next.length, 3);
  assert.equal(path.topics.every((t) => t.solvedCount === 0), true);
});

test('learningPath: جراف فاضي → نتيجة فاضية مش crash', () => {
  const path = learningPath(buildGraph([], []), []);
  assert.deepEqual(path.topics, []);
  assert.deepEqual(path.next, []);
  assert.equal(path.weakestTopic, null);
});

test('learningPath: النسبة بتتحسب على عدد مسائل الموضوع مش على الإجمالي', () => {
  const g = buildGraph(problems, solves);
  const path = learningPath(g, ['g1']);
  const graphs = path.topics.find((t) => t.topic === 'Graphs');
  assert.equal(graphs.total, 2);
  assert.equal(graphs.solvedCount, 1);
  assert.equal(graphs.ratio, 0.5);
});

test('graph cache: بيرجّع نفس الجراف جوه الـttl وبينتهي بعده', () => {
  const cache = createGraphCache({ ttlMs: 1000 });
  const g = buildGraph(problems, solves);
  cache.set(g, 0);
  assert.equal(cache.get(500), g);
  assert.equal(cache.get(5000), null);
});
