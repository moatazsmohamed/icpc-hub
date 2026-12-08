/**
 * مصدر البيانات الحالي — عشان الشريط العلوي يوضّح للمستخدم إن الأرقام جاية
 * من الـ API، من غير ما كل صفحة تبلغه بنفسها.
 */

import { useSyncExternalStore } from 'react';

let source = 'unknown'; // 'api' | 'unknown'
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setDataSource(next) {
  if (next === source) return;
  source = next;
  listeners.forEach((listener) => listener());
}

export function useDataSource() {
  return useSyncExternalStore(
    subscribe,
    () => source,
    () => 'unknown',
  );
}
