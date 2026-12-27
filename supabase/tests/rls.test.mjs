#!/usr/bin/env node
/**
 * اختبارات RLS — بتشتغل على Postgres محلي من غير أي مشروع Supabase.
 *
 *   npm install && npm test          (بيبدأ Postgres مؤقت لحاله)
 *   DATABASE_URL=postgres://... npm test   (على قاعدة موجودة فاضية)
 *
 * اللي بيحصل: بنطبّق supabase-shim.sql (بديل محلي لـ auth/الأدوار)،
 * بعدين الـ migrations بالترتيب، بعدين fixtures.sql، وبعد كده بنلعب دور
 * مستخدمين مختلفين ونتأكد إن كل واحد شايف صفوفه بس.
 */
import EmbeddedPostgres from 'embedded-postgres';
import { Client } from 'pg';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { verifyDistributedQueue } from './judge-queue-harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const supabaseDir = path.resolve(here, '..');

const U = {
  admin: 'a0000000-0000-4000-8000-000000000001',
  coach1: 'a0000000-0000-4000-8000-000000000002',
  coach2: 'a0000000-0000-4000-8000-000000000003',
  s1: 'a0000000-0000-4000-8000-000000000011',
  s2: 'a0000000-0000-4000-8000-000000000012',
  s3: 'a0000000-0000-4000-8000-000000000013',
  s4: 'a0000000-0000-4000-8000-000000000014',
};

const results = [];
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function check(name, fn) {
  try {
    await fn();
    results.push({ ok: true, name });
  } catch (err) {
    results.push({ ok: false, name, error: err.message });
  }
}

let client;
let embedded;
let stopDb = async () => {};

async function main() {
  const url = process.env.DATABASE_URL;
  if (url) {
    client = new Client({ connectionString: url });
    await client.connect();
  } else {
    const dir = path.join(os.tmpdir(), `icpc-hub-pg-${Date.now()}`);
    const port = 55000 + Math.floor(Math.random() * 1000);
    embedded = new EmbeddedPostgres({
      databaseDir: dir,
      user: 'postgres',
      password: 'postgres',
      port,
      persistent: false,
      onLog: () => {},
      onError: () => {},
    });
    await embedded.initialise();
    await embedded.start();
    await embedded.createDatabase('icpc_hub_test');
    client = embedded.getPgClient();
    await client.connect();
    stopDb = async () => {
      try { await embedded.stop(); } catch { /* ignore */ }
    };
  }

  await client.query('set client_min_messages = warning');

  // 1) الشيم + الميجريشنز + الفيكستشرز
  await client.query(readFileSync(path.join(here, 'supabase-shim.sql'), 'utf8'));
  const migrations = readdirSync(path.join(supabaseDir, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrations) {
    await client.query(readFileSync(path.join(supabaseDir, 'migrations', file), 'utf8'));
  }
  await client.query(readFileSync(path.join(here, 'fixtures.sql'), 'utf8'));
  console.log(`تم تطبيق ${migrations.length} ميجريشن + الفيكستشرز\n`);

  // 2) أدوات اللعب بأدوار المستخدمين
  async function as(userId, sql, params = []) {
    await client.query('begin');
    try {
      if (userId === 'anon') {
        await client.query('set local role anon');
      } else {
        await client.query('set local role authenticated');
        await client.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: userId, role: 'authenticated' }),
        ]);
      }
      return await client.query(sql, params);
    } finally {
      await client.query('rollback');
    }
  }

  async function expectDenied(userId, sql, params = []) {
    try {
      await as(userId, sql, params);
    } catch (err) {
      if (err.code === '42501') return; // insufficient_privilege / RLS violation
      throw new Error(`اترفض بكود غير متوقع ${err.code}: ${err.message}`);
    }
    throw new Error('الاستعلام عدّى وهو المفروض يترفض');
  }

  const count = async (userId, sql, params) => Number((await as(userId, sql, params)).rows[0].count);

  // ===========================================================================
  // users
  // ===========================================================================
  await check('anon مالوش وصول لأي جدول', async () => {
    await expectDenied('anon', 'select count(*) from public.problems');
  });

  await check('الطالب يشوف نفسه + زميله في الفريق + مدربه بس', async () => {
    const c = await count(U.s1, 'select count(*) from public.users');
    assert(c === 3, `المتوقع 3 صفوف، طلع ${c}`);
  });

  await check('الطالب مايشوفش عضو فريق تاني', async () => {
    const r = await as(U.s1, 'select id from public.users where id = $1', [U.s3]);
    assert(r.rowCount === 0, 'شايف عضو من فريق تاني');
  });

  await check('المدرب يشوف أعضاء فريقه بس', async () => {
    const c = await count(U.coach1, 'select count(*) from public.users');
    assert(c === 3, `المتوقع 3 (هو + طالبين)، طلع ${c}`);
  });

  await check('الأدمن يشوف كل المستخدمين', async () => {
    const c = await count(U.admin, 'select count(*) from public.users');
    assert(c === 7, `المتوقع 7، طلع ${c}`);
  });

  await check('الطالب يعدّل اسمه', async () => {
    const r = await as(U.s1, "update public.users set name = 'أحمد شريف محمد' where id = $1", [U.s1]);
    assert(r.rowCount === 1, 'التعديل ما اشتغلش');
  });

  await check('الطالب مايعدّلش بروفايل حد تاني', async () => {
    const r = await as(U.s1, "update public.users set name = 'هاكر' where id = $1", [U.s3]);
    assert(r.rowCount === 0, 'عدّل بروفايل حد تاني');
  });

  await check('الطالب مايرقّيش نفسه أدمن (منع تصعيد الصلاحيات)', async () => {
    await expectDenied(U.s1, "update public.users set role = 'admin' where id = $1", [U.s1]);
  });

  await check('الطالب مايعملش صف مستخدم بمعرّف حد تاني', async () => {
    await expectDenied(U.s1,
      "insert into public.users (id, handle, name) values ($1, 'fakeuser', 'مزور')", [U.s4]);
  });

  // ===========================================================================
  // problems / tests / hints / solutions
  // ===========================================================================
  await check('الطالب يشوف المسائل المنشورة بس', async () => {
    const c = await count(U.s1, 'select count(*) from public.problems');
    assert(c === 1, `المتوقع مسألة منشورة واحدة، طلع ${c}`);
  });

  await check('التستات المخفية مش بتظهر للطالب', async () => {
    const r = await as(U.s1, 'select ordinal, is_sample from public.problem_tests order by ordinal');
    assert(r.rowCount === 1, `المتوقع تست عينة واحد، طلع ${r.rowCount}`);
    assert(r.rows.every((x) => x.is_sample === true), 'فيه تست مخفي ظاهر');
  });

  await check('التستات المخفية مش بتظهر للمدرب كمان', async () => {
    const r = await as(U.coach1, 'select count(*) from public.problem_tests where not is_sample');
    assert(Number(r.rows[0].count) === 0, 'المدرب شايف تستات مخفية');
  });

  await check('الأدمن يشوف كل التستات', async () => {
    const c = await count(U.admin, 'select count(*) from public.problem_tests');
    assert(c === 4, `المتوقع 4، طلع ${c}`);
  });

  await check('الحل المرجعي غير المنشور مايظهرش', async () => {
    const c = await count(U.s1, 'select count(*) from public.problem_solutions');
    assert(c === 0, `المتوقع 0، طلع ${c}`);
  });

  await check('الحل المنشور مايتقريش قبل ما الطالب يحل المسألة', async () => {
    // الأدمن بينشر الحل (ده بيحصل بعد المسابقة عادةً)
    await client.query(
      `update public.problem_solutions set is_published = true
       where problem_id = 'b0000000-0000-4000-8000-000000000001'`,
    );
    // s2 عنده تسليم wrong_answer على نفس المسألة — لسه ماحلّهاش
    const unsolved = await as(U.s2, 'select code from public.problem_solutions');
    assert(unsolved.rowCount === 0, `الطالب اللي ماحلش شايف ${unsolved.rowCount} حل`);
    // والمدرب كمان مالوش دعوة بالحل
    const coach = await as(U.coach1, 'select code from public.problem_solutions');
    assert(coach.rowCount === 0, 'المدرب شايف الحل');
    // اللي حل المسألة (s1 عنده accepted) بيشوفه
    const solved = await as(U.s1, 'select code from public.problem_solutions');
    assert(solved.rowCount === 1, `اللي حل المسألة شايف ${solved.rowCount} حل، المتوقع 1`);
    // والأدمن بيشوف كل حاجة
    const admin = await as(U.admin, 'select code from public.problem_solutions');
    assert(admin.rowCount >= 1, 'الأدمن مش شايف الحل');
  });

  await check('الطالب مايعملش مسألة جديدة', async () => {
    await expectDenied(U.s1,
      `insert into public.problems (slug, title, topic, difficulty, statement_ar, is_published)
       values ('hack-attempt', 'مسألة مزيفة', 'DP', 'Easy', 'مسألة مزيفة مش المفروض تتنشر', true)`);
  });

  await check('الأدمن يعمل مسألة', async () => {
    const r = await as(U.admin,
      `insert into public.problems (slug, title, topic, difficulty, statement_ar, is_published)
       values ('admin-made', 'مسألة من الأدمن', 'DP', 'Easy', 'مسألة جديدة اتعملت من حساب الأدمن.', true)`);
    assert(r.rowCount === 1, 'الأدمن مش قادر يعمل مسألة');
  });

  // ===========================================================================
  // submissions
  // ===========================================================================
  await check('الطالب يشوف تسليماته بس', async () => {
    const c = await count(U.s1, 'select count(*) from public.submissions');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  await check('المدرب يشوف تسليمات أعضاء فريقه', async () => {
    const c = await count(U.coach1, 'select count(*) from public.submissions');
    assert(c === 2, `المتوقع 2، طلع ${c}`);
  });

  await check('المدرب مايشوفش تسليمات فريق تاني', async () => {
    const r = await as(U.coach1, 'select id from public.submissions where id = $1',
      ['e0000000-0000-4000-8000-000000000003']);
    assert(r.rowCount === 0, 'شايف تسليم فريق تاني');
  });

  await check('الطالب مايعملش تسليم مباشرة من العميل', async () => {
    await expectDenied(U.s1,
      `insert into public.submissions (user_id, problem_id, language, code, verdict)
       values ($1, 'b0000000-0000-4000-8000-000000000001', 'cpp', 'int main(){}', 'accepted')`, [U.s1]);
  });

  await check('الطالب مايعدّلش نتيجة تسليمه (verdict)', async () => {
    // الجدول ممنوح له SELECT بس، فالـ UPDATE بيترفض على مستوى الصلاحية نفسها
    await expectDenied(U.s1, "update public.submissions set verdict = 'accepted' where id = $1",
      ['e0000000-0000-4000-8000-000000000002']);
  });

  // ===========================================================================
  // teams
  // ===========================================================================
  await check('الطالب يشوف فريقه بس', async () => {
    const c = await count(U.s1, 'select count(*) from public.teams');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  await check('الطالب من غير فريق مايشوفش فرق', async () => {
    const c = await count(U.s4, 'select count(*) from public.teams');
    assert(c === 0, `المتوقع 0، طلع ${c}`);
  });

  await check('الطالب يشوف أعضاء فريقه بس', async () => {
    const c = await count(U.s1, 'select count(*) from public.team_members');
    assert(c === 2, `المتوقع 2، طلع ${c}`);
  });

  await check('الطالب مايضيفش عضو في فريق من غير صلاحية', async () => {
    await expectDenied(U.s1,
      `insert into public.team_members (team_id, user_id) values ($1, $2)`,
      ['c0000000-0000-4000-8000-000000000001', U.s3]);
  });

  await check('المدرب مايضيفش مستخدم من غير دعوة (الانضمام من الـ API بس)', async () => {
    // قبل الإصلاح: المدرب كان بيضيف أي user_id على طول، وبعدها coaches_user
    // كانت بتفتح له تسليمات الضحية وبروفايلها وتقارير التشابه.
    await expectDenied(U.coach1,
      'insert into public.team_members (team_id, user_id) values ($1, $2)',
      ['c0000000-0000-4000-8000-000000000001', U.s4]);
  });

  await check('حتى الـ update على العضوية مرفوض من العميل', async () => {
    await expectDenied(U.coach1,
      "update public.team_members set role = 'captain' where team_id = $1",
      ['c0000000-0000-4000-8000-000000000001']);
  });

  await check('الطالب مايخرجش من الفريق من العميل (الخروج من /api/teams/leave)', async () => {
    await expectDenied(U.s2, 'delete from public.team_members where user_id = $1', [U.s2]);
  });

  await check('الطالب مايعملش فريق بنفسه كمدرب', async () => {
    // أخطر مسار في التقرير: فريق باسمه coach_id = نفسه، وبعدها كل الكتابة
    // اللي فوق كانت بتتفتح عليه.
    await expectDenied(U.s1,
      `insert into public.teams (name, coach_id) values ('pwn', $1)`, [U.s1]);
  });

  await check('المدرب يعمل فريق باسمه', async () => {
    const r = await as(U.coach1,
      `insert into public.teams (name, coach_id, invite_code) values ('Falcons B', $1, 'invite-falcons-b')`,
      [U.coach1]);
    assert(r.rowCount === 1, 'المدرب مش قادر يعمل فريق');
  });

  await check('حساب student محطوط coach_id مايفتحش تسليمات الفريق', async () => {
    // إعداد قديم/بيانات بايظة: فريق مدربه طالب. حتى كده الدالة لازم ترفض.
    await client.query(
      `insert into public.teams (id, name, coach_id, invite_code)
       values ('c0000000-0000-4000-8000-000000000003', 'Legacy Team', $1, 'invite-legacy')`,
      [U.s4],
    );
    await client.query(
      `insert into public.team_members (team_id, user_id) values ('c0000000-0000-4000-8000-000000000003', $1)`,
      [U.s3],
    );
    const subs = await as(U.s4, 'select id, user_id from public.submissions');
    assert(subs.rowCount === 1, `المتوقع تسليم s4 نفسه بس، طلع ${subs.rowCount}`);
    assert(subs.rows.every((r) => r.user_id === U.s4), 'شايف تسليم حد تاني');
    const people = await as(U.s4, 'select id from public.users');
    assert(people.rows.every((r) => r.id === U.s4), 'شايف بروفايل حد تاني');
  });

  // ===========================================================================
  // contests
  // ===========================================================================
  await check('المسابقات العامة بس هي اللي بتظهر', async () => {
    const c = await count(U.s1, 'select count(*) from public.contests');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  await check('مسائل المسابقة العامة بتظهر', async () => {
    const c = await count(U.s1, 'select count(*) from public.contest_problems');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  // ===========================================================================
  // reviews
  // ===========================================================================
  await check('الطالب يشوف المراجعات على حله', async () => {
    const c = await count(U.s1, 'select count(*) from public.reviews');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  // ===========================================================================
  // مشاركة التسليم مع الزمايل (0007): صاحب التسليم بس اللي يسمح
  // ===========================================================================
  await check('الزميل مايشوفش كود تسليم مش مسموح', async () => {
    // أحمد ومريم في نفس الفريق، لكن تسليم مريم مقفول
    const r = await as(U.s1, 'select id from public.submissions where id = $1', [
      'e0000000-0000-4000-8000-000000000002',
    ]);
    assert(r.rowCount === 0, 'الزميل شاف تسليم مش مسموح');
  });

  await check('الزميل يشوف كود تسليم مسموح', async () => {
    const r = await as(U.s2, 'select id, code, shared_with_team from public.submissions where id = $1', [
      'e0000000-0000-4000-8000-000000000001',
    ]);
    assert(r.rowCount === 1, 'الزميل مش شايف التسليم المسموح');
    assert(r.rows[0].shared_with_team === true, 'العمود مش راجع صح');
    assert(typeof r.rows[0].code === 'string' && r.rows[0].code.length > 0, 'الكود مش راجع');
  });

  await check('ممنوع تراجع تسليم مش مسموح (حتى لو زميلك)', async () => {
    await expectDenied(U.s1,
      `insert into public.reviews (submission_id, reviewer_id, comment, rating)
       values ('e0000000-0000-4000-8000-000000000002', $1, 'مراجعة من غير سماح', 4)`, [U.s1]);
  });

  await check('الزميل يراجع حل زميله بعد ما صاحبه يسمح', async () => {
    // صاحب التسليم فتح المشاركة من الـ API (هنا بنعملها بـ superuser زي الـ API)
    await client.query(
      "update public.submissions set shared_with_team = true where id = 'e0000000-0000-4000-8000-000000000002'",
    );
    try {
      const r = await as(U.s1,
        `insert into public.reviews (submission_id, reviewer_id, comment, rating)
         values ('e0000000-0000-4000-8000-000000000002', $1, 'مراجعة من زميل في نفس الفريق', 5)`, [U.s1]);
      assert(r.rowCount === 1, 'المراجعة ما اشتغلتش بعد السماح');
    } finally {
      await client.query(
        "update public.submissions set shared_with_team = false where id = 'e0000000-0000-4000-8000-000000000002'",
      );
    }
  });

  await check('الطالب مايغيّرش إعداد المشاركة من العميل', async () => {
    // السماح بيتغيّر من الـ API بمفتاح السيرفر بس، زي الـ verdict:
    // إما صلاحية الكتابة مرفوضة خالص، أو الـ update بيرجع صفر صفوف.
    let blocked = false;
    try {
      const r = await as(U.s1, 'update public.submissions set shared_with_team = false where id = $1', [
        'e0000000-0000-4000-8000-000000000001',
      ]);
      blocked = r.rowCount === 0;
    } catch (err) {
      blocked = err.code === '42501';
    }
    assert(blocked, 'الطالب عدّل إعداد المشاركة من العميل');
  });

  await check('ممنوع تراجع حل نفسك', async () => {
    await expectDenied(U.s1,
      `insert into public.reviews (submission_id, reviewer_id, comment, rating)
       values ('e0000000-0000-4000-8000-000000000001', $1, 'بقيّم نفسي', 5)`, [U.s1]);
  });

  await check('ممنوع تراجع حل حد مش في فريقك', async () => {
    await expectDenied(U.s4,
      `insert into public.reviews (submission_id, reviewer_id, comment, rating)
       values ('e0000000-0000-4000-8000-000000000001', $1, 'مراجعة من برة الفريق', 1)`, [U.s4]);
  });

  await check('ممنوع تعمل مراجعة باسم حد تاني', async () => {
    await expectDenied(U.s2,
      `insert into public.reviews (submission_id, reviewer_id, comment, rating)
       values ('e0000000-0000-4000-8000-000000000002', $1, 'مراجعة باسم حد تاني', 1)`, [U.s1]);
  });

  // ===========================================================================
  // similarity + audit
  // ===========================================================================
  await check('الطالب مايشوفش تقارير التشابه', async () => {
    const c = await count(U.s1, 'select count(*) from public.submission_similarity');
    assert(c === 0, `المتوقع 0، طلع ${c}`);
  });

  await check('مدرب صاحب التسليم يشوف تقرير التشابه', async () => {
    const c = await count(U.coach1, 'select count(*) from public.submission_similarity');
    assert(c === 1, `المتوقع 1، طلع ${c}`);
  });

  await check('اللوج الأمني مقفول تمامًا على العميل', async () => {
    await expectDenied(U.s1, 'select count(*) from public.audit_log');
  });

  await check('حتى الأدمن مايقراش اللوج من دور العميل (بيتقرأ بمفتاح السيرفر)', async () => {
    await expectDenied(U.admin, 'select count(*) from public.audit_log');
    // وبمفتاح السيرفر (service_role) بيتقرأ عادي:
    const r = await client.query('select count(*) from public.audit_log');
    assert(Number(r.rows[0].count) === 1, 'اللوج مش موجود للسيرفر');
  });

  // Compare-and-set claims and fencing, on actual Postgres rather than a mock.
  // This is a disposable synthetic row in the existing DB test harness.
  await check('judge lease: concurrent claims and stale result fencing', async () => {
    const id = 'e0000000-0000-4000-8000-000000000009';
    const first = '2026-12-08T00:00:00.000Z';
    const second = '2026-12-08T00:00:00.001Z';
    const replacement = '2026-12-08T00:03:00.000Z';
    const cutoff = (timestamp) => new Date(Date.parse(timestamp) - 120_000).toISOString();
    // Equivalent to the conditional PostgREST UPDATEs in server/src/judge/lease.js.
    const claim = (db, at) => db.query(
      "update public.submissions set judged_at = $2 where id = $1 and verdict = 'pending' and (judged_at is null or judged_at < $3) returning id",
      [id, at, cutoff(at)],
    );
    const finish = (db, owner, verdict, at) => db.query(
      "update public.submissions set verdict = $3, judged_at = $4 where id = $1 and verdict = 'pending' and judged_at = $2 returning id",
      [id, owner, verdict, at],
    );
    let peer;
    let inserted = false;
    try {
      await client.query(
        "insert into public.submissions (id, user_id, problem_id, language, code, verdict) values ($1, $2, $3, 'cpp', 'int main(){}', 'pending')",
        [id, U.s1, 'b0000000-0000-4000-8000-000000000001'],
      );
      inserted = true;
      peer = url ? new Client({ connectionString: url }) : embedded.getPgClient();
      await peer.connect();
      const race = await Promise.all([claim(client, first), claim(peer, second)]);
      assert(race[0].rowCount + race[1].rowCount === 1, 'expected exactly one claimant');
      const original = race[0].rowCount === 1 ? first : second;
      assert((await claim(peer, replacement)).rowCount === 1, 'expired claim was not recovered');
      assert((await finish(client, original, 'internal_error', replacement)).rowCount === 0, 'stale worker wrote an error');
      assert((await finish(peer, replacement, 'accepted', '2026-12-08T00:03:00.001Z')).rowCount === 1, 'current owner failed to finalize');
      assert((await finish(client, original, 'wrong_answer', '2026-12-08T00:03:00.002Z')).rowCount === 0, 'stale worker overwrote terminal result');
      const row = await client.query('select verdict from public.submissions where id = $1', [id]);
      assert(row.rows[0].verdict === 'accepted', 'final verdict changed');
    } finally {
      try { await peer?.end(); } finally {
        if (inserted) await client.query('delete from public.submissions where id = $1', [id]);
      }
    }
  });

  await check('distributed judge queue is not callable/readable by clients', async () => {
    await expectDenied(U.s1, 'select * from public.judge_leases');
    await expectDenied(U.s1, 'select * from public.judge_queue_control');
    await expectDenied(U.s1, 'select * from public.claim_judge_job(null)');
    await expectDenied('anon', 'select public.judge_queue_stats()');
    await client.query('begin');
    try {
      await client.query('set local role service_role');
      const result = await client.query('select public.judge_queue_stats() as stats');
      assert(typeof result.rows[0].stats.global_limit === 'number', 'service role cannot use queue RPC');
    } finally {
      await client.query('rollback');
    }
  });

  await check('distributed queue: global cap, restart, fencing, renewal, offline load', async () => {
    const openPeer = async () => {
      const peer = url ? new Client({ connectionString: url }) : embedded.getPgClient();
      await peer.connect();
      try {
        await peer.query('set role service_role');
        return peer;
      } catch (error) {
        await peer.end();
        throw error;
      }
    };
    await verifyDistributedQueue({
      client, openPeer, assert, userId: U.s1,
      problemId: 'b0000000-0000-4000-8000-000000000001',
    });
  });

  // ===========================================================================
  // التقرير
  // ===========================================================================
  const failed = results.filter((r) => !r.ok);
  for (const r of results) {
    console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.ok ? '' : `\n     → ${r.error}`}`);
  }
  console.log(`\n${results.length - failed.length}/${results.length} اختبار عدّى`);
  if (failed.length) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error('فشل التشغيل:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try { await client?.end(); } catch { /* ignore */ }
    await stopDb();
  });
