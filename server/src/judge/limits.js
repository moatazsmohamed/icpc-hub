/**
 * حدود الوقت والذاكرة الفعلية لكل لغة — في مكان واحد، قبل أي محرك تصحيح.
 *
 * ليه الملف ده موجود: المسألة بيتكتب لها حد زمني واحد (٢ ثانية مثلاً) وده
 * معاير على C++. نفس الحل بـPython بياخد ٣–١٠ أضعاف الوقت، وJava محتاجة
 * ذاكرة أكبر للـ JVM قبل ما تشتغل أصلاً. من غير المعايرة دي الحل الصح
 * بياخد TLE أو MLE على لغة، والطالب بيشوفها "جوابي غلط" وهي مش غلط.
 *
 * الحساب هنا مش في محرك معيّن: نفس الأرقام بتروح لـJudge0 وللـjudge service
 * بتاعنا على الـ VPS، فالحل الواحد بياخد نفس الحكم على المحركين.
 *
 * الأرقام:
 *   • الوقت = وقت المسألة × مضاعف اللغة، وبحد أقصى MAX_TIME_MS (سقف المنصة).
 *   • الذاكرة = أكبر من (ذاكرة المسألة، أرضية اللغة)، وبحد أقصى MAX_MEMORY_MB.
 */

export const LANGUAGE_LIMITS = Object.freeze({
  // C++ هي المرجع اللي المسائل معايرة عليه
  cpp: { timeMultiplier: 1, memoryFloorMb: 256 },
  // Python أبطأ بطبيعتها (تفسير + بدء تشغيل) — ٣× هي العرف في الحكام
  python: { timeMultiplier: 3, memoryFloorMb: 256 },
  // JVM نفسها بتاخد ذاكرة ووقت إقلاع قبل أول سطر من الكود
  java: { timeMultiplier: 2, memoryFloorMb: 512 },
});

/** سقف المنصة الزمني لأي لغة (نفس سقف حقل المسألة). */
export const MAX_TIME_MS = 15000;
/** سقف الذاكرة لأي لغة (نفس سقف حقل المسألة). */
export const MAX_MEMORY_MB = 1024;
const DEFAULT_TIME_MS = 2000;
const DEFAULT_MEMORY_MB = 256;
const MIN_TIME_MS = 100;
const MIN_MEMORY_MB = 16;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * الحدود الفعلية للـ job. بترجع كمان اللي اتطبق، عشان يتسجل في اللوج ويبان
 * ليه التسليم أخد الوقت ده.
 */
export function effectiveLimits({ language, time_limit_ms, memory_limit_mb } = {}) {
  const rules = LANGUAGE_LIMITS[language] ?? { timeMultiplier: 1, memoryFloorMb: DEFAULT_MEMORY_MB };
  const baseTime = clamp(Number(time_limit_ms) || DEFAULT_TIME_MS, MIN_TIME_MS, MAX_TIME_MS);
  const baseMemory = clamp(Number(memory_limit_mb) || DEFAULT_MEMORY_MB, MIN_MEMORY_MB, MAX_MEMORY_MB);

  const timeLimit = clamp(Math.round(baseTime * rules.timeMultiplier), MIN_TIME_MS, MAX_TIME_MS);
  const memoryLimit = clamp(Math.max(baseMemory, rules.memoryFloorMb), MIN_MEMORY_MB, MAX_MEMORY_MB);

  return {
    time_limit_ms: timeLimit,
    memory_limit_mb: memoryLimit,
    applied: {
      base_time_ms: baseTime,
      time_multiplier: rules.timeMultiplier,
      base_memory_mb: baseMemory,
      memory_floor_mb: rules.memoryFloorMb,
    },
  };
}
