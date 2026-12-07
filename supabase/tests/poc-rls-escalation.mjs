#!/usr/bin/env node
/**
 * PoC — تصعيد الصلاحيات عبر RLS (تقرير مراجعة PR #1، البندين #2 و #4).
 *
 * بيطبّق نفس الميجريشنز والفيكستشرز بتاعت الريبو على PostgreSQL حقيقي، وبعدين
 * بيلعب دور طالب عادي ويحاول نفس الخطوات اللي في التقرير.
 *
 *   npm install && node poc-rls-escalation.mjs
 *
 * قبل الإصلاح: كل خطوة كانت بتنجح (الطالب يعمل فريق، يضيف أي حد، يقرا كود
 * كل المنافسين وتقارير التشابه والحلول المرجعية). بعد الإصلاح: كلها مرفوضة،
 * واللي المفروض يشتغل (الطالب اللي حل المسألة يشوف الحل) لسه شغال.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = process.env.REPO || path.resolve(here, '..', '..');
const MIGRATIONS = ['supabase/migrations/0001_schema.sql', 'supabase/migrations/0002_rls.sql'];

const S1 = 'a0000000-0000-4000-8000-000000000011'; // طالب، عضو فريق عين شمس
const S2 = 'a0000000-0000-4000-8000-000000000012'; // طالب، ماحلّش مسألة A
const S3 = 'a0000000-0000-4000-8000-000000000013'; // طالب في فريق تاني
const S4 = 'a0000000-0000-4000-8000-000000000014'; // طالب من غير فريق
const PROBLEM = 'b0000000-0000-4000-8000-000000000001';

const pg = new EmbeddedPostgres({
  databaseDir: `/tmp/pgdata-poc-${Date.now()}`,
  user: 'postgres',
  password: 'postgres',
  port: 5500 + Math.floor(Math.random() * 300),
  persistent: false,
  onLog: () => {},
  onError: () => {},
});

const failures = [];
function expectBlocked(label, ok, detail = '') {
  if (ok) {
    failures.push(`${label} — نجح! (${detail})`);
    console.log(`    ❌ ${label} -> ALLOWED ${detail}`);
  } else {
    console.log(`    ✅ ${label} -> BLOCKED ${detail}`);
  }
}

await pg.initialise();
await pg.start();
await pg.createDatabase('icpc');
const c = pg.getPgClient('icpc', '127.0.0.1');
await c.connect();

for (const f of ['supabase/tests/supabase-shim.sql', ...MIGRATIONS, 'supabase/tests/fixtures.sql']) {
  await c.query(readFileSync(path.join(REPO, f), 'utf8'));
}

/** كل جملة تحت هي اللي PostgREST بيعملها لطلب authenticated. */
async function as(uid, sql, params = []) {
  await c.query('begin');
  try {
    await c.query('set local role authenticated');
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    const r = await c.query(sql, params);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  }
}

async function attempt(uid, sql, params = []) {
  try {
    const r = await as(uid, sql, params);
    return { ok: true, rows: r.rows, rowCount: r.rowCount };
  } catch (e) {
    return { ok: false, error: e.message.split('\n')[0] };
  }
}

console.log('[0] الأساس: طالب عادي S1');
const baselineSubs = await as(S1, 'select id from public.submissions');
const baselineTests = await as(S1, 'select id from public.problem_tests where not is_sample');
const baselineSim = await as(S1, 'select id from public.submission_similarity');
console.log('    تسليماته =', baselineSubs.rowCount, '| تستات مخفية =', baselineTests.rowCount, '| تشابه =', baselineSim.rowCount);

console.log('\n[1] طالب يعمل فريق بنفسه كمدرب');
const team = await attempt(S1, `insert into public.teams (name, coach_id) values ('pwn', $1) returning id`, [S1]);
expectBlocked('INSERT teams (coach_id = نفس الطالب)', team.ok, team.error ? `→ ${team.error}` : '');

console.log('\n[2] يضيف أي مستخدم للفريق من غير دعوة');
const addSelf = await attempt(S1, 'insert into public.team_members (team_id, user_id) values ($1, $2)', [
  'c0000000-0000-4000-8000-000000000001',
  S1,
]);
expectBlocked('INSERT team_members (نفسه)', addSelf.ok, addSelf.error ? `→ ${addSelf.error}` : '');
const addVictim = await attempt(S1, 'insert into public.team_members (team_id, user_id) values ($1, $2)', [
  'c0000000-0000-4000-8000-000000000001',
  S4,
]);
expectBlocked('INSERT team_members (ضحية)', addVictim.ok, addVictim.error ? `→ ${addVictim.error}` : '');

console.log('\n[3] قراءة كود تسليمات الآخرين');
const victims = await as(S1, 'select id, user_id, code from public.submissions');
const leaks = victims.rows.filter((r) => r.user_id !== S1);
expectBlocked('SELECT submissions لغير صاحبه', leaks.length > 0, `(${leaks.length} صف مسرّب)`);
const profiles = await as(S1, 'select id, handle, name, role from public.users');
const allowedProfiles = new Set([S1, S2, 'a0000000-0000-4000-8000-000000000002']); // هو + زمايله + مدربه
const profLeaks = profiles.rows.filter((r) => !allowedProfiles.has(r.id));
expectBlocked('SELECT users لغير أعضاء فريقه', profLeaks.length > 0, `(${profLeaks.length} صف مسرّب)`);

console.log('\n[4] تقرير التشابه');
const sim = await as(S1, 'select id, combined_score from public.submission_similarity');
expectBlocked('SELECT submission_similarity', sim.rowCount > 0, `(${sim.rowCount} صف)`);

console.log('\n[5] مراجعة على تسليم حد برّه فريقه');
const review = await attempt(S1,
  `insert into public.reviews (submission_id, reviewer_id, comment, rating)
   values ('e0000000-0000-4000-8000-000000000004', $1, 'pwn', 1)`, [S1]);
expectBlocked('INSERT reviews على تسليم غريب', review.ok, review.error ? `→ ${review.error}` : '');

console.log('\n[6] الحل المرجعي قبل ما يحل');
await c.query(`update public.problem_solutions set is_published = true where problem_id = $1`, [PROBLEM]);
const solUnsolved = await as(S2, 'select problem_id, language, code from public.problem_solutions');
expectBlocked('SELECT problem_solutions (طالب ماحلّش)', solUnsolved.rowCount > 0, `(${solUnsolved.rowCount} صف)`);
const solCoach = await as('a0000000-0000-4000-8000-000000000002', 'select code from public.problem_solutions');
expectBlocked('SELECT problem_solutions (مدرب)', solCoach.rowCount > 0, `(${solCoach.rowCount} صف)`);

console.log('\n[7] اللي المفروض يفضل شغال');
const solSolved = await as(S1, 'select problem_id, code from public.problem_solutions');
const stillWorks = solSolved.rowCount === 1;
console.log(`    ${stillWorks ? '✅' : '❌'} الطالب اللي حل المسألة يشوف الحل (${solSolved.rowCount} صف)`);
if (!stillWorks) failures.push('الحل مابقاش بيظهر للطالب اللي حل المسألة');
const ownSubs = await as(S1, 'select id from public.submissions');
const ownOk = ownSubs.rowCount === 1;
console.log(`    ${ownOk ? '✅' : '❌'} الطالب لسه شايف تسليماته (${ownSubs.rowCount} صف)`);
if (!ownOk) failures.push('الطالب مابقاش شايف تسليماته');
const coachSubs = await as('a0000000-0000-4000-8000-000000000002', 'select id from public.submissions');
const coachOk = coachSubs.rowCount === 2;
console.log(`    ${coachOk ? '✅' : '❌'} المدرب لسه شايف تسليمات فريقه (${coachSubs.rowCount} صف)`);
if (!coachOk) failures.push('المدرب مابقاش شايف تسليمات فريقه');

await c.end();
await pg.stop();

console.log('');
if (failures.length) {
  console.log('❌ فشل:');
  for (const f of failures) console.log('   -', f);
  process.exitCode = 1;
} else {
  console.log('✅ كل مسارات التصعيد مقفولة، والوظائف الشرعية شغالة.');
}
