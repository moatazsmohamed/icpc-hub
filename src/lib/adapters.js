/**
 * المحوّلات: بتحوّل شكل الـ API لشكل الصفحة. الصفحات بتشتغل بشكل واحد بس،
 * ومش بتعرف البيانات جاية منين — والتصميم ما اتغيّرش لأن الحقول اللي
 * الكومبوننتس بتقراها هي هي.
 */

/* ============ أدوات صغيرة ============ */

const AR_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

export const DIFFICULTY_AR = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

/** قوائم ثابتة للعرض: مواضيع البنك، مستويات الصعوبة، ومواضيع متابعة المدرب. */
const TOPICS = ['DP', 'Graphs', 'Greedy', 'Data Structures', 'Strings', 'Math', 'Binary Search', 'Geometry'];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];
const COACH_TOPICS = ['DP', 'Graphs', 'Greedy', 'Strings', 'Math', 'DS'];

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]} ${parts[1][0]}`;
}

function clockOf(date) {
  const h24 = date.getHours();
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(date.getMinutes()).padStart(2, '0')} ${h24 < 12 ? 'ص' : 'م'}`;
}

/** "اليوم 8:42 م" / "أمس 11:20 م" / "منذ 3 أيام" */
export function whenLabel(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  const now = new Date();
  if (Number.isNaN(date.getTime())) return '—';
  const day = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (day(date) === day(now)) return `اليوم ${clockOf(date)}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(date) === day(yesterday)) return `أمس ${clockOf(date)}`;
  const days = Math.max(1, Math.round((now - date) / 86400000));
  return days <= 30 ? `منذ ${days} يوم` : `منذ ${Math.round(days / 30)} شهر`;
}

/** "منذ دقيقة" / "منذ 5 ساعات" / "منذ 3 أيام" */
export function sinceLabel(iso) {
  if (!iso) return 'لسه ما بدأش';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return '—';
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'منذ يوم' : `منذ ${days} أيام`;
}

export const minutesToClock = (minutes) => {
  const total = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/**
 * ساعة بداية المسابقة بتوقيت القاهرة، مش بتوقيت جهاز اللي بيتفرّج.
 *
 * ليه؟ العدّاد بيعدّ للّحظة نفسها، فلو الليبل اتحسب بتوقيت الجهاز، أي جهاز
 * متظبّط على UTC (أو مسافر برّه مصر) هيشوف «4:00 م» قصاد عدّاد بيعدّ لـ«6:00 م»
 * بتوقيت القاهرة — رقمين مختلفين لنفس اللحظة. تثبيت التوقيت على القاهرة بيخلّي
 * الليبل والعدّاد متطابقين لأي حد، ومطابقين لإعلان الهاكاثون نفسه.
 */
export const CAIRO_TZ = 'Africa/Cairo';

const cairoClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: CAIRO_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** مفتاح اليوم (YYYY-MM-DD) بتوقيت القاهرة — مش بتوقيت جهاز اللي بيتفرّج. */
const cairoDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAIRO_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function cairoDayKey(value) {
  const date = value instanceof Date ? value : new Date(value ?? '');
  if (Number.isNaN(date.getTime())) return null;
  return cairoDayFormat.format(date);
}

/** اليوم اللي قبل مفتاح يوم معيّن — على نص اليوم UTC بعيدًا عن حدود منتصف الليل. */
export function previousDayKey(key) {
  const [year, month, day] = String(key ?? '').split('-').map(Number);
  if (!year || !month || !day) return null;
  return cairoDayKey(new Date(Date.UTC(year, month - 1, day, 12) - 24 * 60 * 60 * 1000));
}

/**
 * ساعة الحيط اللي التجميد بيبدأ فيها (بتوقيت القاهرة).
 *
 * بادج المسابقة كان بيعرض مدة («121:00») أو رقم ساعة من غير meridiem، والاتنين
 * مش وقت. الطالب عايز يعرف «هيتجمّد الساعة كام» عشان يخطط لآخر تسليماته.
 * بترجّع null لو المسابقة من غير تجميد أو مواعيدها ناقصة.
 */
export function freezeClock({ startAt, freezeAfterMinutes } = {}) {
  const start = new Date(startAt ?? '').getTime();
  const minutes = Math.max(0, Math.round(Number(freezeAfterMinutes) || 0));
  if (!Number.isFinite(start) || minutes <= 0) return null;
  return contestClock(new Date(start + minutes * 60 * 1000).toISOString());
}

export function contestClock(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = Object.fromEntries(cairoClock.formatToParts(date).map((p) => [p.type, p.value]));
  const h24 = Number(parts.hour) % 24;
  const h12 = h24 % 12 || 12;
  return `${h12}:${parts.minute} ${h24 < 12 ? 'ص' : 'م'}`;
}

/** نصوص البيان بتيجي Markdown من الـ API — بنشيل العلامات ونقسّم لفقرات. */
function plain(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .trim();
}

function paragraphsOf(text) {
  return plain(text)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter(Boolean);
}

function sectionsOf(markdown, defaultSection = 'المسألة') {
  const sections = {};
  let current = defaultSection;
  sections[current] = '';
  for (const line of String(markdown ?? '').split('\n')) {
    const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = heading[1].trim();
      sections[current] = sections[current] ?? '';
      continue;
    }
    sections[current] = `${sections[current] ?? ''}${line}\n`;
  }
  return sections;
}

function sampleNotes(markdown, marker = 'شرح') {
  const notes = [];
  const re = new RegExp(`\\*\\*${marker}:\\*\\*\\s*(.+)`, 'g');
  let match;
  while ((match = re.exec(String(markdown ?? '')))) notes.push(match[1].trim());
  return notes;
}

const VERDICT_KEYS = {
  accepted: 'Accepted',
  wrong_answer: 'Wrong Answer',
  time_limit: 'Time Limit',
  memory_limit: 'Memory Limit',
  runtime_error: 'Runtime Error',
  compilation_error: 'Compilation Error',
  pending: 'Pending',
  internal_error: 'Judging unavailable',
};

export const UNKNOWN_VERDICT = 'Unknown';

/** أي verdict مش معروف مايتقالش عليه "جواب غلط" — الطالب مش غلطان. */
export const verdictKey = (verdict) => VERDICT_KEYS[verdict] ?? UNKNOWN_VERDICT;

const LANGUAGE_LABELS = { cpp: 'C++17', python: 'Python 3', java: 'Java 17' };

/* ============ بنك المسائل ============ */

function problemFromApi(p) {
  const attempts = p.attempts ?? 0;
  return {
    id: p.id,
    slug: p.slug,
    code: p.code || '•',
    title: p.title,
    en: p.title_en || p.slug,
    topic: p.topic,
    difficulty: p.difficulty,
    points: p.points,
    source: p.source || 'تدريب داخلي',
    tags: p.tags?.length ? p.tags : [p.topic],
    solveRate: p.acceptance_rate ?? 0,
    attempts,
    solved: Boolean(p.solved),
    // مسألة مسابقة لسه مابدأتش: بتظهر في البنك ومحسوبة في الإجمالي،
    // وبس فتحها بيرجّع رسالة القفل.
    sealed: Boolean(p.sealed),
  };
}

export function problemListFromApi({ list, mine, board }) {
  const items = (list.items ?? []).map(problemFromApi);
  // الإجمالي من السيرفر مش من عدد الصفحة: البنك بيتبعت صفحة صفحة، و«محلول
  // من 60» غلط لما البنك فيه 1000 مسألة.
  const total = Number.isFinite(list.total) ? list.total : items.length;
  return { items, total, topics: TOPICS, difficulties: DIFFICULTIES, stats: statsFrom(mine, board, items, total) };
}

/**
 * إحصائيات الطالب من تسليماته الفعلية (مفيش أرقام مخترعة).
 *
 * عدد «المحلولة»: `mine` بيبقى آخر ١٠٠ تسليم بس، فعدّه بيقلّل الرقم لأي
 * طالب عنده تسليمات أكتر من كده. لما الصفحة تكون حمّلت **كل** المسائل
 * (`items.length >= total`) وكل صف عليه علم `solved` من السيرفر، العدّ من
 * الصفوف هو الصح. غير كده (صفحة جزئية) بنرجع لتسليمات الطالب.
 */
export function statsFrom(mine, board, items = [], total = null) {
  const subs = mine?.items ?? [];
  const accepted = subs.filter((s) => s.verdict === 'accepted');
  const solvedIds = new Set(accepted.map((s) => s.problem_id));
  const listTotal = Number.isFinite(total) ? Number(total) : null;
  const solvedFromList =
    listTotal !== null && items.length >= listTotal
      ? items.filter((problem) => problem.solved).length
      : null;
  // النقاط: كل مسألة مرة واحدة. جمع نقاط كل تسليمة مقبولة كان بيحسب المسألة
  // مرتين لو الطالب بعت حل مقبول تاني (شائع بعد تحسين الوقت)، فيطلع رقم أعلى
  // من اللي الترتيب بيديه. لو الترتيب محمّل بناخد رقمه، وإلا بنجمع أعلى نقاط
  // لكل مسألة من التسليمات المحمّلة.
  const pointsByProblem = new Map();
  for (const submission of accepted) {
    const id = submission.problem_id;
    if (!id) continue;
    const value = Number(submission.points) || 0;
    pointsByProblem.set(id, Math.max(pointsByProblem.get(id) ?? 0, value));
  }
  const pointsFromSubmissions = [...pointsByProblem.values()].reduce((sum, value) => sum + value, 0);
  const pointsFromBoard = Number.isFinite(board?.me?.points) ? board.me.points : null;
  return {
    solved: solvedFromList ?? solvedIds.size,
    total: total ?? items.length,
    acceptance: subs.length ? Math.round((accepted.length / subs.length) * 100) : 0,
    attempts: subs.length,
    streak: streakFrom(subs),
    rank: board?.me?.rank ?? null,
    rankTotal: board?.me?.total ?? board?.total_users ?? null,
    points: pointsFromBoard ?? pointsFromSubmissions,
  };
}

/** عدد الأيام المتتالية اللي فيها تسليم مقبول، لحد النهاردة أو إمبارح. */
export function streakFrom(subs, now = new Date()) {
  // السلسلة بتتحسب بأيام القاهرة: «النهاردة» عند الطالب في القاهرة مش بالضرورة
  // «النهاردة» على جهاز مسافر أو جهاز توقيته غلط، وكان الرقم بيتغيّر بسبب كده.
  const days = new Set(
    (subs ?? [])
      .filter((s) => s.verdict === 'accepted')
      .map((s) => cairoDayKey(s.created_at))
      .filter(Boolean),
  );
  if (!days.size) return 0;
  let cursor = cairoDayKey(now);
  if (!cursor) return 0;
  if (!days.has(cursor)) cursor = previousDayKey(cursor);
  let streak = 0;
  while (cursor && days.has(cursor)) {
    streak += 1;
    cursor = previousDayKey(cursor);
  }
  return streak;
}

/* ============ صفحة حل المسألة ============ */

/**
 * بيان المسألة بلغة الواجهة.
 *
 * الترجمة الإنجليزية بتيجي من نفس صف المسألة (statement_en…). لو المستخدم
 * على الإنجليزي والترجمة لسه ماجتش، بنعرض العربي مع `bilingual.en = false`
 * عشان الصفحة تقول له إن النسخة الإنجليزية جاية، بدل بيان فاضي.
 */
export function problemFromApiDetail(p, lang = 'ar') {
  const hasEn = Boolean(String(p.statement_en ?? '').trim());
  const en = lang === 'en' && hasEn;
  const markdown = en ? p.statement_en : p.statement_ar;
  const heading = (ar, english) => (en ? english : ar);
  const sections = sectionsOf(markdown, heading('المسألة', 'Problem'));
  const intro = paragraphsOf(sections[heading('المسألة', 'Problem')] ?? markdown);
  const notes = sampleNotes(sections[heading('أمثلة', 'Examples')] ?? '', heading('شرح', 'Explanation'));
  const samples = (p.samples ?? []).map((s, i) => ({
    input: s.input,
    output: s.output,
    note: (en ? s.explanation_en : s.explanation_ar) || notes[i] || '',
  }));
  const constraints = en ? p.constraints_en : p.constraints;

  return {
    id: p.id,
    slug: p.slug,
    code: p.code || '•',
    title: en && p.title_en ? p.title_en : p.title,
    lang: en ? 'en' : 'ar',
    bilingual: { ar: true, en: hasEn },
    source: p.source || 'تدريب داخلي',
    points: p.points,
    difficulty: p.difficulty,
    topic: p.topic,
    tags: p.tags?.length ? p.tags : [p.topic],
    solveRate: p.acceptance_rate ?? null,
    timeLimitMs: p.time_limit_ms ?? 2000,
    memoryLimitMb: p.memory_limit_mb ?? 256,
    statement: {
      intro,
      ask: null,
      input:
        (en ? p.input_format_en : p.input_format) || plain(sections[heading('المدخلات', 'Input')] ?? ''),
      output:
        (en ? p.output_format_en : p.output_format) ||
        plain(sections[heading('المخرجات', 'Output')] ?? ''),
      constraints: constraints?.length
        ? constraints
        : paragraphsOf(sections[heading('القيود', 'Constraints')] ?? ''),
      samples,
    },
    // الـ API بيرجّع التلميحات المفتوحة بس (نصها)، مع العدد الكلي والخصم الحالي.
    hints: (p.hints ?? []).map((h) => ({
      level: h.level,
      title: h.title,
      text: h.text,
      penalty: h.penalty_pct ?? 0,
    })),
    hintsTotal: p.hints_total ?? (p.hints ?? []).length,
    hintPenaltyPct: p.hints_penalty_pct ?? 0,
    // الشرح الكامل: بييجي جاهز من السيرفر لما المسألة تكون منشورة ومش مقفولة.
    editorial: p.editorial
      ? {
          idea: p.editorial.idea ?? '',
          solution: p.editorial.solution ?? '',
          time: p.editorial.time_complexity ?? '',
          memory: p.editorial.memory_complexity ?? '',
          pitfalls: Array.isArray(p.editorial.pitfalls) ? p.editorial.pitfalls : [],
        }
      : null,
  };
}

function penaltyFromCost(cost) {
  const match = /(\d+)\s*%/.exec(String(cost ?? ''));
  return match ? Number(match[1]) : 0;
}

/* ============ المحاكاة الحية ============ */

export function contestFromApi({ detail, board, feed, myTeamId }) {
  const contest = { ...detail?.contest, ...board?.contest };
  const apiProblems = detail?.problems ?? [];
  // لوحة النتائج بترجع 401 لغير المسجلين، ومسائل المسابقة نفسها بترجع في
  // التفاصيل — فالأعمدة بتتبني منها بدل ما الصفحة تقول "0 مسائل".
  const columns = board?.columns?.length ? board.columns : apiProblems.map((p) => p.code);

  const rows = (board?.rows ?? []).map((row) => ({
    rank: row.rank,
    team: row.team,
    university: row.university || '',
    solved: row.solved,
    penalty: row.penalty,
    me: Boolean(myTeamId && row.team_id === myTeamId),
    cells: Object.fromEntries(
      Object.entries(row.cells ?? {})
        .filter(([, cell]) => cell && cell.status !== 'untried')
        .map(([code, cell]) => [
          code,
          {
            status: cell.status,
            attempts: cell.attempts ?? 0,
            time: cell.status === 'solved' ? cell.display || minutesToClock(cell.time ?? 0) : null,
          },
        ]),
    ),
  }));

  const problemList = columns.map((code) => {
    const meta = apiProblems.find((p) => p.code === code);
    const solvedBy = rows.filter((r) => r.cells[code]?.status === 'solved');
    const first = solvedBy
      .slice()
      .sort((a, b) => String(a.cells[code].time).localeCompare(String(b.cells[code].time)))[0];
    return {
      code,
      slug: meta?.slug ?? null,
      title: meta?.title ?? `مسألة ${code}`,
      solvedBy: solvedBy.length,
      first: first ? { team: first.team, time: first.cells[code].time } : null,
    };
  });

  const start = new Date(contest.start_time);
  const end = new Date(contest.end_time);

  return {
    slug: contest.slug,
    id: contest.id,
    name: contest.name,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    durationMinutes: Math.round((end - start) / 60000),
    freezeAfterMinutes: Math.max(0, Math.round((end - start) / 60000) - (contest.freeze_minutes ?? 0)),
    frozen: Boolean(board?.frozen),
    // الفلاجز دي بتفرّق بين "مفيش بيانات" و"مش مسجّل" في الحالة الفاضية.
    boardAvailable: Boolean(board),
    feedAvailable: Boolean(feed),
    // تسليمات على مسائل المسابقة اتعملت من بنك المسائل ومش محسوبة في الترتيب.
    unattributed: board?.unattributed ?? 0,
    teams: rows.length,
    problems: columns,
    problemList,
    rows,
    feed: (feed?.items ?? []).map((item) => ({
      time: item.display || minutesToClock(item.minutes ?? 0),
      kind: item.is_first ? 'first' : item.verdict === 'accepted' ? 'ok' : 'bad',
      text:
        item.verdict === 'accepted'
          ? `${item.team} حلّوا المسألة ${item.code}${item.is_first ? ' — أول حل في المسابقة' : ''}`
          : `${item.team} جرّبوا المسألة ${item.code} — محاولة غير صحيحة`,
    })),
  };
}

/* ============ لوحة المدرب ============ */

function alertsFrom(members, topics) {
  const alerts = [];

  const stopped = members.filter((m) => m.status === 'stopped');
  stopped.slice(0, 1).forEach((m) => {
    alerts.push({
      level: 'danger',
      title: `${m.name} وقف تدريب ${m.idleDays} يوم`,
      text: `آخر تسليم كان ${m.lastActive}. متوسط الفريق ${Math.round(
        members.reduce((sum, x) => sum + x.solved, 0) / Math.max(members.length, 1),
      )} مسألة للعضو — الفرق بقى واضح في ترتيب الفريق.`,
      action: 'ابعت تنبيه',
    });
  });

  const weakest = topics
    .map((topic) => ({
      topic,
      avg: Math.round(members.reduce((sum, m) => sum + (m.mastery[topic] ?? 0), 0) / Math.max(members.length, 1)),
    }))
    .sort((a, b) => a.avg - b.avg)[0];

  if (weakest && weakest.avg < 60) {
    const below = members.filter((m) => (m.mastery[weakest.topic] ?? 0) < 60).length;
    alerts.push({
      level: 'warn',
      title: `${weakest.topic} أضعف موضوع في الفريق`,
      text: `متوسط الإتقان في ${weakest.topic} عند ${weakest.avg}%، و${below} من ${members.length} أعضاء تحت 60%.`,
      action: 'افتح مسار تدريب',
    });
  }

  const idle = members.filter((m) => m.status === 'idle');
  idle.slice(0, 1).forEach((m) => {
    alerts.push({
      level: 'warn',
      title: `${m.name} قلّ نشاطه`,
      text: `آخر تسليم ${m.lastActive}، و${m.solved} مسألة محلولة إجمالًا. محتاج جلسة مراجعة قبل المحاكاة الجاية.`,
      action: 'حدد جلسة',
    });
  });

  return alerts.slice(0, 3);
}

export function teamFromApi(data) {
  const members = (data.members ?? []).map((m) => {
    const idleDays = m.last_active_at
      ? Math.round((Date.now() - new Date(m.last_active_at).getTime()) / 86400000)
      : null;
    return {
      id: m.id,
      name: m.name,
      initials: initials(m.name),
      solved: m.solved ?? 0,
      acceptance: m.acceptance ?? 0,
      lastActive: sinceLabel(m.last_active_at),
      idleDays: idleDays ?? 0,
      status: m.status ?? 'active',
      trend: (m.daily ?? []).slice(-7),
      timeline: m.timeline ?? [],
      mastery: m.mastery ?? {},
    };
  });

  const topics = data.topics?.length ? data.topics : COACH_TOPICS;
  const totalSolved = members.reduce((sum, m) => sum + m.solved, 0);

  return {
    // السيرفر بيحدد نطاق العرض: coach/admin بيشوفوا الفريق كله، والعضو نفسه بس
    viewerRole: data.viewer_role ?? 'coach',
    team: {
      id: data.team?.id,
      name: data.team?.name ?? 'فريقك',
      university: data.team?.university ?? '',
      coach: data.team?.coach_name ?? '—',
      inviteCode: data.team?.invite_code ?? null,
      members: members.length,
      rank: data.totals?.rank ?? null,
      rankTotal: data.totals?.rank_total ?? null,
    },
    members,
    topics,
    topicStats: (data.topic_stats ?? []).map((tp) => ({
      topic: tp.topic,
      attempts: tp.attempts ?? 0,
      accepted: tp.accepted ?? 0,
      mastery: tp.mastery ?? 0,
      membersAttempted: tp.members_attempted ?? 0,
      membersUnder60: tp.members_under_60 ?? 0,
    })),
    mastery: Object.fromEntries(members.map((m) => [m.id, topics.map((t) => m.mastery[t] ?? 0)])),
    alerts: alertsFrom(members, topics),
    weeklyActivity: data.weekly_activity?.length
      ? data.weekly_activity
      : AR_DAYS.map((day) => ({ day, solved: 0 })),
    stats: {
      active: members.filter((m) => m.status === 'active').length,
      totalSolved,
      avgAcceptance: members.length
        ? Math.round(members.reduce((sum, m) => sum + m.acceptance, 0) / members.length)
        : 0,
      weekTotal: (data.weekly_activity ?? []).reduce((sum, d) => sum + d.solved, 0),
    },
  };
}

/* ============ الملف الشخصي ============ */

function topicProgressFrom(subs, problemById) {
  const byTopic = new Map();
  for (const sub of subs) {
    const problem = problemById.get(sub.problem_id);
    if (!problem) continue;
    const row = byTopic.get(problem.topic) ?? { solved: 0, attempts: 0, acceptedIds: new Set() };
    row.attempts += 1;
    if (sub.verdict === 'accepted') row.acceptedIds.add(sub.problem_id);
    byTopic.set(problem.topic, row);
  }
  return [...byTopic.entries()]
    .map(([topic, row]) => ({
      topic,
      solved: row.acceptedIds.size,
      total: row.attempts,
      value: row.attempts ? Math.round((row.acceptedIds.size / row.attempts) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

function activityGridFrom(subs) {
  const days = new Map();
  for (const sub of subs) {
    if (sub.verdict !== 'accepted') continue;
    const key = new Date(sub.created_at).toDateString();
    days.set(key, (days.get(key) ?? 0) + 1);
  }
  const grid = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let week = 19; week >= 0; week -= 1) {
    const row = [];
    for (let day = 6; day >= 0; day -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - (week * 7 + day));
      const count = days.get(date.toDateString()) ?? 0;
      row.push(count === 0 ? 0 : Math.min(5, 1 + Math.floor(count / 2)));
    }
    grid.push(row);
  }
  return grid;
}

function achievementsFrom({ solved, streak, firstInContest, dpSolved }) {
  return [
    { title: '100 مسألة', sub: `${solved} مسألة محلولة على المنصة`, icon: 'star', locked: solved < 100 },
    { title: `streak ${streak} يوم`, sub: 'أطول سلسلة تدريب متواصل', icon: 'flame', locked: streak < 3 },
    {
      title: 'أول حل في مسابقة',
      sub: firstInContest ? 'عندك حل مقبول في محاكاة' : 'لسه مفيش حل مقبول في محاكاة',
      icon: 'bolt',
      locked: !firstInContest,
    },
    {
      title: 'DP Master',
      sub: dpSolved >= 50 ? '50 مسألة DP — تم' : `50 مسألة DP — فاضل ${50 - dpSolved}`,
      icon: 'target',
      locked: dpSolved < 50,
    },
  ];
}

export function profileFromApi({ profile, mine, list, board, team }) {
  const subs = mine?.items ?? [];
  const items = (list?.items ?? []).map(problemFromApi);
  const problemById = new Map((list?.items ?? []).map((p) => [p.id, p]));
  const accepted = subs.filter((s) => s.verdict === 'accepted');
  // بنمرّر إجمالي البنك عشان عدّ «المحلولة» يبقى من كل المسائل مش آخر ١٠٠ تسليم.
  const stats = statsFrom(mine, board, items, list?.total);
  // نسبة القبول بتتحسب على اللي محمّل (سقف ١٠٠ تسليم). لو عند الطالب أكتر،
  // لازم الشاشة تقول إن الرقم على نافذة مش على السجل كله.
  const submissionsTotal = Number.isFinite(mine?.total) ? Number(mine.total) : null;
  const acceptanceWindow = {
    shown: stats.attempts,
    total: submissionsTotal,
    truncated: submissionsTotal !== null && submissionsTotal > stats.attempts,
  };

  // حدود الأسبوع واليوم بتوقيت القاهرة زي كل حاجة تانية في المنصة: جهاز
  // بتوقيت تاني كان بيحسب «آخر ٧ أيام» و«النهاردة» على يوم مختلف.
  let weekStartKey = cairoDayKey(new Date());
  for (let i = 0; i < 6 && weekStartKey; i += 1) weekStartKey = previousDayKey(weekStartKey);
  const weekSubs = weekStartKey
    ? subs.filter((s) => {
        const key = cairoDayKey(s.created_at);
        return key !== null && key >= weekStartKey;
      })
    : [];
  const weekSolved = new Set(
    weekSubs.filter((s) => s.verdict === 'accepted').map((s) => s.problem_id),
  ).size;
  const todayKey = cairoDayKey(new Date());
  const todaySubs = subs.filter((s) => cairoDayKey(s.created_at) === todayKey).length;

  const runtimes = accepted.map((s) => s.runtime_ms).filter((v) => Number.isFinite(v));
  const avgRuntime = runtimes.length
    ? Math.round(runtimes.reduce((sum, v) => sum + v, 0) / runtimes.length)
    : null;

  // نفس السبب: علم `solved` من السيرفر أدق من مطابقة آخر ١٠٠ تسليم.
  const solvedFromList = items.filter((p) => p.solved);
  const solvedProblems = (
    solvedFromList.length
      ? solvedFromList
      : items.filter((p) => accepted.some((s) => s.problem_id === p.id))
  ).slice(0, 6);

  return {
    user: {
      name: profile?.name ?? 'مستخدم',
      initials: initials(profile?.name),
      university: profile?.university || '—',
      faculty: profile?.faculty || '',
      team: team?.team?.name || 'من غير فريق',
      joined: profile?.created_at ? whenLabel(profile.created_at) : '—',
      role: profile?.role === 'coach' ? 'مدرب' : 'طالب',
    },
    stats: {
      solved: stats.solved,
      rank: stats.rank,
      rankTotal: stats.rankTotal,
      streak: stats.streak,
      acceptance: stats.acceptance,
      acceptanceWindow,
      attempts: stats.attempts,
      weekSolved,
      points: stats.points,
      avgRuntime,
    },
    topicProgress: topicProgressFrom(subs, problemById),
    activityGrid: activityGridFrom(subs),
    achievements: achievementsFrom({
      solved: stats.solved,
      streak: stats.streak,
      firstInContest: accepted.some((s) => s.contest_id),
      dpSolved: accepted.filter((s) => problemById.get(s.problem_id)?.topic === 'DP').length,
    }),
    weeklyPlan: [
      {
        title: 'حل 15 مسألة هذا الأسبوع',
        done: `${weekSolved}/15`,
        value: Math.min(100, Math.round((weekSolved / 15) * 100)),
      },
      {
        title: 'نسبة قبول 70% أو أكتر',
        done: `${stats.acceptance}%`,
        value: Math.min(100, stats.acceptance),
      },
      { title: 'تسليم واحد النهاردة', done: `${todaySubs}/1`, value: todaySubs > 0 ? 100 : 0 },
    ],
    recentSubmissions: subs.slice(0, 5).map((s) => ({
      problem: problemById.get(s.problem_id)?.title ?? 'مسألة',
      verdict: verdictKey(s.verdict),
      time: Number.isFinite(s.runtime_ms) ? `${(s.runtime_ms / 1000).toFixed(2)}s` : '—',
      lang: LANGUAGE_LABELS[s.language] ?? s.language,
      when: whenLabel(s.created_at),
      points: s.points ?? 0,
    })),
    solvedProblems,
  };
}

export { AR_DAYS };
