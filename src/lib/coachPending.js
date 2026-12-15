/**
 * «هل فيه طلب دور مدرب مستني موافقة؟»
 *
 * السيرفر بيرجّعه في /api/auth/me (coach_request_pending). بنحتفظ بالنتيجة
 * في موديول واحد عشان السايدبار وقائمة الموبايل مايعملوش نداءين لنفس الحاجة،
 * والملف الشخصي بيحدّثها أول ما الطالب يبعت طلب جديد.
 */
import { useEffect, useState } from 'react';
import { me } from './endpoints.js';

let cached = false;
let inflight = null;
const listeners = new Set();

function publish(value) {
  cached = value;
  for (const fn of listeners) fn(value);
}

/** الطالب بعت طلب دلوقتي → التنبيه يظهر فورًا من غير ما نستنى نداء تاني. */
export function markCoachPending(value = true) {
  publish(Boolean(value));
}

export function resetCoachPending() {
  publish(false);
}

async function load(force = false) {
  if (!force && inflight) return inflight;
  inflight = me()
    .then((data) => {
      publish(Boolean(data?.coach_request_pending));
      return cached;
    })
    .catch(() => cached)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useCoachPending(enabled) {
  const [pending, setPending] = useState(cached);

  useEffect(() => {
    listeners.add(setPending);
    if (enabled) load();
    return () => listeners.delete(setPending);
  }, [enabled]);

  return pending;
}
