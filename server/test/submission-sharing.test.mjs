/**
 * اختبارات صلاحية التسليم: مين يشوف الكود ومين يراجعه.
 *
 * القاعدة اللي بتتختبر (قرار معتز): الزميل في نفس الفريق ميشوفش كود زميله
 * وميراجعوش غير لما صاحب التسليم يسمح. المدرب والأدمن زي ما هما.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canReviewSubmission,
  canViewSubmission,
  resolveSubmissionAccess,
} from '../src/lib/submissionAccess.js';
import { parse, sharingSchema } from '../src/lib/validate.js';

const OWNER = '11111111-1111-1111-1111-111111111111';
const MATE = '22222222-2222-2222-2222-222222222222';
const OUTSIDER = '33333333-3333-3333-3333-333333333333';
const COACH = '44444444-4444-4444-4444-444444444444';
const ADMIN = '55555555-5555-5555-5555-555555555555';

const shared = { id: 's1', user_id: OWNER, shared_with_team: true };
const sealed = { id: 's2', user_id: OWNER, shared_with_team: false };

test('صاحب التسليم يشوف حله مهما كان إعداد المشاركة', () => {
  const viewer = { id: OWNER, role: 'student' };
  assert.equal(canViewSubmission({ submission: shared, viewer }), true);
  assert.equal(canViewSubmission({ submission: sealed, viewer }), true);
});

test('الزميل يشوف التسليم المسموح بس', () => {
  const viewer = { id: MATE, role: 'student' };
  assert.equal(canViewSubmission({ submission: shared, viewer, teammateOfOwner: true }), true);
  assert.equal(canViewSubmission({ submission: sealed, viewer, teammateOfOwner: true }), false);
});

test('الزميل من غير ما السيرفر يقول إنه زميل مايشوفش (حتى لو مسموح)', () => {
  const viewer = { id: MATE, role: 'student' };
  assert.equal(canViewSubmission({ submission: shared, viewer, teammateOfOwner: false }), false);
});

test('اللي مش في الفريق مايشوفش حتى لو المشاركة مفتوحة', () => {
  const viewer = { id: OUTSIDER, role: 'student' };
  assert.equal(canViewSubmission({ submission: shared, viewer }), false);
});

test('المدرب بتاع صاحب التسليم والأدمن يشوفوا من غير سماح', () => {
  assert.equal(
    canViewSubmission({ submission: sealed, viewer: { id: COACH, role: 'coach' }, coachOfOwner: true }),
    true,
  );
  assert.equal(
    canViewSubmission({ submission: sealed, viewer: { id: ADMIN, role: 'admin' }, isAdminUser: true }),
    true,
  );
});

test('زائر أو تسليم مش موجود: ممنوع', () => {
  assert.equal(canViewSubmission({ submission: sealed, viewer: null }), false);
  assert.equal(canViewSubmission({ submission: null, viewer: { id: MATE } }), false);
});

test('المراجعة: زميل + سماح = أيوة', () => {
  assert.equal(
    canReviewSubmission({ submission: shared, viewer: { id: MATE }, teammateOfOwner: true }),
    true,
  );
});

test('المراجعة: زميل من غير سماح = لأ', () => {
  assert.equal(
    canReviewSubmission({ submission: sealed, viewer: { id: MATE }, teammateOfOwner: true }),
    false,
  );
});

test('المراجعة: صاحب التسليم مايراجعش حله', () => {
  assert.equal(
    canReviewSubmission({ submission: shared, viewer: { id: OWNER }, teammateOfOwner: true }),
    false,
  );
});

test('المراجعة: اللي مش زميل مايراجعش حتى لو المشاركة مفتوحة', () => {
  assert.equal(
    canReviewSubmission({ submission: shared, viewer: { id: OUTSIDER }, teammateOfOwner: false }),
    false,
  );
});

/**
 * عميل Supabase مزيّف بيرد على الاستعلامات اللي resolveSubmissionAccess
 * بتستخدمها. `teams` = مين في أنهي فريق، و`coached` = المدرب بيشرف على مين.
 */
function fakeSupabase({ teams = {}, coached = {} } = {}) {
  return {
    from(table) {
      const filters = {};
      const answer = () => {
        if (table === 'team_members') {
          const ownerTeams = teams[filters.user_id] ?? [];
          // استعلام "صاحب التسليم في فريق من فرقي؟"
          if (Array.isArray(filters.team_id)) {
            return ownerTeams
              .filter((id) => filters.team_id.includes(id))
              .map((team_id) => ({ team_id }));
          }
          return ownerTeams.map((team_id) => ({ team_id }));
        }
        if (table === 'teams') {
          const mine = coached[filters.coach_id] ?? [];
          return mine.includes(filters['team_members.user_id']) ? [{ id: 't1' }] : [];
        }
        return [];
      };
      const chain = {
        select: () => chain,
        eq: (col, val) => {
          filters[col] = val;
          return chain;
        },
        in: (col, list) => {
          filters[col] = list;
          return chain;
        },
        limit: () => chain,
        then: (resolve) => resolve({ data: answer(), error: null }),
      };
      return chain;
    },
  };
}

const TEAM = { [MATE]: ['t1'], [OWNER]: ['t1'], [OUTSIDER]: ['t9'] };

test('resolveSubmissionAccess: زميل من غير سماح = مايشوفش ومايراجعش', async () => {
  const access = await resolveSubmissionAccess(fakeSupabase({ teams: TEAM }), { id: MATE, role: 'student' }, sealed);
  assert.equal(access.teammateOfOwner, true);
  assert.equal(access.canView, false);
  assert.equal(access.canReview, false);
});

test('resolveSubmissionAccess: زميل مع سماح = يشوف ويراجع', async () => {
  const access = await resolveSubmissionAccess(fakeSupabase({ teams: TEAM }), { id: MATE, role: 'student' }, shared);
  assert.equal(access.canView, true);
  assert.equal(access.canReview, true);
});

test('resolveSubmissionAccess: زميل في فريق تاني مايشوفش حتى لو المشاركة مفتوحة', async () => {
  const access = await resolveSubmissionAccess(
    fakeSupabase({ teams: TEAM }),
    { id: OUTSIDER, role: 'student' },
    shared,
  );
  assert.equal(access.teammateOfOwner, false);
  assert.equal(access.canView, false);
  assert.equal(access.canReview, false);
});

test('resolveSubmissionAccess: صاحب التسليم = يشوف ومايراجعش', async () => {
  const access = await resolveSubmissionAccess(fakeSupabase({ teams: TEAM }), { id: OWNER, role: 'student' }, shared);
  assert.equal(access.canView, true);
  assert.equal(access.canReview, false);
});

test('resolveSubmissionAccess: مدرب صاحب التسليم يشوف من غير سماح', async () => {
  const access = await resolveSubmissionAccess(
    fakeSupabase({ teams: TEAM, coached: { [COACH]: [OWNER] } }),
    { id: COACH, role: 'coach' },
    sealed,
  );
  assert.equal(access.coachOfOwner, true);
  assert.equal(access.canView, true);
  assert.equal(access.canReview, false, 'المدرب مش من زمايل الفريق فمش بيراجع');
});

test('resolveSubmissionAccess: أدمن يشوف من غير سماح', async () => {
  const access = await resolveSubmissionAccess(fakeSupabase({ teams: TEAM }), { id: ADMIN, role: 'admin' }, sealed);
  assert.equal(access.canView, true);
  assert.equal(access.canReview, false);
});

test('resolveSubmissionAccess: زائر مايشوفش', async () => {
  const access = await resolveSubmissionAccess(fakeSupabase({ teams: TEAM }), null, sealed);
  assert.equal(access.canView, false);
  assert.equal(access.canReview, false);
});

test('sharingSchema: بيقبل boolean بس ويشيل أي حقل زيادة', () => {
  assert.deepEqual(parse(sharingSchema, { shared: true }), { shared: true });
  assert.deepEqual(parse(sharingSchema, { shared: false }), { shared: false });
  // parse() بترجع خطأ 400 عام للعميل (من غير تفاصيل داخلية)، فبنتأكد من الحالة
  const bad = (input) => {
    try {
      parse(sharingSchema, input);
    } catch (err) {
      return err;
    }
    return null;
  };
  assert.equal(bad({ shared: 'true' })?.status, 400, 'نص بدل boolean المفروض يترفض');
  assert.equal(bad({})?.status, 400, 'من غير shared المفروض يترفض');
  assert.equal(bad({ shared: true, user_id: OWNER })?.status, 400, 'أي حقل زيادة المفروض يترفض');
});
