/**
 * حساب الـ scoreboard بنمط ICPC — دالة نقية (بدون أي I/O) عشان تتختبر لوحدها.
 *
 * القواعد:
 *   • المسألة تتحسب "محلولة" لو فيه تسليم accepted.
 *   • وقت المسألة = دقايق من بداية المسابقة لأول قبول.
 *   • كل محاولة غلط قبل القبول = +20 دقيقة عقوبة.
 *   • الـ freeze: أثناء المسابقة، أي تسليم بعد (النهاية - freeze_minutes) مايظهرش
 *     في الترتيب — بيظهر للأدمن بس. بعد ما المسابقة تخلص، كله بيظهر.
 *   • الترتيب: عدد المسائل المحلولة تنازليًا، وبعدها العقوبة تصاعديًا.
 */
/**
 * آخر لحظة مسموح تظهر في الترتيب أو في الـ feed.
 *
 * الـ freeze: آخر `freeze_minutes` من المسابقة نتايجها مخفية عن غير الأدمن
 * لحد ما المسابقة تخلص. الدالة دي هي المرجع الوحيد — الـ scoreboard والـ feed
 * بيسألوها، عشان مايحصلش تعارض (الـ feed كان بيوري كل حاجة أثناء الـ freeze).
 */
export function freezeCutoff({ contest, isAdmin = false, now = new Date() }) {
  const end = new Date(contest.end_time).getTime();
  const freezeAt = end - (contest.freeze_minutes ?? 0) * 60 * 1000;
  const contestEnded = new Date(now).getTime() >= end;
  return isAdmin || contestEnded ? Number.POSITIVE_INFINITY : freezeAt;
}

/**
 * هل نافذة التجميد شغالة دلوقتي؟
 *
 * الـ freeze بيبدأ في آخر freeze_minutes من المسابقة، مش من أول ثانية فيها.
 * الدالة دي هي المصدر الوحيد للرقم اللي الواجهة بتقرأه لشارة «مجمّد»، عشان
 * الشارة ما تقولش «مجمّد» على جولة شغالة لسه مابدأش تجميدها.
 */
export function freezeActive({ contest, now = new Date() }) {
  const freezeMinutes = contest.freeze_minutes ?? 0;
  if (freezeMinutes <= 0) return false;
  const end = new Date(contest.end_time).getTime();
  const nowMs = new Date(now).getTime();
  // بعد نهاية المسابقة التجميد بيفتح (زي freezeCutoff)، فمش «مجمّد».
  return nowMs >= end - freezeMinutes * 60 * 1000 && nowMs < end;
}

export function computeScoreboard({
  contest,
  problems,
  teams,
  members,
  submissions,
  // المستخدمين اللي سلّموا من غير فريق. من غيرهم الصفوف بتطلع فاضية تمامًا
  // لأي مسابقة سلّم فيها أفراد (وده اللي بيحصل في الديمو).
  users = [],
  isAdmin = false,
  now = new Date(),
}) {
  const start = new Date(contest.start_time).getTime();
  const cutoff = freezeCutoff({ contest, isAdmin, now });

  const userTeam = new Map();
  for (const m of members) userTeam.set(m.user_id, m.team_id);

  const visible = submissions
    .filter((s) => new Date(s.created_at).getTime() <= cutoff)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const perTeam = new Map();
  for (const team of teams) {
    perTeam.set(team.id, {
      team_id: team.id,
      team: team.name,
      university: team.university,
      solo: false,
      solved: 0,
      penalty: 0,
      cells: {},
    });
  }

  // الأفراد (من غير فريق) بياخدوا صف باسمهم — وإلا مسابقة كلها أفراد تطلع
  // scoreboard فاضي رغم إن فيه تسليمات.
  const userById = new Map(users.map((u) => [u.id, u]));
  const soloKey = (userId) => `solo:${userId}`;
  for (const sub of visible) {
    if (userTeam.has(sub.user_id)) continue;
    const key = soloKey(sub.user_id);
    if (perTeam.has(key)) continue;
    const user = userById.get(sub.user_id);
    perTeam.set(key, {
      team_id: null,
      team: user?.name || (user?.handle ? `@${user.handle}` : 'مشارك فردي'),
      university: null,
      solo: true,
      solved: 0,
      penalty: 0,
      cells: {},
    });
  }

  for (const sub of visible) {
    const teamId = userTeam.get(sub.user_id) ?? soloKey(sub.user_id);
    if (!perTeam.has(teamId)) continue;
    const row = perTeam.get(teamId);
    const cell = row.cells[sub.problem_id] ?? { status: 'tried', attempts: 0 };
    if (cell.status === 'solved') continue; // بعد القبول مفيش محاولات بتتحسب

    if (sub.verdict === 'accepted') {
      const minutes = Math.max(0, Math.round((new Date(sub.created_at).getTime() - start) / 60000));
      row.cells[sub.problem_id] = { status: 'solved', attempts: cell.attempts + 1, time: minutes };
      row.solved += 1;
      row.penalty += minutes + 20 * cell.attempts;
    } else if (sub.verdict !== 'pending' && sub.verdict !== 'internal_error') {
      row.cells[sub.problem_id] = { status: 'tried', attempts: cell.attempts + 1 };
    }
  }

  const rows = [...perTeam.values()].sort((a, b) => b.solved - a.solved || a.penalty - b.penalty);
  return rows.map((row, index) => ({
    rank: index + 1,
    ...row,
    cells: Object.fromEntries(
      problems.map((p) => [p.code, row.cells[p.problem_id] ?? { status: 'untried', attempts: 0 }]),
    ),
  }));
}

/** تنسيق الدقايق لشكل 01:23 زي الواجهة */
export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
