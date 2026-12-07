/**
 * التلميحات: مين فتح إيه، والسيرفر هو المصدر الوحيد للحقيقة.
 *
 * المشكلة اللي الملف ده بيقفلها (من مراجعة Hyv):
 *   صفحة المسألة كانت بترجّع كل التلميحات بنصوصها مرة واحدة، والعميل هو اللي
 *   بيبعت `hint_level` مع التسليم. يعني أي طالب يقدر يقرا كل التلميحات ويبعت
 *   0 → مفيش خصم. الخصم كان بيعتمد على رقم جاي من المتصفح.
 *
 * الحل:
 *   • `GET /api/problems/:slug` بيرجّع التلميحات اللي اتفتحت بس (نصها)، مع
 *     العدد الكلي ونسبة الخصم الحالية.
 *   • `POST /api/problems/:slug/hints` بيفتح تلميح واحد (اللي بعده) وبيسجّله
 *     في `audit_log` بمفتاح السيرفر — مفيش طريق للعميل يكتب السجل ده (RLS
 *     مقفولة عليه، شوف 0002_rls.sql).
 *   • عند التسليم، `hint_level` بيتقرا من السجل ده مش من الـ body.
 */
import { applyHintPenalty } from './scoring.js';

export const HINT_ACTION = 'hint.opened';

/** أعلى مستوى تلميح اتفتح من سجلات السيرفر (مش من العميل). */
export function openedLevelFromRecords(records) {
  let max = 0;
  for (const row of records ?? []) {
    const level = Number(row?.meta?.level ?? row?.level ?? 0);
    if (Number.isInteger(level) && level > max) max = level;
  }
  return max;
}

/** المستوى اللي يتفتح بعد كده — أصغر مستوى أكبر من المفتوح، أو null. */
export function nextHintLevel({ hints, openedLevel = 0 }) {
  const levels = (hints ?? [])
    .map((hint) => Number(hint?.level))
    .filter((level) => Number.isInteger(level) && level > 0)
    .sort((a, b) => a - b);
  return levels.find((level) => level > openedLevel) ?? null;
}

/** نسبة الخصم الكلية لحد مستوى معين (نفس حساب النقاط في scoring.js). */
export function hintPenaltyPct(hints, level) {
  return applyHintPenalty(100, hints, level).penaltyPct;
}

/** التلميحات المفتوحة بس — اللي ليها الحق تظهر للطالب. */
export function openedHints(hints, level) {
  return (hints ?? []).filter((hint) => Number(hint.level) <= Number(level));
}

/** قراءة مستوى التلميح المفتوح لمستخدم على مسألة من audit_log. */
export async function loadOpenedLevel(supabase, { userId, problemId, limit = 20 }) {
  if (!userId || !problemId) return 0;
  const { data, error } = await supabase
    .from('audit_log')
    .select('meta')
    .eq('user_id', userId)
    .eq('action', HINT_ACTION)
    .eq('target', problemId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return openedLevelFromRecords(data);
}
