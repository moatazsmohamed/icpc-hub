/**
 * هوك تحميل البيانات: بينادي الـ API، ولو الـ API مش متاح بيرجع للبيانات
 * التجريبية (fallback) عشان العرض ما يقعش. كل صفحة بتعرف منه:
 *   data    → الشكل اللي الصفحة بتعرضه
 *   source  → 'api' ولا 'demo'
 *   error   → آخر خطأ (لو فيه) عشان الصفحة تقدر تقول السبب
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { setDataSource } from './mode.js';

const FALLBACK_CODES = new Set([
  'unauthorized',
  'forbidden',
  'not_found',
  'too_many_requests',
  'error',
  'internal_error',
]);

function shouldFallback(error) {
  // أي خطأ غير فاليديشن (400) معناه إن البيانات الحقيقية مش في المتناول
  return !(error && error.status === 400);
}

export function useResource(load, { fallback = null, deps = [], enabled = true, pollMs = 0 } = {}) {
  const [state, setState] = useState({
    data: null,
    source: 'loading',
    loading: true,
    error: null,
  });

  const loadRef = useRef(load);
  loadRef.current = load;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setState((prev) => ({ ...prev, loading: prev.data == null }));
    try {
      const data = await loadRef.current();
      if (!mounted.current) return;
      setState({ data, source: 'api', loading: false, error: null });
      setDataSource('api');
    } catch (error) {
      if (!mounted.current) return;
      const fb = typeof fallbackRef.current === 'function' ? fallbackRef.current(error) : fallbackRef.current;
      const canFallback = fb != null && shouldFallback(error);
      if (canFallback) {
        setState({ data: fb, source: 'demo', loading: false, error });
        setDataSource('demo');
      } else {
        setState({ data: fb ?? null, source: 'api', loading: false, error });
        setDataSource('api');
      }
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableRun = useCallback(() => run(), [run]);

  useEffect(() => {
    if (!enabled) return undefined;
    run();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  useEffect(() => {
    if (!pollMs || !enabled) return undefined;
    const timer = setInterval(() => run({ silent: true }), pollMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pollMs, enabled, ...deps]);

  return { ...state, reload: stableRun };
}

/** حالة تسجيل الدخول: توكن موجود؟ ولا إحنا في وضع الديمو؟ */
export function useAuthState() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const onChange = () => setTick((v) => v + 1);
    window.addEventListener('icpc:session', onChange);
    return () => window.removeEventListener('icpc:session', onChange);
  }, []);
  return tick;
}

/** polling قصير لانتظار نتيجة الـ judge */
export async function pollUntil(fn, { intervalMs = 1000, timeoutMs = 90000, shouldStop = () => false } = {}) {
  const startedAt = Date.now();
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const value = await fn();
    if (shouldStop(value)) return value;
    if (Date.now() - startedAt > timeoutMs) return value;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
