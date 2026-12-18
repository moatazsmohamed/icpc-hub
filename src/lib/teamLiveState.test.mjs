import test from 'node:test';
import assert from 'node:assert/strict';

import { teamLiveState } from './teamLiveState.js';

test('فشل طلب الفريق مش «مش في فريق»', () => {
  assert.equal(teamLiveState({ teamError: new Error('boom') }), 'team-failed');
  assert.equal(teamLiveState({ team: null, teamError: null }), 'no-team');
  assert.equal(teamLiveState({}), 'no-team');
});

test('فشل لوحة الفريق بيقول فشل مش فراغ', () => {
  const team = { id: 't1' };
  assert.equal(teamLiveState({ team, boardError: new Error('boom') }), 'board-failed');
  assert.equal(teamLiveState({ team }), 'idle', 'في فريق بس مفيش مسابقة مختارة');
  assert.equal(teamLiveState({ team, board: { members: [] } }), 'ready');
});

test('التحميل بيكسب أي حالة تانية', () => {
  assert.equal(teamLiveState({ loading: true, teamError: new Error('x') }), 'loading');
  assert.equal(teamLiveState({ loading: true, team: { id: 't' }, board: {} }), 'loading');
});
