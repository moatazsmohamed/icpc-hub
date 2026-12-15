/**
 * تدريب الفريق — منطق نقي بدون React.
 *
 * الفكرة: المنصة كانت بتدرب الفرد. هنا الفريق وحدة واحدة: ٣ لاعيبة، أدوار،
 * مصفوفة نقاط ضعف (مواضيع × أعضاء) عشان يبان الموضوع اللي مفيهوش حد قوي،
 * واستراتيجية جولة بتوزّع المسائل على الأعضاء حسب أدائهم الحقيقي.
 *
 * كل الأرقام من تسليمات Codeforces الحقيقية لكل handle — مفيش تقديرات من
 * غير ما تتقال إنها تقديرات.
 */
import { topicsForTags, suggestedLevel } from './cfTags.js';

export const TEAM_SIZE = 3;
export const TEAM_KEY = 'icpc.team.v1';
export const STRONG_RATE = 0.5;
export const STRONG_SOLVES = 2;

/** تحقق من أعضاء الفريق: من ١ لـ٣ handles، بدون تكرار، بصيغة صحيحة. */
export function validateTeam(members = []) {
  const list = (members ?? []).filter((member) => member && String(member.handle ?? '').trim());
  if (list.length === 0) return 'ضيف لاعب واحد على الأقل.';
  if (list.length > TEAM_SIZE) return `الفريق ${TEAM_SIZE} لاعيبة كحد أقصى.`;
  const handles = list.map((member) => String(member.handle).trim().toLowerCase());
  if (new Set(handles).size !== handles.length) return 'مفيش handle متكرر مرتين.';
  return null;
}

export function readTeam(storage) {
  try {
    const raw = storage?.getItem(TEAM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.members) || validateTeam(parsed.members)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTeam(storage, team) {
  try {
    if (!team || validateTeam(team.members)) return false;
    storage?.setItem(TEAM_KEY, JSON.stringify(team));
    return true;
  } catch {
    return false;
  }
}

function emptyTopic() {
  return { solved: 0, attempts: 0 };
}

/**
 * ملف الفريق: لكل عضو إحصائياته على كل موضوع (من وسوم المسائل اللي جرّبها).
 * بنستخدم أول وسم معروف لكل مسألة، عشان المسألة تتحسب مرة واحدة.
 */
export function teamTopicProfile(historyByHandle = {}, members = []) {
  const handles = members.length ? members.map((member) => member.handle) : Object.keys(historyByHandle);
  const perMember = handles.map((handle) => {
    const byTopic = new Map();
    const seen = new Map();
    let solved = 0;
    let attempts = 0;
    for (const submission of historyByHandle?.[handle] ?? []) {
      const index = submission?.problem?.index;
      const contestId = submission?.contestId;
      if (!index || contestId === undefined) continue;
      const topic = topicsForTags(submission.problem?.tags ?? [])[0];
      if (!topic) continue;
      const key = `${contestId}:${index}`;
      const state = seen.get(key) ?? { topic, solved: false, attempts: 0 };
      state.attempts += 1;
      if (String(submission.verdict) === 'OK') state.solved = true;
      seen.set(key, state);
    }
    for (const state of seen.values()) {
      const bucket = byTopic.get(state.topic) ?? emptyTopic();
      bucket.attempts += state.attempts;
      if (state.solved) {
        bucket.solved += 1;
        solved += 1;
      }
      byTopic.set(state.topic, bucket);
    }
    attempts = [...byTopic.values()].reduce((sum, bucket) => sum + bucket.attempts, 0);
    return { handle, solved, attempts, byTopic };
  });

  const topics = [...new Set(perMember.flatMap((member) => [...member.byTopic.keys()]))].sort();
  const matrix = topics.map((topic) => {
    const cells = perMember.map((member) => {
      const bucket = member.byTopic.get(topic) ?? emptyTopic();
      const rate = bucket.attempts ? bucket.solved / bucket.attempts : 0;
      const strong = bucket.solved >= STRONG_SOLVES && rate >= STRONG_RATE;
      return {
        handle: member.handle,
        topic,
        solved: bucket.solved,
        attempts: bucket.attempts,
        rate: Math.round(rate * 100),
        strong,
      };
    });
    return { topic, cells, covered: cells.some((cell) => cell.strong) };
  });

  return {
    members: perMember,
    topics,
    matrix,
    gaps: matrix.filter((row) => !row.covered).map((row) => row.topic),
    strongestTopic: matrix.filter((row) => row.covered).sort((a, b) => b.cells.filter((c) => c.strong).length - a.cells.filter((c) => c.strong).length)[0]?.topic ?? null,
  };
}

/**
 * استراتيجية الجولة: ترتيب المسائل من الأسهل للأصعب، وتوزيعها على الأعضاء
 * حسب قوة كل واحد في موضوع المسألة، مع حد زمني لكل مسألة.
 * التوزيع تقديري ومبني على الوسوم — بيتقال ده في الواجهة.
 */
export function roundStrategy({ problems = [], profile, capMinutes = 40 } = {}) {
  const strengthOf = (handle, topic) => {
    const member = profile?.members?.find((item) => item.handle === handle);
    const bucket = member?.byTopic?.get(topic);
    if (!bucket || !bucket.attempts) return 0;
    return bucket.solved / bucket.attempts;
  };

  const handles = (profile?.members ?? []).map((member) => member.handle);
  const load = new Map(handles.map((handle) => [handle, 0]));

  const ordered = (problems ?? [])
    .map((problem) => ({
      index: problem.index,
      name: problem.name ?? '',
      level: suggestedLevel(problem.index),
      topic: topicsForTags(problem.tags ?? [])[0] ?? null,
    }))
    .sort((a, b) => {
      const rank = { Easy: 0, Medium: 1, Hard: 2 };
      return rank[a.level] - rank[b.level] || String(a.index).localeCompare(String(b.index));
    });

  const plan = ordered.map((problem) => {
    const scored = handles
      .map((handle) => ({
        handle,
        strength: problem.topic ? strengthOf(handle, problem.topic) : 0,
        load: load.get(handle) ?? 0,
      }))
      .sort((a, b) => b.strength - a.strength || a.load - b.load);
    const pick = scored[0] ?? null;
    if (pick) load.set(pick.handle, (load.get(pick.handle) ?? 0) + 1);
    return {
      ...problem,
      assignee: pick?.handle ?? null,
      strength: pick ? Math.round(pick.strength * 100) : 0,
      minutes: problem.level === 'Hard' ? capMinutes * 2 : problem.level === 'Medium' ? Math.round(capMinutes * 1.25) : capMinutes,
      reason: pick?.strength > 0 ? 'topic' : 'balance',
    };
  });

  const perMember = handles.map((handle) => ({
    handle,
    problems: plan.filter((item) => item.assignee === handle).map((item) => item.index),
    minutes: plan.filter((item) => item.assignee === handle).reduce((sum, item) => sum + item.minutes, 0),
  }));

  return { plan, perMember, capMinutes };
}
