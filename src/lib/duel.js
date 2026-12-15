/**
 * أدوات التحدي المباشر في الواجهة — دوال نقية بس (من غير React).
 *
 * كل الحسم في السيرفر؛ هنا بس عرض: التايمر، وترتيب اللاعبين، ووصف النتيجة.
 * الدوال هنا بتتختبر في node من غير متصفح (زي باقي ملفات lib).
 */

/** المدد المعروضة في الفورم (ثواني) — من 5 دقايق لحد ساعة. */
export const DUEL_DURATIONS = [300, 600, 900, 1800, 3600];

/** تنسيق التايمر: m:ss، وبيزيد ساعة بس لما يعديها. */
export function formatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

/** وصف المدة في الفورم: "15 دقيقة" / "ساعة". */
export function durationLabelKey(seconds) {
  if (seconds >= 3600) return 'ساعة';
  return '{n} دقيقة';
}

/**
 * نبرة الحالة للعرض: شغال / مستني / خلص / مقفول.
 * بتتحكم في لون البادج بس — مفيش أي حركة أو وميض في التحدي.
 */
export function duelTone(status) {
  if (status === 'active') return 'live';
  if (status === 'waiting') return 'wait';
  if (status === 'finished') return 'done';
  return 'muted';
}

/** اللاعبين بترتيب ثابت (صاحب التحدي الأول) عشان الصفحة ما ترقصش مع التحديث. */
export function orderedPlayers(view) {
  const players = Array.isArray(view?.players) ? view.players : [];
  const host = players.find((player) => player.side === 'host') ?? null;
  const guest = players.find((player) => player.side === 'guest') ?? null;
  return [host, guest].filter(Boolean);
}

/**
 * نتيجة التحدي من وجهة نظر المستخدم الحالي: فوز/خسارة/تعادل، أو null لو
 * لسه مفيش نتيجة. الاعتماد على winner_id الجاي من السيرفر مش على المقارنة.
 */
export function duelVerdict(view, meId) {
  if (!view || !view.result) return null;
  if (view.result === 'draw') return { kind: 'draw', winner: null };

  const winner = orderedPlayers(view).find((player) => player.is_winner) ?? null;
  if (!winner) return { kind: 'draw', winner: null };
  const mine = Boolean(meId) && winner.id === meId;
  return { kind: mine ? 'win' : 'loss', winner };
}

/** نسبة ما فات من وقت التحدي (0-100) — للشريط الثابت، من غير أنيميشن. */
export function progressPct(view) {
  const duration = Number(view?.duration_seconds) || 0;
  if (!duration) return 0;
  const elapsed = Number(view?.elapsed_ms) || 0;
  return Math.max(0, Math.min(100, Math.round((elapsed / (duration * 1000)) * 100)));
}

/** نص حالة اللاعب: بيحل / حل / لسه مبدأش — مفتاح ترجمة جاهز للعرض. */
export function playerStateKey(player, view) {
  if (!player) return 'لسه مبدأش';
  if (player.solved) return 'حلّها في {time}';
  if (view?.status === 'active') {
    return player.attempts > 0 ? 'جرّب {n} مرة ولسه' : 'بيحل دلوقتي';
  }
  if (view?.status === 'finished') return 'مسلّمش حل صح';
  return 'مستني البداية';
}
