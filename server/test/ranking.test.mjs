import test from 'node:test';
import assert from 'node:assert/strict';
import { userLeaderboard, teamLeaderboard, pickHandleMatch } from '../src/lib/ranking.js';

test('ترتيب الطلاب: مسائل مختلفة مش عدد تسليمات', () => {
  const submissions = [
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p2', verdict: 'accepted' },
    { user_id: 'c', problem_id: 'p1', verdict: 'wrong_answer' },
  ];
  const board = userLeaderboard(submissions, { totalUsers: 10, userId: 'a' });

  assert.equal(board.total_users, 10);
  assert.equal(board.top[0].user_id, 'b');
  assert.equal(board.top[0].solved, 2);
  assert.equal(board.me.rank, 2);
  assert.equal(board.me.solved, 1);
  assert.equal(board.top.find((row) => row.user_id === 'c'), undefined);
});

test('طالب لسه ماحلش: rank = null', () => {
  const board = userLeaderboard([], { totalUsers: 5, userId: 'x' });
  assert.equal(board.me.rank, null);
  assert.equal(board.me.solved, 0);
});

test('ترتيب الفرق: مسائل مختلفة لكل فريق', () => {
  const teams = [{ id: 't1' }, { id: 't2' }];
  const members = [
    { team_id: 't1', user_id: 'a' },
    { team_id: 't1', user_id: 'b' },
    { team_id: 't2', user_id: 'c' },
  ];
  const submissions = [
    { user_id: 'a', problem_id: 'p1', verdict: 'accepted' },
    { user_id: 'b', problem_id: 'p1', verdict: 'accepted' }, // نفس المسألة = مش بتتعد مرتين
    { user_id: 'b', problem_id: 'p2', verdict: 'accepted' },
    { user_id: 'c', problem_id: 'p1', verdict: 'accepted' },
  ];

  const rank = teamLeaderboard({ submissions, members, teams, teamId: 't2' });
  assert.equal(rank.rank, 2);
  assert.equal(rank.rank_total, 2);
  assert.equal(rank.solved, 1);

  const first = teamLeaderboard({ submissions, members, teams, teamId: 't1' });
  assert.equal(first.rank, 1);
  assert.equal(first.solved, 2);
});

test('فريق من غير تسليمات بيظهر في الترتيب بآخر مركز', () => {
  const rank = teamLeaderboard({
    submissions: [],
    members: [{ team_id: 't1', user_id: 'a' }],
    teams: [{ id: 't1' }, { id: 't2' }],
    teamId: 't2',
  });
  assert.equal(rank.rank_total, 2);
  assert.equal(rank.solved, 0);
});

test('pickHandleMatch: بياخد المطابق بالظبط بس، مش مطابق الـwildcard', () => {
  const rows = [{ id: '1', handle: 'mtz_student1' }, { id: '2', handle: 'Mtz_Student1' }];
  assert.equal(pickHandleMatch(rows, 'mtz_student1')?.id, '1');
  assert.equal(pickHandleMatch(rows, 'MTZ_STUDENT1')?.id, '1');
  // `_` في الطلب مش wildcard: مفيش تطابق بالظبط = null (404)، مش بروفايل حد تاني
  assert.equal(pickHandleMatch(rows, 'mtz_student_'), null);
  assert.equal(pickHandleMatch([], 'x'), null);
  assert.equal(pickHandleMatch(null, 'x'), null);
  assert.equal(pickHandleMatch(rows, ''), null);
});
