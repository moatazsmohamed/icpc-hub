#!/usr/bin/env node
/**
 * مسابقة ديمو في بيئة تجريبية — تُعمل وتُشال بأمر واحد.
 *
 * الحماية قبل أي كتابة:
 *   • لازم DEMO_SCRATCH=1 (يعني إنت قاصد بيئة تجريبية).
 *   • بيرفض يشتغل على مشروع Supabase الإنتاجي (معرّفه ثابت تحت).
 *   • كلمة مرور المستخدمين بتتقرا من DEMO_PASSWORD ومابتتطبعش أبدًا.
 *
 * الاستخدام:
 *   DEMO_SCRATCH=1 SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   DEMO_PASSWORD='...' node scripts/demo/seed-demo-contest.mjs
 *   ... --teardown   # يشيل كل حاجة أنشأها
 */
import { createRequire } from 'node:module';

// بنحمّل العميل من node_modules بتاع السيرفر عشان السكربت يشتغل من جذر الريبو.
const requireFromServer = createRequire(new URL('../../server/', import.meta.url));
const { createClient } = requireFromServer('@supabase/supabase-js');

const PRODUCTION_PROJECT_REF = 'steyqdnnwnbgrfixvzcx';
const SLUG = 'demo-run';
const EMAIL_PREFIX = 'demo+';
const TEAMS = [
  { name: 'Demo Alphas', handle: 'demo-alpha' },
  { name: 'Demo Betas', handle: 'demo-beta' },
];
const MEMBERS_PER_TEAM = 3;

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_PASSWORD;
const teardown = process.argv.includes('--teardown');

function fail(message) {
  console.error('STOP: ' + message);
  process.exit(1);
}

if (process.env.DEMO_SCRATCH !== '1') fail('حط DEMO_SCRATCH=1 لو إنت متأكد إن دي بيئة تجريبية.');
if (!url || !key) fail('SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY مطلوبين.');
if (String(url).includes(PRODUCTION_PROJECT_REF)) fail('ده مشروع الإنتاج — الديمو مايتعملش عليه.');
if (!teardown && (!password || password.length < 12)) fail('DEMO_PASSWORD لازم ١٢ حرف على الأقل.');

const admin = createClient(url, key, { auth: { persistSession: false } });
const slug = `${SLUG}-${Date.now().toString(36)}`;

async function teardownAll() {
  const { data: contests } = await admin.from('contests').select('id').like('slug', `${SLUG}-%`);
  const ids = (contests ?? []).map((c) => c.id);
  if (ids.length) {
    await admin.from('submissions').delete().in('contest_id', ids);
    await admin.from('contest_problems').delete().in('contest_id', ids);
    await admin.from('contests').delete().in('id', ids);
  }
  const { data: teams } = await admin.from('teams').select('id').like('name', 'Demo %');
  const teamIds = (teams ?? []).map((t) => t.id);
  if (teamIds.length) {
    await admin.from('team_members').delete().in('team_id', teamIds);
    await admin.from('teams').delete().in('id', teamIds);
  }
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
  const demoUsers = (list?.users ?? []).filter((u) => String(u.email ?? '').startsWith(EMAIL_PREFIX));
  for (const u of demoUsers) await admin.auth.admin.deleteUser(u.id);
  console.log(`teardown: contests ${ids.length}, teams ${teamIds.length}, users ${demoUsers.length}`);
}

async function seed() {
  const { data: problems, error: pe } = await admin.from('problems').select('id, slug').order('created_at').limit(3);
  if (pe || !problems?.length) fail('مفيش مسائل في البنك — الديمو محتاج مسائل حقيقية.');
  const now = Date.now();
  const at = (m) => new Date(now + m * 60000).toISOString();

  const { data: contest, error: ce } = await admin.from('contests').insert({
    slug, name: 'Demo Run', start_time: at(-20), end_time: at(25), freeze_minutes: 15,
    is_public: true,
  }).select('id').single();
  if (ce) fail('contest: ' + ce.message);

  await admin.from('contest_problems').insert(problems.map((p, i) => ({
    contest_id: contest.id, problem_id: p.id, code: String.fromCharCode(65 + i), ordinal: i + 1,
  })));

  const users = [];
  for (const [ti, team] of TEAMS.entries()) {
    const { data: t, error: te } = await admin.from('teams').insert({
      name: 'Demo ' + team.name, university: 'Demo University',
    }).select('id').single();
    if (te) fail('team: ' + te.message);
    for (let i = 0; i < MEMBERS_PER_TEAM; i += 1) {
      const email = `${EMAIL_PREFIX}${team.handle}-${i}@example.com`;
      const { data: created, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { name: `${team.name} ${i + 1}`, handle: `${team.handle}-${i + 1}` },
      });
      if (error) fail('user: ' + error.message);
      users.push(created.user.id);
      await admin.from('team_members').insert({
        team_id: t.id, user_id: created.user.id, role: i === 0 ? 'captain' : 'member',
      });
      void ti;
    }
  }

  // تسليمات موزّعة على الوقت: قبول، محاولات فاشلة، وواحد جوه نافذة الـ freeze
  const rows = [
    { u: 0, p: 0, v: 'accepted', m: -16 },
    { u: 1, p: 0, v: 'wrong_answer', m: -14 },
    { u: 3, p: 0, v: 'accepted', m: -12 },
    { u: 0, p: 1, v: 'wrong_answer', m: -9 },
    { u: 4, p: 0, v: 'wrong_answer', m: -7 },
    { u: 0, p: 1, v: 'accepted', m: -3 },
  ];
  await admin.from('submissions').insert(rows.map((r) => ({
    user_id: users[r.u], problem_id: problems[r.p].id, contest_id: contest.id,
    language: 'cpp', code: '// demo seed', verdict: r.v, created_at: at(r.m),
    tests_passed: r.v === 'accepted' ? 1 : 0, tests_total: 1, points: r.v === 'accepted' ? 100 : 0,
  })));

  console.log(`seeded: contest ${slug} | users ${users.length} | submissions ${rows.length}`);
  console.log(`افتح: /contest  (المسابقة النشطة هي ${slug})`);
}

if (teardown) await teardownAll();
else await seed();
