/**
 * بناء عناصر الـ feed بتاع المحاكاة — دالة نقية (بدون I/O) عشان تتختبر.
 *
 * الثغرة اللي بتتقفل هنا (من مراجعة Hyv):
 *   الـ feed كان بيرجّع نتايج التسليمات لحظيًا، والـ scoreboard كان بيحترم
 *   الـ freeze. يعني أي حد مسجل كان يشوف نتايج الفرق التانية في آخر دقايق
 *   المسابقة — والـ freeze ملوش لازمة. دلوقتي الاتنين بيسألوا نفس الدالة
 *   `freezeCutoff` في scoreboard.js.
 */
import { freezeCutoff, formatMinutes } from './scoreboard.js';

/**
 * آخر لحظة مسموح تظهر في الـ feed كـ ISO، أو null لو مفيش قطع.
 *
 * ليه في الداتابيز مش بعد الجلب؟ عشان الاستعلام بياخد آخر ٦٠ صف بس. لو الستين
 * صف الجداد كلهم جوه نافذة الـ freeze، الفلترة بعد الجلب كانت هتطلع قايمة فاضية
 * لغير الأدمن رغم إن فيه تسليمات ظاهرة قبلهم. القطع في الاستعلام نفسه بيخلي
 * الستين صف دول آخر ٦٠ صف **ظاهرين**.
 */
export function feedCutoffIso({ contest, isAdmin = false, now = new Date() } = {}) {
  const cutoff = freezeCutoff({ contest, isAdmin, now });
  if (!Number.isFinite(cutoff)) return null;
  return new Date(cutoff).toISOString();
}

export function buildFeedItems({
  contest,
  links = [],
  submissions = [],
  teams = [],
  members = [],
  users = [],
  isAdmin = false,
  now = new Date(),
  limit = 20,
}) {
  const cutoff = freezeCutoff({ contest, isAdmin, now });
  const start = new Date(contest.start_time).getTime();

  const codeOf = new Map(links.map((link) => [link.problem_id, link.code]));
  const teamOfUser = new Map(members.map((m) => [m.user_id, m.team_id]));
  const teamName = new Map(teams.map((team) => [team.id, team.name]));
  // المشارك الفردي بيظهر باسمه بدل «فريق» المبهم.
  const userName = new Map(users.map((u) => [u.id, u.name || (u.handle ? `@${u.handle}` : 'مشارك فردي')]));

  // الأحدث الأول، وبعد فلتر الـ freeze — التسليمات بعد الـ cutoff مش موجودة
  // أصلًا بالنسبة لغير الأدمن.
  const visible = submissions
    .filter((row) => new Date(row.created_at).getTime() <= cutoff)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // أول قبول لكل مسألة = أول صف accepted في ترتيب الوقت (الأقدم) بين الظاهرين بس
  const firstAccepted = new Map();
  for (const row of [...visible].reverse()) {
    if (row.verdict !== 'accepted') continue;
    if (!firstAccepted.has(row.problem_id)) firstAccepted.set(row.problem_id, row.id);
  }

  const items = visible
    .filter((row) => row.verdict === 'accepted' || row.verdict === 'wrong_answer')
    .slice(0, limit)
    .map((row) => {
      const minutes = Math.max(0, Math.round((new Date(row.created_at).getTime() - start) / 60000));
      return {
        team: teamName.get(teamOfUser.get(row.user_id)) ?? userName.get(row.user_id) ?? 'فريق',
        code: codeOf.get(row.problem_id) ?? '?',
        verdict: row.verdict,
        minutes,
        display: formatMinutes(minutes),
        is_first: row.verdict === 'accepted' && firstAccepted.get(row.problem_id) === row.id,
        at: row.created_at,
      };
    });

  return { items, cutoff };
}
