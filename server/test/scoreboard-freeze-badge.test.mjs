/**
 * شارة التجميد في لوحة النتائج.
 *
 * العطل القديم: السيرفر كان بيرجّع frozen = true لأي زائر طول ما المسابقة
 * شغالة، فالجولة كانت بتظهر «مجمّد» من أول دقيقة قبل ما نافذة التجميد تبدأ
 * أصلاً. الاختبارات دي بتثبّت المعنى الصح: الشارة بتقول «مجمّد» بس لما
 * الوقت يعدّي (النهاية − freeze_minutes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { freezeActive } from '../src/lib/scoreboard.js';

const contest = {
  start_time: '2026-12-16T18:00:00Z',
  end_time: '2026-12-20T21:59:00Z',
  freeze_minutes: 60,
};

test('جولة شغالة لسه في نصها = مش مجمّدة', () => {
  assert.equal(freezeActive({ contest, now: new Date('2026-12-17T10:00:00Z') }), false);
});

test('قبل نافذة التجميد بدقيقة = لسه مش مجمّدة', () => {
  assert.equal(freezeActive({ contest, now: new Date('2026-12-20T20:58:00Z') }), false);
});

test('جوه نافذة التجميد = مجمّدة', () => {
  assert.equal(freezeActive({ contest, now: new Date('2026-12-20T21:10:00Z') }), true);
});

test('بعد نهاية المسابقة = مش مجمّدة (النتايج بتتفتح)', () => {
  assert.equal(freezeActive({ contest, now: new Date('2026-12-21T00:00:00Z') }), false);
});

test('مسابقة من غير تجميد = مش مجمّدة أبدًا', () => {
  const noFreeze = { ...contest, freeze_minutes: 0 };
  assert.equal(freezeActive({ contest: noFreeze, now: new Date('2026-12-20T21:30:00Z') }), false);
});
