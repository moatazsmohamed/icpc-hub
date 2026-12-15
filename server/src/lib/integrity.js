/**
 * تقرير نزاهة المسابقة — ٦ طبقات كشف غش في تقرير واحد للأدمن.
 *
 * الطبقات:
 *   ١. تشابه الكود (winnowing) بعد تطبيع الأسماء والتنسيق والتعليقات.
 *   ٢. نفس الحل ظاهر عند أكتر من حساب في نفس المسابقة (بصمة موحّدة).
 *   ٣. إشارات سلوكية: زمن حل غير طبيعي، تسليمات متزامنة، نفس الـIP، معدل تسليم.
 *   ٤. درجة خطورة واحدة لكل حالة (عالي/متوسط/منخفض) وفرز بالأعلى خطورة.
 *   ٥. مفيش أي عقوبة تلقائية — التقرير للمراجعة البشرية.
 *
 * الدالة الأساسية `buildIntegrityReport` **خالية من أي I/O**: بتاخد المسابقة
 * والتسليمات وترجّع التقرير. الراوت هو اللي بيجيب البيانات من قاعدة البيانات،
 * عشان الاختبارات تشتغل من غير شبكة.
 */
import { compareCodes } from '../similarity/index.js';
import { tokenize, normalizedTokens, literalTokens } from '../similarity/tokenize.js';
import { fingerprint, dice } from '../similarity/winnowing.js';

// علامات تنسيق بحتة: وجود القوس أو الفاصلة المنقوطة أو غيابهم مش بيفرق في
// المنطق. من غير استبعادهم، مجرد ما حد يزوّد أقواس على الـfor بينزل درجة
// "النسخ الحرفي" تحت الحد ويهرب من الكشف.
const LAYOUT_TOKENS = new Set(['{', '}', ';']);

function withoutLayout(tokens) {
  return tokens.filter((t) => !LAYOUT_TOKENS.has(t));
}

export const INTEGRITY_VERSION = 'integrity-v1';

export const SEVERITY_RANK = { high: 3, medium: 2, low: 1 };

export const DEFAULT_THRESHOLDS = {
  // تشابه الكود
  textHigh: 85, // نسخ حرفي (أسماء المتغيرات زي ما هي)
  structureHigh: 97, // نفس البنية بعد تغيير الأسماء والتنسيق
  structureMedium: 90,
  minTokens: 30, // الحلول التافهة القصيرة مش بتتقارن
  maxGroupSize: 60, // أقصى عدد تسليمات في مجموعة (مسألة + لغة) للمقارنة
  // إشارات سلوكية
  syncWindowSec: 90, // تسليمين على نفس المسألة في نفس التوقيت
  fastSolveSec: 90, // حل مقبول بعد أقل من كده من بداية المسابقة
  ratePerMinute: 6, // معدل تسليم غير طبيعي في الدقيقة
};

/** بصمة موحّدة للحل بعد التطبيع — بتتكسر لو اتغيرت أسماء أو تنسيق. */
export function fingerprintKey(code, language = 'cpp') {
  const tokens = withoutLayout(normalizedTokens(tokenize(code, language)));
  if (tokens.length < 8) return null;
  return [...fingerprint(tokens)].sort().join(',');
}

/** نسخ حرفي مع تجاهل التنسيق البحت (أقواس/فواصل) — بيمسك إعادة التنسيق. */
export function layoutInsensitiveScore(codeA, codeB, language = 'cpp') {
  const a = withoutLayout(literalTokens(tokenize(codeA, language)));
  const b = withoutLayout(literalTokens(tokenize(codeB, language)));
  if (a.length < 8 || b.length < 8) return 0;
  return dice(fingerprint(a), fingerprint(b));
}

function pairScores(a, b, thresholds) {
  const scores = compareCodes(a.code, b.code, a.language);
  const layout = layoutInsensitiveScore(a.code, b.code, a.language);
  const tokens = normalizedTokens(tokenize(a.code, a.language)).length;
  return {
    ...scores,
    text_score: Math.max(scores.text_score, layout),
    layout_score: layout,
    tokens,
    comparable: tokens >= thresholds.minTokens,
  };
}

function secondsBetween(x, y) {
  const a = new Date(x).getTime();
  const b = new Date(y).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Infinity;
  return Math.abs(a - b) / 1000;
}

/** الطبقة ٣: إشارات سلوكية على مستوى الحساب والزوج. */
export function behavioralSignals({ submissions, contestStart, thresholds = DEFAULT_THRESHOLDS }) {
  const start = contestStart ? new Date(contestStart).getTime() : null;
  const byUser = new Map();
  const ipUsers = new Map();
  const findings = [];

  for (const s of submissions) {
    const u = byUser.get(s.user_id) || { user_id: s.user_id, submissions: 0, accepted: 0, fastestSec: null, ips: new Set() };
    u.submissions += 1;
    if (s.verdict === 'accepted') u.accepted += 1;
    if (s.client_ip) {
      u.ips.add(s.client_ip);
      const set = ipUsers.get(s.client_ip) || new Set();
      set.add(s.user_id);
      ipUsers.set(s.client_ip, set);
    }
    const judged = s.judged_at ? new Date(s.judged_at).getTime() : null;
    if (s.verdict === 'accepted' && start != null && judged != null && judged >= start) {
      const sec = (judged - start) / 1000;
      if (u.fastestSec == null || sec < u.fastestSec) u.fastestSec = sec;
    }
    byUser.set(s.user_id, u);
  }

  // نفس الـIP لأكتر من حساب
  const sharedIps = [];
  for (const [ip, users] of ipUsers) {
    if (users.size > 1) {
      sharedIps.push({ ip, users: [...users] });
      findings.push({
        kind: 'shared_ip',
        severity: 'medium',
        ip,
        user_ids: [...users],
        detail_ar: `نفس الـIP (${ip}) استُخدم من ${users.size} حسابات في نفس المسابقة.`,
      });
    }
  }

  // زمن حل غير طبيعي
  for (const u of byUser.values()) {
    if (u.fastestSec != null && u.fastestSec < thresholds.fastSolveSec) {
      findings.push({
        kind: 'fast_solve',
        severity: 'low',
        user_ids: [u.user_id],
        seconds: Math.round(u.fastestSec),
        detail_ar: `أول حل مقبول بعد ${Math.round(u.fastestSec)} ثانية من بداية المسابقة.`,
      });
    }
  }

  // معدل تسليم غير طبيعي (أكتر من ratePerMinute في أي دقيقة)
  for (const u of byUser.values()) {
    const times = submissions
      .filter((s) => s.user_id === u.user_id)
      .map((s) => new Date(s.created_at).getTime())
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b);
    for (let i = 0; i + thresholds.ratePerMinute - 1 < times.length; i += 1) {
      const span = (times[i + thresholds.ratePerMinute - 1] - times[i]) / 1000;
      if (span <= 60) {
        findings.push({
          kind: 'submission_rate',
          severity: 'low',
          user_ids: [u.user_id],
          per_minute: thresholds.ratePerMinute,
          detail_ar: `${thresholds.ratePerMinute} تسليمات في ${Math.round(span)} ثانية.`,
        });
        break;
      }
    }
  }

  return { byUser, sharedIps, findings, ipOf: (userId) => [...(byUser.get(userId)?.ips ?? [])] };
}

/** الطبقة ٢: نفس البصمة عند أكتر من حساب. */
export function crossAccountClusters(submissions) {
  const byFingerprint = new Map();
  for (const s of submissions) {
    if (s.verdict !== 'accepted' || !s.code) continue;
    const key = fingerprintKey(s.code, s.language);
    if (!key) continue;
    const list = byFingerprint.get(key) || [];
    list.push(s);
    byFingerprint.set(key, list);
  }
  const clusters = [];
  for (const [key, list] of byFingerprint) {
    const users = new Set(list.map((s) => s.user_id));
    if (users.size < 2) continue;
    clusters.push({
      fingerprint: key.slice(0, 24),
      user_ids: [...users],
      submission_ids: list.map((s) => s.id),
      problem_ids: [...new Set(list.map((s) => s.problem_id))],
      detail_ar: `نفس الحل بالحرف عند ${users.size} حسابات.`,
    });
  }
  return clusters;
}

function severityOf({ scores, corroborated, sameUser }) {
  if (sameUser) return 'low';
  if (scores.text_score >= 85) return 'high';
  if (scores.structure_score >= 97) return corroborated ? 'high' : 'medium';
  if (scores.structure_score >= 90) return 'medium';
  return 'low';
}

/**
 * التقرير الكامل. مفيش I/O هنا: البيانات بتيجي جاهزة من الراوت.
 */
export function buildIntegrityReport({
  contest = null,
  submissions = [],
  thresholds = DEFAULT_THRESHOLDS,
  now = new Date().toISOString(),
} = {}) {
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const behavioral = behavioralSignals({
    submissions,
    contestStart: contest?.start_time,
    thresholds: t,
  });
  const clusters = crossAccountClusters(submissions);

  // الطبقة ١: تشابه الكود بين المستخدمين — مقارنة جوه (مسألة + لغة) واحدة.
  const groups = new Map();
  for (const s of submissions) {
    if (s.verdict !== 'accepted' || !s.code) continue;
    const key = `${s.problem_id}|${s.language}`;
    const list = groups.get(key) || [];
    if (list.length < t.maxGroupSize) list.push(s);
    groups.set(key, list);
  }

  const pairs = [];
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const sameUser = a.user_id === b.user_id;
        if (sameUser) continue;
        const scores = pairScores(a, b, t);
        if (!scores.comparable) continue;
        const corroborated =
          secondsBetween(a.created_at, b.created_at) <= t.syncWindowSec ||
          behavioral.ipOf(a.user_id).some((ip) => behavioral.ipOf(b.user_id).includes(ip));
        const severity = severityOf({ scores, corroborated, sameUser });
        if (scores.text_score < t.textHigh && scores.structure_score < t.structureMedium) continue;
        pairs.push({
          kind: 'code_similarity',
          severity,
          problem_id: a.problem_id,
          language: a.language,
          user_ids: [a.user_id, b.user_id],
          submission_ids: [a.id, b.id],
          text_score: scores.text_score,
          structure_score: scores.structure_score,
          combined_score: scores.combined_score,
          corroborated,
          detail_ar:
            scores.text_score >= t.textHigh
              ? 'نسخ حرفي: نفس الأسماء والترتيب.'
              : 'نفس البنية بعد تغيير الأسماء/التنسيق — يحتاج مراجعة بشرية.',
        });
      }
    }
  }

  const findings = [...behavioral.findings];
  for (const c of clusters) {
    findings.push({ kind: 'identical_solution', severity: 'high', user_ids: c.user_ids, submission_ids: c.submission_ids, detail_ar: c.detail_ar });
  }

  pairs.sort(
    (x, y) => SEVERITY_RANK[y.severity] - SEVERITY_RANK[x.severity] || y.combined_score - x.combined_score,
  );
  findings.sort((x, y) => SEVERITY_RANK[y.severity] - SEVERITY_RANK[x.severity]);

  const counts = { high: 0, medium: 0, low: 0 };
  for (const item of [...pairs, ...findings]) counts[item.severity] += 1;

  return {
    version: INTEGRITY_VERSION,
    contest_id: contest?.id ?? null,
    generated_at: now,
    scanned: { submissions: submissions.length, accepted: submissions.filter((s) => s.verdict === 'accepted').length },
    counts,
    pairs,
    findings,
    summary_ar:
      pairs.length + findings.length === 0
        ? 'مفيش أي حالة مشتبهة في المسابقة دي.'
        : `${counts.high} حالة عالية الخطورة، ${counts.medium} متوسطة، ${counts.low} منخفضة.`,
  };
}
