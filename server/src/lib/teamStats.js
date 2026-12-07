/**
 * حساب أرقام لوحة المدرب — دالة نقية (بدون I/O) عشان تتختبر لوحدها.
 *
 * المدخلات: أعضاء الفريق، وتسليماتهم، ومواضيع المسائل.
 * المخرجات: لكل عضو (محلولة/محاولات/نسبة قبول/آخر نشاط/حالته/نشاط 7 أيام/
 * إتقان لكل موضوع)، + نشاط الفريق الأسبوعي + المواضيع اللي تتحسب عليها الخريطة.
 *
 * "الإتقان" = مسائل مختلفة محلولة ÷ محاولات في نفس الموضوع. مش رقم مُخترع.
 */

const DAY_MS = 86400000;
export const AR_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

export function memberStatus(lastActiveAt, now = new Date()) {
  if (!lastActiveAt) return 'stopped';
  const days = (now - new Date(lastActiveAt)) / DAY_MS;
  if (days <= 2) return 'active';
  if (days <= 7) return 'idle';
  return 'stopped';
}

export function buildTeamDashboard({ members = [], submissions = [], problems = [], now = new Date() }) {
  const topicOf = new Map((problems ?? []).map((p) => [p.id, p.topic]));
  const today = startOfDay(now);

  const rows = new Map(
    members.map((member) => [
      member.user_id,
      {
        attempts: 0,
        accepted: new Set(),
        lastActive: null,
        daily: Array(7).fill(0),
        topicAttempts: new Map(),
        topicAccepted: new Map(),
      },
    ]),
  );

  for (const sub of submissions ?? []) {
    const row = rows.get(sub.user_id);
    if (!row) continue;
    const at = new Date(sub.created_at);
    row.attempts += 1;
    if (!row.lastActive || at > row.lastActive) row.lastActive = at;

    const topic = topicOf.get(sub.problem_id) ?? 'أخرى';
    row.topicAttempts.set(topic, (row.topicAttempts.get(topic) ?? 0) + 1);

    if (sub.verdict === 'accepted') {
      row.accepted.add(sub.problem_id);
      row.topicAccepted.set(topic, (row.topicAccepted.get(topic) ?? 0) + 1);
      const daysAgo = Math.round((today - startOfDay(at)) / DAY_MS);
      if (daysAgo >= 0 && daysAgo < 7) row.daily[6 - daysAgo] += 1;
    }
  }

  // المواضيع: اللي الفريق اشتغل عليها أكتر (بحد أقصى 6 أعمدة في الخريطة)
  const topicVolume = new Map();
  for (const row of rows.values()) {
    for (const [topic, count] of row.topicAttempts) {
      topicVolume.set(topic, (topicVolume.get(topic) ?? 0) + count);
    }
  }
  const topics = [...topicVolume.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([topic]) => topic);

  const membersOut = members.map((member) => {
    const row = rows.get(member.user_id);
    const mastery = {};
    for (const topic of topics) {
      const attempts = row.topicAttempts.get(topic) ?? 0;
      const solved = row.topicAccepted.get(topic) ?? 0;
      mastery[topic] = attempts ? Math.round((solved / attempts) * 100) : 0;
    }
    return {
      id: member.user_id,
      name: member.name,
      handle: member.handle,
      role: member.role,
      joined_at: member.joined_at,
      solved: row.accepted.size,
      attempts: row.attempts,
      acceptance: row.attempts ? Math.round((row.accepted.size / row.attempts) * 100) : 0,
      last_active_at: row.lastActive ? row.lastActive.toISOString() : null,
      status: memberStatus(row.lastActive, now),
      daily: row.daily,
      mastery,
    };
  });

  // نشاط آخر 7 أيام (بالأيام العربية، من أقدم يوم لليوم)
  const weekly = [];
  for (let daysAgo = 6; daysAgo >= 0; daysAgo -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - daysAgo);
    const solved = membersOut.reduce((sum, m) => sum + m.daily[6 - daysAgo], 0);
    weekly.push({ day: AR_DAYS[date.getDay()], solved });
  }

  return {
    members: membersOut,
    topics,
    weekly_activity: weekly,
    totals: {
      members: membersOut.length,
      solved: membersOut.reduce((sum, m) => sum + m.solved, 0),
      attempts: membersOut.reduce((sum, m) => sum + m.attempts, 0),
      active: membersOut.filter((m) => m.status === 'active').length,
    },
  };
}
