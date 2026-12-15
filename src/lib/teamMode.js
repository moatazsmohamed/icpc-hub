/**
 * وضع الفريق — منطق الواجهة النقي (بدون React).
 *
 * الهدف: التحقق من فورم إنشاء المسابقة قبل ما يروح للسيرفر، ورسالة عربية
 * مفهومة بدل 400. السيرفر هو الحكم النهائي (zod في teamContestSchema)،
 * والقواعد هنا نفس حدوده بالظبط.
 */
import { fromDateTimeLocal, toDateTimeLocal } from './adminAdapters.js';

export const TEAM_CONTEST_MAX_PROBLEMS = 12;
export const TEAM_CONTEST_MIN_MINUTES = 10;
export const TEAM_CONTEST_MAX_MINUTES = 300;

/** المدد المعروضة في الفورم — جولة فريق عادية بين ساعة و٣ ساعات. */
export const DURATION_OPTIONS = [45, 60, 90, 120, 150, 180];

/** حالة المسابقة كنص عربي — المفتاح زي ما السيرفر بيرجّعه. */
export const STATUS_LABEL = {
  upcoming: 'لسه مابدأتش',
  live: 'شغالة الآن',
  ended: 'خلصت',
};

/** بداية مقترحة: بعد ١٠ دقايق، على أقرب ٥ دقايق — جاهزة للتعديل. */
export function suggestedStart(now = new Date()) {
  const date = new Date(now.getTime() + 10 * 60000);
  date.setSeconds(0, 0);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5);
  return toDateTimeLocal(date.toISOString());
}

/**
 * جسم إنشاء المسابقة + أول خطأ في الفورم (أو null).
 * الترتيب مهم: أول حاجة ناقصة هي اللي المستخدم بيشوفها.
 */
export function teamContestForm({ name, start, duration, problemIds } = {}, now = new Date()) {
  const cleanName = String(name ?? '').trim();
  const ids = [...new Set((problemIds ?? []).filter(Boolean))];
  const minutes = Number(duration);

  if (cleanName.length < 3) return { error: 'اسم المسابقة 3 حروف على الأقل' };
  if (cleanName.length > 80) return { error: 'اسم المسابقة أطول من 80 حرف' };

  const startIso = fromDateTimeLocal(start);
  if (!startIso) return { error: 'اختار وقت بداية صحيح' };
  if (Date.parse(startIso) + minutes * 60000 <= now.getTime()) {
    return { error: 'وقت المسابقة عدّى — اختار بداية جديدة' };
  }
  if (!Number.isFinite(minutes) || minutes < TEAM_CONTEST_MIN_MINUTES || minutes > TEAM_CONTEST_MAX_MINUTES) {
    return { error: 'المدة بين 10 دقايق و5 ساعات' };
  }
  if (ids.length === 0) return { error: 'اختار مسألة واحدة على الأقل' };
  if (ids.length > TEAM_CONTEST_MAX_PROBLEMS) {
    return { error: 'مسابقة الفريق 12 مسألة كحد أقصى' };
  }

  return {
    error: null,
    body: {
      name: cleanName,
      start_time: startIso,
      duration_minutes: minutes,
      problem_ids: ids,
    },
  };
}

/** إضافة/شيل مسألة من الاختيار مع حد أقصى 12. الاختيار بترتيبه = A، B، C… */
export function toggleProblem(selected = [], problemId) {
  if (!problemId) return { ids: selected, error: null };
  if (selected.includes(problemId)) {
    return { ids: selected.filter((id) => id !== problemId), error: null };
  }
  if (selected.length >= TEAM_CONTEST_MAX_PROBLEMS) {
    return { ids: selected, error: 'مسابقة الفريق 12 مسألة كحد أقصى' };
  }
  return { ids: [...selected, problemId], error: null };
}

/** حرف المسألة حسب ترتيب الاختيار (أول مسألة A). */
export function problemCode(index) {
  return String.fromCharCode(65 + Math.max(0, Math.min(index, 25)));
}

/** خلية الترتيب كنص: وقت الحل، أو عدد المحاولات الغلط، أو فاضي. */
export function boardCellText(cell) {
  if (!cell) return '';
  if (cell.status === 'solved') {
    const minutes = Math.max(0, Math.round(Number(cell.minutes) || 0));
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  if (cell.status === 'tried' && cell.attempts > 0) return `−${cell.attempts}`;
  return '';
}

/** عقوبة بالدقايق لشكل مقروء. */
export function penaltyText(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total === 0) return '0';
  return `${total}′`;
}

export const CAIRO_TZ = 'Africa/Cairo';

/** التاريخ بالعربي أو الإنجليزي، بتوقيت القاهرة زي باقي المنصة. */
export function dayText(iso, lang = 'ar') {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG', {
    timeZone: CAIRO_TZ,
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/** الساعة بتوقيت القاهرة، وبنفس لغة الواجهة (ص/م بالعربي، am/pm بالإنجليزي). */
export function clockText(iso, lang = 'ar') {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG', {
    timeZone: CAIRO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * الوقت المتبقي أو الباقي للبداية، مقسّم أجزاء.
 * النص النهائي بيتكوّن في الصفحة بـ t() عشان يتبع لغة الواجهة.
 */
export function countdownParts(contest, now = new Date()) {
  const start = Date.parse(contest?.start_time);
  const end = Date.parse(contest?.end_time);
  const at = now.getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const target = at < start ? start : end;
  const diff = Math.max(0, Math.round((target - at) / 60000));
  const days = Math.floor(diff / 1440);
  const hours = Math.floor((diff % 1440) / 60);
  const minutes = diff % 60;
  if (days >= 1) return { unit: 'days', days, hours, minutes };
  if (hours >= 1) return { unit: 'hours', days: 0, hours, minutes };
  return { unit: 'minutes', days: 0, hours: 0, minutes };
}
