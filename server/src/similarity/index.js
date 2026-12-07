/**
 * كشف التشابه بين تسليمين — المرحلة 3.
 *
 * بنطلع رقمين منفصلين لأنهم بيدلوا على حاجتين مختلفتين:
 *
 *   text_score      نسخ حرفي (أسماء المتغيرات زي ما هي، نفس الترتيب).
 *                   ده دليل قوي.
 *
 *   structure_score نفس البنية بعد تغيير الأسماء وإعادة التنسيق.
 *                   ده مؤشر بيحتاج مراجعة بشرية، مش دليل.
 *
 * عشان كده التصنيف في classify() بيفرّق بين الحالتين، ومفيش أي عقوبة
 * تلقائية: النتيجة بتتحول لتقرير لمراجعة بشرية.
 */
import { tokenize, literalTokens, normalizedTokens } from './tokenize.js';
import { fingerprint, dice, sharedCount } from './winnowing.js';
import { structureScore } from './structure.js';

export const SIMILARITY_METHOD = 'winnowing+structure-v1';

export function compareCodes(codeA, codeB, language = 'cpp') {
  const tokensA = tokenize(codeA, language);
  const tokensB = tokenize(codeB, language);

  const literalA = fingerprint(literalTokens(tokensA));
  const literalB = fingerprint(literalTokens(tokensB));
  const textScore = dice(literalA, literalB);

  const normA = normalizedTokens(tokensA);
  const normB = normalizedTokens(tokensB);
  const structure = structureScore(normA, normB);

  return {
    text_score: textScore,
    structure_score: structure,
    combined_score: Math.round((0.5 * textScore + 0.5 * structure) * 100) / 100,
    shared_fingerprints: sharedCount(literalA, literalB),
    tokens: { a: tokensA.length, b: tokensB.length },
  };
}

/**
 * التصنيف النهائي.
 * @param {{text_score:number, structure_score:number}} scores
 * @param {{textThreshold?:number, structureThreshold?:number}} opts
 */
export function classify(scores, { textThreshold = 85, structureThreshold = 97 } = {}) {
  if (scores.text_score >= textThreshold) {
    return { flagged: true, reason: 'near_verbatim', label: 'نسخ شبه حرفي' };
  }
  if (scores.structure_score >= structureThreshold && scores.text_score >= 40) {
    return { flagged: true, reason: 'same_structure', label: 'نفس البنية بأسماء مختلفة' };
  }
  return { flagged: false, reason: 'ok', label: 'مفيش تشابه يستاهل المراجعة' };
}
