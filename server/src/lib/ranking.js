/**
 * الترتيب — دوال نقية (بدون I/O) عشان تتختبر لوحدها.
 *
 * المقياس: عدد المسائل المختلفة اللي ليها تسليم مقبول. مش عدد التسليمات،
 * ومش النقاط — عشان حل مسألة مرتين ما يرفعش الترتيب.
 */

/** ترتيب الطلاب: بيرجع ترتيب المستخدم الحالي + أول N. */
export function userLeaderboard(submissions, { totalUsers = 0, userId = null, top = 10 } = {}) {
  const solvedByUser = new Map();
  for (const sub of submissions ?? []) {
    if (sub.verdict !== 'accepted') continue;
    const set = solvedByUser.get(sub.user_id) ?? new Set();
    set.add(sub.problem_id);
    solvedByUser.set(sub.user_id, set);
  }

  const rows = [...solvedByUser.entries()]
    .map(([user_id, problems]) => ({ user_id, solved: problems.size }))
    .sort((a, b) => b.solved - a.solved || String(a.user_id).localeCompare(String(b.user_id)));

  const index = userId ? rows.findIndex((row) => row.user_id === userId) : -1;

  return {
    total_users: totalUsers || rows.length,
    me: {
      rank: index >= 0 ? index + 1 : null,
      solved: index >= 0 ? rows[index].solved : 0,
      total: totalUsers || rows.length,
    },
    top: rows.slice(0, top).map((row, i) => ({ rank: i + 1, user_id: row.user_id, solved: row.solved })),
  };
}

/** ترتيب الفرق: كل فريق بعدد المسائل المختلفة اللي حلّها أعضاؤه. */
export function teamLeaderboard({ submissions = [], members = [], teams = [], teamId = null }) {
  const userTeam = new Map();
  for (const member of members) userTeam.set(member.user_id, member.team_id);

  const solvedByTeam = new Map(teams.map((team) => [team.id, new Set()]));
  for (const sub of submissions) {
    if (sub.verdict !== 'accepted') continue;
    const id = userTeam.get(sub.user_id);
    if (!id || !solvedByTeam.has(id)) continue;
    solvedByTeam.get(id).add(sub.problem_id);
  }

  const rows = [...solvedByTeam.entries()]
    .map(([id, problems]) => ({ team_id: id, solved: problems.size }))
    .sort((a, b) => b.solved - a.solved || String(a.team_id).localeCompare(String(b.team_id)));

  const index = teamId ? rows.findIndex((row) => row.team_id === teamId) : -1;

  return {
    rank: index >= 0 ? index + 1 : null,
    rank_total: rows.length,
    solved: index >= 0 ? rows[index].solved : 0,
  };
}
