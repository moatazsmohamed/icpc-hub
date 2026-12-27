/**
 * A pending submission row is the durable work item.
 *
 * judged_at doubles as the short-lived lease/fencing token while verdict is pending.
 * Postgres atomically rechecks the WHERE predicate under concurrent UPDATEs, so
 * the inline request, local worker, recheck and sweep all compete for one lease.
 * An expired lease can be reclaimed; its old owner must never commit a result.
 *
 * No schema change or additional service is required.
 */
import { staleClaimIso } from '../lib/recheck.js';

export async function claimPendingSubmission(db, submissionId, now = Date.now()) {
  const claimedAt = new Date(now).toISOString();
  const { data, error } = await db.from('submissions')
    .update({ judged_at: claimedAt })
    .eq('id', submissionId)
    .eq('verdict', 'pending')
    .or(`judged_at.is.null,judged_at.lt.${staleClaimIso(now)}`)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length === 1 ? claimedAt : null;
}

export async function finishClaimedSubmission(db, submissionId, claimedAt, result, now = Date.now()) {
  if (!claimedAt || !result?.verdict || result.verdict === 'pending') {
    throw new Error('A valid claim and terminal verdict are required');
  }
  const { data, error } = await db.from('submissions')
    .update({ ...result, judged_at: new Date(now).toISOString() })
    .eq('id', submissionId)
    .eq('verdict', 'pending')
    .eq('judged_at', claimedAt)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length === 1;
}

/**
 * Reserve locally before the asynchronous DB claim. Local state is an optimization,
 * not the source of truth: independent instances still compete in Postgres.
 * On failure or completion the reservation is always released.
 */
export async function beginClaimedWork({ db, inFlight, submissionId, process, now = Date.now() }) {
  if (inFlight.has(submissionId)) return null;
  inFlight.add(submissionId);
  try {
    const claimedAt = await claimPendingSubmission(db, submissionId, now);
    if (!claimedAt) {
      inFlight.delete(submissionId);
      return null;
    }
    const work = Promise.resolve()
      .then(() => process(submissionId, claimedAt))
      .finally(() => inFlight.delete(submissionId));
    return { claimedAt, work };
  } catch (error) {
    inFlight.delete(submissionId);
    throw error;
  }
}
