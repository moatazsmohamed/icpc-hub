import test from 'node:test';
import assert from 'node:assert/strict';

import { reviewGate, reviewGateMessage } from './reviewGate.js';

test('فشل تحميل الفريق مش «مش من زمايلك»', () => {
  const state = reviewGate({ teamLoaded: true, teamFailed: true, isTeammate: false, mayReview: false });
  assert.equal(state, 'team-failed');
  assert.match(reviewGateMessage(state), /مش قادر أتأكد من أعضاء فريقك/);
  // ومش بنقول «لسه بيحمّل» كمان، التحميل خلص وفشل.
  assert.equal(reviewGate({ teamLoaded: false, teamFailed: false }), 'loading');
});

test('الحالات العادية زي ما هي', () => {
  assert.equal(reviewGate({ isOwner: true }), 'owner');
  assert.equal(reviewGate({ reviewed: true, mayReview: true }), 'reviewed');
  assert.equal(reviewGate({ teamLoaded: true, mayReview: true }), 'can-review');
  assert.equal(reviewGate({ teamLoaded: true, isTeammate: true, sharedWithTeam: false }), 'not-shared');
  assert.equal(reviewGate({ teamLoaded: true, isTeammate: true, sharedWithTeam: true }), 'not-teammate');
  assert.equal(reviewGateMessage('owner'), null);
  assert.equal(reviewGateMessage('reviewed'), null);
});
