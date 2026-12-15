import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SW_PATH,
  canRegisterServiceWorker,
  isOnline,
  registerServiceWorker,
  watchConnectivity,
} from './pwa.js';

function fakeNavigator({ onLine = true, register } = {}) {
  const nav = { onLine };
  if (register) nav.serviceWorker = { register };
  return nav;
}

test('التسجيل بيحصل في الإنتاج بس، وبمسار الـ service worker الصح', async () => {
  const calls = [];
  const browser = fakeNavigator({ register: async (path, options) => calls.push([path, options]) });

  const dev = registerServiceWorker({ browser, env: { PROD: false } });
  assert.equal(dev, null);
  assert.deepEqual(calls, []);

  const registered = registerServiceWorker({ browser, env: { PROD: true } });
  assert.ok(registered instanceof Promise);
  await registered;
  assert.deepEqual(calls, [[SW_PATH, { scope: '/' }]]);
});

test('متصفح من غير دعم أو تسجيل بيفشل مابيكسرش الصفحة', async () => {
  assert.equal(canRegisterServiceWorker(null), false);
  assert.equal(canRegisterServiceWorker({}), false);
  assert.equal(registerServiceWorker({ browser: {}, env: { PROD: true } }), null);

  const failing = fakeNavigator({
    register: () => {
      throw new Error('blocked');
    },
  });
  assert.equal(registerServiceWorker({ browser: failing, env: { PROD: true } }), null);

  const rejected = fakeNavigator({ register: async () => Promise.reject(new Error('nope')) });
  assert.equal(await registerServiceWorker({ browser: rejected, env: { PROD: true } }), null);
});

test('حالة الاتصال: onLine:false بس هي الأوفلاين', () => {
  assert.equal(isOnline(fakeNavigator({ onLine: true })), true);
  assert.equal(isOnline(fakeNavigator({ onLine: false })), false);
  assert.equal(isOnline({}), true);
  assert.equal(isOnline(undefined), true);
});

test('متابعة الاتصال: بتبلّغ فورًا وبتشيل نفسها', () => {
  const browser = fakeNavigator({ onLine: false });
  const listeners = new Map();
  const target = {
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  };

  const seen = [];
  const stop = watchConnectivity({ browser, target, onChange: (online) => seen.push(online) });
  assert.deepEqual(seen, [false], 'لازم تبلّغ بالحالة الحالية على طول');

  browser.onLine = true;
  listeners.get('online')();
  assert.deepEqual(seen, [false, true]);

  stop();
  assert.equal(listeners.size, 0, 'بعد الإلغاء مفيش مستمعين فاضلين');
});

test('من غير أي كائن اتصال، المتابعة بترجع دالة إلغاء آمنة', () => {
  const stop = watchConnectivity({ browser: { onLine: true }, target: null, onChange: () => {} });
  assert.equal(typeof stop, 'function');
  stop();
});
