import test from 'node:test';
import assert from 'node:assert/strict';

import { boardState } from './boardState.js';

test('لوحة موجودة = جاهزة مهما كانت الحالة التانية', () => {
  assert.equal(boardState({ hasBoard: true }), 'ready');
  assert.equal(boardState({ hasBoard: true, errorStatus: 500, signedIn: true }), 'ready');
});

test('فشل الطلب مش زي إن محدش سلّم ولا زي الزائر', () => {
  assert.equal(boardState({ hasBoard: false, errorStatus: 500, signedIn: true }), 'failed');
  assert.equal(boardState({ hasBoard: false, errorStatus: 503, signedIn: false }), 'failed');
  // 401 معناها فعلًا مش مسجّل.
  assert.equal(boardState({ hasBoard: false, errorStatus: 401, signedIn: false }), 'guest');
});

test('من غير خطأ: المسجّل اللي مفيش لوحة عنده حالة فشل، والزائر ضيف', () => {
  assert.equal(boardState({ hasBoard: false, errorStatus: null, signedIn: true }), 'failed');
  assert.equal(boardState({ hasBoard: false, errorStatus: null, signedIn: false }), 'guest');
  assert.equal(boardState(), 'guest');
});
