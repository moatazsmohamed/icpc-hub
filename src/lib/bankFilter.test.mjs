import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL,
  activeFilterCount,
  clearFilters,
  countStatuses,
  countsBy,
  filterProblems,
  matchesFilters,
  readFilters,
  sortProblems,
  writeFilters,
} from './bankFilter.js';

/**
 * فلترة البنك — القواعد: الفلاتر بتتجمع، البحث بيغطي العربي والإنجليزي
 * والتاجات، الترتيب بعد الفلترة، والرابط بيحمل نفس الفلاتر.
 */

const items = [
  { slug: 'a', title: 'جمع نصين', en: 'add-strings', topic: 'Strings', difficulty: 'Easy', tags: ['strings', 'two pointers'], solveRate: 40, solved: true },
  { slug: 'b', title: 'أكبر عدد تدريبات', en: 'max-events', topic: 'Greedy', difficulty: 'Easy', tags: ['greedy'], solveRate: 70, solved: false },
  { slug: 'c', title: 'أقل سعر للكابل', en: 'min-cost', topic: 'Graphs', difficulty: 'Hard', tags: ['graphs', 'mst'], solveRate: 20, solved: false },
  { slug: 'd', title: 'حقيبة DP', en: 'knapsack', topic: 'DP', difficulty: 'Medium', tags: ['dp'], solveRate: 55, solved: true },
];

test('بدون فلاتر بيرجع كل المسائل', () => {
  assert.equal(filterProblems(items, {}).length, 4);
  assert.equal(filterProblems(items, { topic: ALL, difficulty: ALL, status: 'all', query: '' }).length, 4);
});

test('فلتر الموضوع والمستوى بيتجمعوا', () => {
  assert.deepEqual(filterProblems(items, { topic: 'Greedy' }).map((p) => p.slug), ['b']);
  assert.deepEqual(filterProblems(items, { difficulty: 'Easy' }).map((p) => p.slug), ['a', 'b']);
  assert.deepEqual(filterProblems(items, { topic: 'Easy', difficulty: 'Easy' }).map((p) => p.slug), []);
});

test('فلتر الحل بيشتغل في الاتجاهين', () => {
  assert.deepEqual(filterProblems(items, { status: 'solved' }).map((p) => p.slug), ['a', 'd']);
  assert.deepEqual(filterProblems(items, { status: 'unsolved' }).map((p) => p.slug), ['b', 'c']);
});

test('البحث بيغطي العربي والإنجليزي والتاجات وحروف كبيرة وصغيرة', () => {
  assert.deepEqual(filterProblems(items, { query: 'نصين' }).map((p) => p.slug), ['a']);
  assert.deepEqual(filterProblems(items, { query: 'KNAPSACK' }).map((p) => p.slug), ['d']);
  assert.deepEqual(filterProblems(items, { query: 'two pointers' }).map((p) => p.slug), ['a']);
  assert.deepEqual(filterProblems(items, { query: '  mst ' }).map((p) => p.slug), ['c']);
  assert.equal(filterProblems(items, { query: 'مش-موجود' }).length, 0);
});

test('الترتيب بيتطبق بعد الفلترة', () => {
  assert.deepEqual(filterProblems(items, { sort: 'rate' }).map((p) => p.slug), ['b', 'd', 'a', 'c']);
  assert.deepEqual(filterProblems(items, { sort: 'rate-asc' }).map((p) => p.slug), ['c', 'a', 'd', 'b']);
  assert.deepEqual(filterProblems(items, { sort: 'hard', status: 'unsolved' }).map((p) => p.slug), ['c', 'b']);
  assert.deepEqual(sortProblems(items, 'مش-موجود').map((p) => p.slug), ['a', 'b', 'c', 'd']);
});

test('الفلترة مش بتعدل القائمة الأصلية', () => {
  const before = items.map((p) => p.slug);
  filterProblems(items, { sort: 'rate' });
  assert.deepEqual(items.map((p) => p.slug), before);
});

test('العدّادات لكل موضوع ومستوى وحالة', () => {
  assert.deepEqual(countsBy(items, 'difficulty'), { Easy: 2, Hard: 1, Medium: 1 });
  assert.deepEqual(countStatuses(items), { all: 4, solved: 2, unsolved: 2 });
  assert.deepEqual(countStatuses([]), { all: 0, solved: 0, unsolved: 0 });
});

test('عدد الفلاتر الشغالة', () => {
  assert.equal(activeFilterCount(clearFilters()), 0);
  assert.equal(activeFilterCount({ topic: 'DP', difficulty: ALL, status: 'all', query: '  ' }), 1);
  assert.equal(activeFilterCount({ topic: 'DP', difficulty: 'Medium', status: 'solved', query: 'knap' }), 4);
});

test('الفلاتر بتتقرأ وتتكتب في الرابط بنفس الشكل', () => {
  const filters = { topic: 'Graphs', difficulty: 'Hard', status: 'unsolved', query: 'كابل', sort: 'rate' };
  const params = writeFilters(filters);
  assert.deepEqual(params, { topic: 'Graphs', level: 'Hard', status: 'unsolved', q: 'كابل', sort: 'rate' });
  assert.deepEqual(readFilters(params), filters);
});

test('الرابط الفاضي بيرجع الفلاتر الافتراضية', () => {
  assert.deepEqual(readFilters(null), clearFilters());
  assert.deepEqual(readFilters(new URLSearchParams('')), clearFilters());
  assert.deepEqual(readFilters(new URLSearchParams('status=خربان&sort=xx')), clearFilters());
});

test('matchesFilters بترفض العناصر الفاضية بدل ما تقع', () => {
  assert.equal(matchesFilters(null, {}), false);
  assert.equal(matchesFilters(undefined, { topic: 'DP' }), false);
});
