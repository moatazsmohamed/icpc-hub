import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * الجلسة لازم تفضل بعد الدخول في ٣ حالات تخزين مختلفة، وأهمها الحالة اللي
 * كان فيها المستخدم بيدخل ويرجع لصفحة الدخول تاني: متصفح بيمنع التخزين.
 */

function fakeStore() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map),
  };
}

function blockedStore() {
  const boom = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  return { getItem: boom, setItem: boom, removeItem: boom };
}

function useWindow(local, session) {
  globalThis.window = { localStorage: local, sessionStorage: session };
}

const { getSession, saveSession, clearSession, getAccessToken, currentUser } = await import('./session.js');

const sample = {
  access_token: 'tok-1',
  refresh_token: 'ref-1',
  expires_at: 1796824009,
  user: { id: 'u-1', name: 'Test', role: 'student' },
};

test('التخزين الدائم شغال: الجلسة بتتحفظ في localStorage (تاب جديد بيلاقيها)', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample);

  assert.deepEqual(getSession(), sample);
  assert.equal(local.dump()['icpc.session'], JSON.stringify(sample), 'الجلسة لازم تتكتب في localStorage');
  assert.equal(getAccessToken(), 'tok-1');
  assert.equal(currentUser().id, 'u-1');
});

test('لو localStorage مقفول: بنكمل على sessionStorage', () => {
  const session = fakeStore();
  useWindow(blockedStore(), session);

  saveSession(sample);

  assert.deepEqual(getSession(), sample);
  assert.equal(session.dump()['icpc.session'], JSON.stringify(sample));
});

test('لو التخزين كله مقفول: الجلسة بتفضل في الذاكرة ومش بترجع لصفحة الدخول', () => {
  useWindow(blockedStore(), blockedStore());

  saveSession(sample);

  assert.deepEqual(getSession(), sample, 'الجلسة لازم تفضل متاحة في التاب الحالي');
  assert.equal(getAccessToken(), 'tok-1');
});

test('الجلسة اللي في التخزين بتتقرا حتى لو الذاكرة فاضية (تاب جديد)', () => {
  const local = fakeStore();
  useWindow(local, fakeStore());
  clearSession(); // الذاكرة فاضية، والتخزين فاضي
  local.setItem('icpc.session', JSON.stringify(sample));

  assert.deepEqual(getSession(), sample);
});

test('قيمة بايظة في التخزين مبتكسرش الصفحة', () => {
  const local = fakeStore();
  useWindow(local, fakeStore());
  clearSession();
  local.setItem('icpc.session', '{not json');

  assert.equal(getSession(), null);
  assert.equal(local.getItem('icpc.session'), null, 'القيمة البايظة لازم تتشال');
});

test('"افتكرني" متشال: الجلسة في sessionStorage بس ومش في localStorage', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample, { remember: false });

  assert.deepEqual(getSession(), sample, 'الجلسة شغالة في التاب الحالي');
  assert.equal(local.dump()['icpc.session'], undefined, 'مفيش نسخة دائمة في localStorage');
  assert.equal(session.dump()['icpc.session'], JSON.stringify(sample), 'الجلسة في sessionStorage بس');
});

test('تسجيل الخروج بيمسح الجلسة من كل الأماكن', () => {
  const local = fakeStore();
  const session = fakeStore();
  useWindow(local, session);

  saveSession(sample);
  clearSession();

  assert.equal(getSession(), null);
  assert.equal(local.dump()['icpc.session'], undefined);
  assert.equal(session.dump()['icpc.session'], undefined);
});
