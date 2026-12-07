/**
 * البصمة الهيكلية — بتجاوب على سؤال مختلف عن البصمة النصية:
 * "الكود ده مبني بنفس الطريقة؟" حتى لو أسماء المتغيرات اتغيرت والمسافات اتعكست.
 *
 * بنحسب حاجتين:
 *   1) شكل التوكنز المطبَّعة (ID/NUM/STR + الأقواس والعوامل) → بصمات k-gram
 *   2) منحنى العمق (depth profile): كل ما ندخل جوه { أو ( أو [ العمق بيزيد،
 *      فبنطلع هيستوجرام للعمق. ده بيميز "حل بحلقة جوه حلقة جوه شرط" عن
 *      "حل بنداء دالة واحدة" حتى لو التوكنز مختلفة.
 */
import { fingerprint, dice } from './winnowing.js';

export function depthProfile(tokens) {
  const hist = new Array(12).fill(0);
  let depth = 0;
  for (const token of tokens) {
    const v = typeof token === 'string' ? token : token.value;
    if (v === '{' || v === '(' || v === '[') {
      depth += 1;
      hist[Math.min(depth, hist.length - 1)] += 1;
    } else if (v === '}' || v === ')' || v === ']') {
      depth = Math.max(0, depth - 1);
    } else if (/^[A-Za-z_]\w*$/.test(v) || v === 'ID') {
      hist[Math.min(depth, hist.length - 1)] += 1;
    }
  }
  const total = hist.reduce((a, b) => a + b, 0) || 1;
  return hist.map((v) => v / total);
}

export function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** درجة التشابه الهيكلي 0-100 */
export function structureScore(tokensA, tokensB) {
  const shapeA = fingerprint(tokensA, { k: 4, w: 3 });
  const shapeB = fingerprint(tokensB, { k: 4, w: 3 });
  const shapeDice = dice(shapeA, shapeB);
  const depthCos = cosine(depthProfile(tokensA), depthProfile(tokensB)) * 100;
  return Math.round((0.75 * shapeDice + 0.25 * depthCos) * 100) / 100;
}
