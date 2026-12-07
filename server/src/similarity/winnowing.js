/**
 * بصمات K-gram (خوارزمية Winnowing المبسّطة).
 *
 * الفكرة: بنقسّم التوكنز لمجموعات طولها k، وبناخد هاش كل مجموعة، وبعدين
 * بنختار أقل هاش في كل نافذة بحجم w. الناتج مجموعة أرقام صغيرة بتوصف الكود
 * بشكل مقاوم للتغييرات السطحية (مسافات، ترتيب بسيط، تغيير اسم متغير لو
 * استخدمنا التوكنز المطبَّعة).
 *
 * التشابه = Dice بين المجموعتين:  2*|A∩B| / (|A|+|B|)
 */

const K = 5; // طول الـ gram
const W = 4; // حجم النافذة

// هاش بسيط وسريع (FNV-1a 32-bit) — مستقر ومفيش فيه عشوائية
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** @returns {Set<number>} بصمات الكود */
export function fingerprint(tokens, { k = K, w = W } = {}) {
  if (!Array.isArray(tokens) || tokens.length === 0) return new Set();
  if (tokens.length < k) return new Set([hash(tokens.join('\u0001'))]);

  const hashes = [];
  for (let i = 0; i + k <= tokens.length; i += 1) {
    hashes.push(hash(tokens.slice(i, i + k).join('\u0001')));
  }

  const prints = new Set();
  for (let i = 0; i + w <= hashes.length; i += 1) {
    let min = hashes[i];
    for (let j = i + 1; j < i + w; j += 1) if (hashes[j] < min) min = hashes[j];
    prints.add(min);
  }
  // آخر نافذة لو الملف قصير
  if (hashes.length < w) hashes.forEach((h) => prints.add(h));
  return prints;
}

/** Dice similarity بين مجموعتين — رقم من 0 لـ 100. */
export function dice(a, b) {
  if (a.size === 0 && b.size === 0) return 100;
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const h of a) if (b.has(h)) shared += 1;
  return Math.round(((2 * shared) / (a.size + b.size)) * 10000) / 100;
}

export function sharedCount(a, b) {
  let shared = 0;
  for (const h of a) if (b.has(h)) shared += 1;
  return shared;
}
