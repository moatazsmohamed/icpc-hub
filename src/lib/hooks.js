/**
 * هوك تحميل البيانات: بينادي الـ API وبيرجّع:
 *   data    → الشكل اللي الصفحة بتعرضه
 *   source  → 'api' بعد أول تحميل ناجح
 *   error   → آخر خطأ (لو فيه) عشان الصفحة تقدر تقول السبب
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { setDataSource } from './mode.js';
import { pollAllowed } from './visibility.js';

export function useResource(load, { deps = [], enabled = true, pollMs = 0 } = {}) {
  const [state, setState] = useState({
    data: null,
    source: 'loading',
    loading: true,
    error: null,
  });

  const loadRef = useRef(load);
  loadRef.current = load;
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
      setState((prev) => ({ data: prev.data, source: 'api', loading: false, error }));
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
    // التاب المخفي ما بيسألش: الرد محدش شايفه، وكل نداء تنفيذ دالة على
    // السيرفر. أول ما يرجع ظاهر بنحدّث مرة واحدة بدل ما نستنى الدورة.
    const timer = setInterval(() => {
      if (pollAllowed(document.visibilityState)) run({ silent: true });
    }, pollMs);
    const onVisible = () => {
      if (pollAllowed(document.visibilityState)) run({ silent: true });
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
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
