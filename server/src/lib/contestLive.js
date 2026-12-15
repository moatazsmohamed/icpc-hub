/**
 * البالونات + لوحة قائد الفريق أثناء المسابقة — منطق بحت من غير I/O.
 *
 * البالونات: في ICPC البالون معناه «فريق حل المسألة لأول مرة». هنا بنحسب
 * قائمة البالونات المستحقة من التسليمات نفسها (أول قبول لكل فريق/مسألة)،
 * ولون البالون بيتحدد من المسألة، والحالة (مستحق/اتسلّم) بتيجي مع الصف.
 *
 * لوحة القائد: مين شغال على إيه دلوقتي، إيه «المسألة المصيدة» (أكتر محاولات
 * وأقل نسبة حل)، واقتراح إعادة توزيع — كله من التسليمات والوقت الحالي.
 */

export const BALLOON_COLORS = ['#e5484d', '#3ddc97', '#7aa2f7', '#ffb020', '#a78bfa', '#22d3ee', '#f472b6'];

/** لون ثابت لكل مسألة (حسب ترتيب المسائل في المسابقة). */
export function balloonColorFor(problemIndex) {
  if (!Number.isFinite(problemIndex) || problemIndex < 0) return BALLOON_COLORS[0];
  return BALLOON_COLORS[problemIndex % BALLOON_COLORS.length];
}

/**
 * البالونات المستحقة.
 * @param {object[]} submissions صفوف فيها: id, user_id, team_id?, problem_id, verdict, created_at
 * @param {object}   opts        { problemOrder: [problem_id...], delivered: Set<`${team}|${problem}`> }
 */
export function balloonQueue(submissions = [], { problemOrder = [], delivered = new Set() } = {}) {
  const seen = new Set();
  const balloons = [];
  const sorted = [...submissions].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  for (const s of sorted) {
    if (s.verdict !== 'accepted') continue;
    const team = s.team_id ?? s.user_id;
    if (!team) continue;
    const key = `${team}|${s.problem_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const index = problemOrder.indexOf(s.problem_id);
    balloons.push({
      key,
      team_id: team,
      problem_id: s.problem_id,
      submission_id: s.id,
      accepted_at: s.created_at,
      color: balloonColorFor(index),
      status: delivered.has(key) ? 'delivered' : 'pending',
    });
  }
  return balloons.sort((a, b) => new Date(a.accepted_at).getTime() - new Date(b.accepted_at).getTime());
}

/** إحصاء كل مسألة: محاولات، قبول، ونسبة الحل. */
export function problemStats(submissions = []) {
  const map = new Map();
  for (const s of submissions) {
    const row = map.get(s.problem_id) ?? { problem_id: s.problem_id, attempts: 0, accepted: 0, teams: new Set() };
    row.attempts += 1;
    if (s.verdict === 'accepted') {
      row.accepted += 1;
      row.teams.add(s.team_id ?? s.user_id);
    }
    map.set(s.problem_id, row);
  }
  return [...map.values()].map((r) => ({
    problem_id: r.problem_id,
    attempts: r.attempts,
    accepted: r.accepted,
    solved_teams: r.teams.size,
    solve_rate: r.attempts ? r.accepted / r.attempts : 0,
  }));
}

/**
 * المسألة المصيدة: أكتر محاولات وأقل نسبة حل (ومحاولات كفاية عشان الحكم يبقى
 * معتبر — مش مسألة حد جرّبها مرة واحدة).
 */
export function trapProblem(submissions = [], { minAttempts = 4 } = {}) {
  const candidates = problemStats(submissions).filter((p) => p.attempts >= minAttempts);
  if (!candidates.length) return null;
  return candidates.sort((a, b) => a.solve_rate - b.solve_rate || b.attempts - a.attempts)[0];
}

/**
 * لوحة القائد: مين واقف على إيه دلوقتي.
 * @param {object[]} submissions
 * @param {object}   opts { now, activeWindowMinutes, members: [{id, name}] }
 */
export function captainBoard(submissions = [], { now = Date.now(), activeWindowMinutes = 25, members = [] } = {}) {
  const t = typeof now === 'number' ? now : new Date(now).getTime();
  const windowMs = activeWindowMinutes * 60 * 1000;
  const names = new Map(members.map((m) => [m.id, m.name ?? m.id]));

  const byMember = new Map();
  for (const m of members) byMember.set(m.id, { member_id: m.id, name: names.get(m.id), on: null, last_at: null, attempts: 0, accepted: 0 });

  for (const s of submissions) {
    const owner = s.user_id;
    const row = byMember.get(owner);
    if (!row) continue;
    row.attempts += 1;
    if (s.verdict === 'accepted') row.accepted += 1;
    const at = new Date(s.created_at).getTime();
    if (Number.isFinite(at) && (!row.last_at || at > new Date(row.last_at).getTime())) {
      row.last_at = s.created_at;
      row.on = s.problem_id;
    }
  }

  const rows = [...byMember.values()].map((r) => {
    const idleMs = r.last_at ? t - new Date(r.last_at).getTime() : Infinity;
    return {
      ...r,
      active: idleMs <= windowMs,
      idle_minutes: Number.isFinite(idleMs) ? Math.round(idleMs / 60000) : null,
    };
  });

  const trap = trapProblem(submissions);
  const coverage = new Map();
  for (const r of rows) {
    if (!r.on) continue;
    coverage.set(r.on, (coverage.get(r.on) ?? 0) + 1);
  }

  const advice = [];
  const idle = rows.filter((r) => r.active === false);
  if (idle.length) {
    advice.push(`${idle.length} عضو مش شغال على حاجة دلوقتي — وزّع عليه مسألة.`);
  }
  for (const [problemId, count] of coverage) {
    if (count > 1) advice.push(`${count} أعضاء على نفس المسألة (${problemId}) — واحد يكفي، والباقي يروح لمسألة تانية.`);
  }
  if (trap) {
    advice.push(
      `المسألة المصيدة عندها ${trap.attempts} محاولة ونسبة حل ${Math.round(trap.solve_rate * 100)}% — سيبوا حد عليها بس، ومتفضوش وقتكم كلها فيها.`,
    );
  }
  if (!advice.length) advice.push('التوزيع الحالي متوازن — مفيش اقتراح تغيير.');

  return { members: rows, trap, coverage: [...coverage.entries()].map(([problem_id, count]) => ({ problem_id, count })), advice };
}
