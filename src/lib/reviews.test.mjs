import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RATING_VALUES,
  averageRating,
  canReviewSubmission,
  canViewSubmissionCode,
  findMyReview,
  isSubmissionOwner,
  isTeammateOfSubmission,
  memberIdsFromTeam,
  shownRating,
} from './reviews.js';

const ME = '11111111-1111-1111-1111-111111111111';
const MATE = '22222222-2222-2222-2222-222222222222';
const OUTSIDER = '33333333-3333-3333-3333-333333333333';

test('RATING_VALUES هي نفس مدى السيرفر 1..5', () => {
  assert.deepEqual(RATING_VALUES, [1, 2, 3, 4, 5]);
});

test('memberIdsFromTeam بيطلع ids الأعضاء وبيتجاهل أي صف ناقص', () => {
  assert.deepEqual(memberIdsFromTeam({ members: [{ id: ME }, { id: MATE }, { id: null }, {}] }), [ME, MATE]);
  assert.deepEqual(memberIdsFromTeam({}), []);
  assert.deepEqual(memberIdsFromTeam(null), []);
});

test('isSubmissionOwner بتقارن بالـ user_id من السيرفر', () => {
  assert.equal(isSubmissionOwner({ user_id: ME }, ME), true);
  assert.equal(isSubmissionOwner({ user_id: MATE }, ME), false);
  assert.equal(isSubmissionOwner(null, ME), false);
  assert.equal(isSubmissionOwner({ user_id: ME }, null), false);
});

test('isTeammateOfSubmission: زميل في نفس الفريق بس', () => {
  assert.equal(isTeammateOfSubmission({ sub: { user_id: MATE }, userId: ME, memberIds: [ME, MATE] }), true);
  assert.equal(isTeammateOfSubmission({ sub: { user_id: MATE }, userId: ME, memberIds: [ME] }), false);
  assert.equal(isTeammateOfSubmission({ sub: { user_id: OUTSIDER }, userId: ME, memberIds: [ME, MATE] }), false);
  // صاحب التسليم مش "زميل نفسه"
  assert.equal(isTeammateOfSubmission({ sub: { user_id: ME }, userId: ME, memberIds: [ME, MATE] }), false);
});

test('canViewSubmissionCode: صاحب التسليم بيشوف كوده مهما كان الإعداد', () => {
  assert.equal(canViewSubmissionCode({ sub: { user_id: ME }, userId: ME, memberIds: [ME] }), true);
  assert.equal(
    canViewSubmissionCode({ sub: { user_id: ME, shared_with_team: false }, userId: ME, memberIds: [ME] }),
    true,
  );
});

test('canViewSubmissionCode: الزميل بيشوف بس لو صاحب التسليم سمح', () => {
  const allowed = { user_id: MATE, shared_with_team: true };
  const sealed = { user_id: MATE, shared_with_team: false };
  assert.equal(canViewSubmissionCode({ sub: allowed, userId: ME, memberIds: [ME, MATE] }), true);
  assert.equal(canViewSubmissionCode({ sub: sealed, userId: ME, memberIds: [ME, MATE] }), false);
  // مفتوح لغير الزمايل؟ لأ
  assert.equal(canViewSubmissionCode({ sub: allowed, userId: OUTSIDER, memberIds: [ME, MATE] }), false);
});

test('canReviewSubmission: الزميل في نفس الفريق يراجع لما المشاركة مفتوحة', () => {
  const sub = { user_id: MATE, shared_with_team: true };
  assert.equal(canReviewSubmission({ sub, userId: ME, memberIds: [ME, MATE] }), true);
});

test('canReviewSubmission: زميل من غير سماح مايراجعش', () => {
  const sub = { user_id: MATE, shared_with_team: false };
  assert.equal(canReviewSubmission({ sub, userId: ME, memberIds: [ME, MATE] }), false);
  // ولو الحقل مش موجود خالص (رد قديم) بنعتبره مقفول
  assert.equal(canReviewSubmission({ sub: { user_id: MATE }, userId: ME, memberIds: [ME, MATE] }), false);
});

test('canReviewSubmission: مراجعة حل نفسك مرفوضة', () => {
  const sub = { user_id: ME, shared_with_team: true };
  assert.equal(canReviewSubmission({ sub, userId: ME, memberIds: [ME, MATE] }), false);
});

test('canReviewSubmission: اللي برّه الفريق مرفوض حتى لو المشاركة مفتوحة', () => {
  const sub = { user_id: OUTSIDER, shared_with_team: true };
  assert.equal(canReviewSubmission({ sub, userId: ME, memberIds: [ME, MATE] }), false);
});

test('canReviewSubmission: المدرب مش عضو في team_members فمش بيراجع', () => {
  // المدرب بيشوف التسليم، بس الـ memberIds مفيهاش id بتاعه
  const sub = { user_id: MATE, shared_with_team: true };
  assert.equal(canReviewSubmission({ sub, userId: ME, memberIds: [MATE] }), false);
});

test('canReviewSubmission: من غير جلسة أو من غير تسليم = false', () => {
  const sub = { user_id: MATE, shared_with_team: true };
  assert.equal(canReviewSubmission({ sub, userId: null, memberIds: [ME, MATE] }), false);
  assert.equal(canReviewSubmission({ sub: null, userId: ME, memberIds: [ME] }), false);
});

test('findMyReview بترجع مراجعة المستخدم أو null', () => {
  const reviews = [{ reviewer_id: MATE, rating: 4 }, { reviewer_id: ME, rating: 5 }];
  assert.equal(findMyReview(reviews, ME).rating, 5);
  assert.equal(findMyReview(reviews, OUTSIDER), null);
  assert.equal(findMyReview(null, ME), null);
});

test('averageRating بتحسب المتوسط بمنزلة واحدة وتتجاهل الصفوف الفاضية', () => {
  assert.equal(averageRating([{ rating: 5 }, { rating: 4 }, { rating: 4 }]), '4.3');
  assert.equal(averageRating([{ rating: 3 }]), '3.0');
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([{ rating: 0 }, { rating: null }]), null);
});

test('shownRating: مراجعة السيرفر الأول، وبعدها اللي اتبعت في الصفحة', () => {
  assert.equal(shownRating({ rating: 4 }, { rating: 2 }), 4);
  assert.equal(shownRating(null, { rating: 3 }), 3);
  assert.equal(shownRating(null, { rating: null }), null);
  assert.equal(shownRating(null, null), null);
});
