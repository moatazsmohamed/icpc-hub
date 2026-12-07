/**
 * مصدر البيانات الحالي (API حقيقي ولا وضع الديمو) — عشان الشريط العلوي
 * يوضّح للمستخدم هو شايف إيه، من غير ما كل صفحة تبلغه بنفسها.
 */

import { useSyncExternalStore } from 'react';

let source = 'unknown'; // 'api' | 'demo' | 'unknown'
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
