import test from 'node:test';
import assert from 'node:assert/strict';
import { contestForProblem, problemLinkInContest, resolveSubmissionContest } from './contestContext.js';

const detail = {
  contest: { id: 'c-1', slug: 'demo-round', name: 'جولة' },
  problems: [
    { id: 'p-1', code: 'A', slug: 'a-plus-b' },
    { id: 'p-2', code: 'B', slug: 'knapsack' },
  ],
};

test('a problem inside the contest carries its contest id', () => {
  assert.deepEqual(contestForProblem(detail, 'p-2'), { id: 'c-1', slug: 'demo-round', name: 'جولة' });
});

test('a problem outside the contest gets no contest id', () => {
  assert.equal(contestForProblem(detail, 'p-9'), null);
});

test('no contest detail means no contest id', () => {
  assert.equal(contestForProblem(null, 'p-1'), null);
  assert.equal(contestForProblem({ contest: null, problems: [] }, 'p-1'), null);
});

test('problem links keep the contest only when there is one', () => {
  assert.equal(problemLinkInContest('a-plus-b', 'demo-round'), '/problem/a-plus-b?contest=demo-round');
  assert.equal(problemLinkInContest('a-plus-b', null), '/problem/a-plus-b');
  assert.equal(problemLinkInContest(null, 'demo-round'), null);
});

test('practice submissions are still allowed without a contest query', () => {
  assert.deepEqual(resolveSubmissionContest(null, null, 'p-1'), { ready: true, contest: null });
});

test('only a matching contest and problem can submit from a contest URL', () => {
  assert.deepEqual(resolveSubmissionContest('demo-round', detail, 'p-1'), {
    ready: true,
    contest: { id: 'c-1', slug: 'demo-round', name: 'جولة' },
  });
  for (const [slug, data, problem] of [
    ['demo-round', null, 'p-1'],
    ['another-round', detail, 'p-1'],
    ['demo-round', detail, 'p-9'],
    ['', detail, 'p-1'],
  ]) {
    assert.deepEqual(resolveSubmissionContest(slug, data, problem), { ready: false, contest: null });
  }
});
