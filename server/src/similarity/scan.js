/**
 * تشغيل كشف التشابه على البيانات الحقيقية.
 *
 * بيشتغل بعد كل تسليم مقبول (في الخلفية)، وبيتقارن مع آخر 50 تسليم مقبول
 * لنفس المسألة من مستخدمين تانيين. المقارنة بين نفس اللغة بس — مقارنة C++
 * بـ Python مالهاش معنى هنا (البصمات هتطلع أرقام عشوائية).
 */
import { supabaseAdmin } from '../lib/supabase.js';
import { config } from '../config.js';
import { log } from '../lib/logger.js';
import { compareCodes, classify, SIMILARITY_METHOD } from './index.js';

const LOOKBACK = 50;

function orderedPair(a, b) {
  return a < b ? [a, b] : [b, a];
}

export async function compareWithRecent(submission, others) {
  const hits = [];
  for (const other of others) {
    if (other.id === submission.id) continue;
    if (other.language !== submission.language) continue;
    const scores = compareCodes(submission.code, other.code, submission.language);
    const verdict = classify(scores, {
      textThreshold: config.SIMILARITY_THRESHOLD,
      structureThreshold: 97,
    });
    if (verdict.flagged) {
      hits.push({ other, scores, verdict });
    }
  }
  return hits.sort((x, y) => y.scores.combined_score - x.scores.combined_score);
}

export async function scanSubmission(submissionId) {
  const { data: submission, error } = await supabaseAdmin
    .from('submissions')
    .select('id, user_id, problem_id, contest_id, language, code, verdict')
    .eq('id', submissionId)
    .maybeSingle();
  if (error) throw error;
  if (!submission || submission.verdict !== 'accepted') return { compared: 0, flagged: 0 };

  const { data: others, error: othersError } = await supabaseAdmin
    .from('submissions')
    .select('id, user_id, language, code')
    .eq('problem_id', submission.problem_id)
    .eq('verdict', 'accepted')
    .neq('user_id', submission.user_id)
    .order('created_at', { ascending: false })
    .limit(LOOKBACK);
  if (othersError) throw othersError;

  const hits = await compareWithRecent(submission, others ?? []);

  for (const hit of hits) {
    const [a, b] = orderedPair(submission.id, hit.other.id);
    const { error: upsertError } = await supabaseAdmin.from('submission_similarity').upsert(
      {
        problem_id: submission.problem_id,
        contest_id: submission.contest_id,
        submission_a: a,
        submission_b: b,
        text_score: hit.scores.text_score,
        structure_score: hit.scores.structure_score,
        combined_score: hit.scores.combined_score,
        method: SIMILARITY_METHOD,
      },
      { onConflict: 'submission_a,submission_b' },
    );
    if (upsertError) {
      log.warn('similarity.persist_failed', { error: upsertError.message, submission_id: submissionId });
    }
  }

  if (hits.length) {
    log.warn('similarity.flagged', {
      submission_id: submissionId,
      problem_id: submission.problem_id,
      pairs: hits.length,
      top_score: hits[0]?.scores.combined_score,
    });
  }

  return { compared: (others ?? []).length, flagged: hits.length };
}

/** تقرير لكل المسائل (بيستخدمه scripts/similarity-report.mjs) */
export async function scanProblem(problemId) {
  const { data: submissions, error } = await supabaseAdmin
    .from('submissions')
    .select('id, user_id, language, code')
    .eq('problem_id', problemId)
    .eq('verdict', 'accepted')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;

  const rows = submissions ?? [];
  const pairs = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      if (rows[i].user_id === rows[j].user_id) continue;
      if (rows[i].language !== rows[j].language) continue;
      const scores = compareCodes(rows[i].code, rows[j].code, rows[i].language);
      const verdict = classify(scores, { textThreshold: config.SIMILARITY_THRESHOLD });
      if (verdict.flagged) {
        pairs.push({ a: rows[i], b: rows[j], scores, verdict });
      }
    }
  }
  return pairs.sort((x, y) => y.scores.combined_score - x.scores.combined_score);
}
