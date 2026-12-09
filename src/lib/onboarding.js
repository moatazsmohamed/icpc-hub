/**
 * البداية للطالب الجديد — منطق نقي (بدون React) عشان يتختبر لوحده.
 *
 * الفكرة: أي طالب بيفتح المنصة أول مرة لازم يفهم في 30 ثانية هي إيه،
 * ويختار مستواه، ويطلع له 3 مسائل مناسبة يبدأ بيها فورًا، ومعاها نصيحة
 * أولى بتقول له يعمل إيه بالظبط — مش بس "ذاكر".
 */

export const LEVELS = [
  {
    key: 'beginner',
    label: 'مبتدئ',
    difficulty: 'Easy',
    blurb: 'لسه بتبدأ: قراءة المدخلات، الشروط، الحلقات، والمصفوفات.',
  },
  {
    key: 'intermediate',
    label: 'متوسط',
    difficulty: 'Medium',
    blurb: 'بتعرف تحل مسائل بسيطة وعايز تتمرن على البحث الثنائي والجشع والـ DP.',
  },
  {
    key: 'advanced',
    label: 'متقدم',
    difficulty: 'Hard',
    blurb: 'بتستعد لمسابقات قوية وعايز مسائل تحتاج تفكير وتركيب خوارزميات.',
  },
];

/** أول ثلاث خطوات اللي بتشرح المنصة في جمل قصيرة. */
export const STEPS = [
  {
    title: 'اختار مسألة',
    body: 'بنك مسائل بالعربي، مقسم بمواضيع وصعوبة، وكل مسألة فيها أمثلة واختبارات وتلميحات متدرجة.',
  },
  {
    title: 'اكتب الحل وجرّبه',
    body: 'محرر كود جوه الصفحة بيدعم C++ وPython وJava، ولما التصحيح يكون متفعّل بيشغّل حلك على اختبارات المسألة ويقول لك النتيجة.',
  },
  {
    title: 'شوف تقدمك',
    body: 'سجل التسليمات وملفك الشخصي والترتيب العام بيوروك فين، ولو مدربك معاك بيقدر يشوف تقدمك من لوحته.',
  },
];

/** نصيحة أولى لكل مستوى — جملة عملية واحدة تبدأ بيها. */
export function firstTip(levelKey) {
  switch (levelKey) {
    case 'beginner':
      return 'اقرأ الأمثلة الأول: لو فهمت المدخل والمخرج من المثالين، اكتب الحل خطوة خطوة وجرّبه قبل ما تبص على التلميح الأول.';
    case 'intermediate':
      return 'قبل ما تكتب كود، اكتب على ورقة الخطوات بالعربي. بعدها جرّب التلميح الأول بس، وارجع للكود بعد ما تكون عارف الفكرة.';
    case 'advanced':
      return 'حدد أول حاجة: هل المسألة محتاجة بحث ثنائي على الإجابة، ولا DP على المجالات، ولا رسم بياني؟ حدد النوع قبل التفاصيل.';
    default:
      return 'ابدأ بمسألة سهلة واحدة، ولو وقفت خد التلميح الأول بس قبل ما تشوف الحل.';
  }
}

/**
 * اختيار 3 مسائل بداية: كلها من صعوبة المستوى، وكل واحدة من موضوع مختلف لو
 * الإمكان، وبترتيب ثابت (أبجدي بالـ slug) عشان النتيجة متتغيرش بين الزيارات.
 */
export function starterPicks(problems, levelKey, count = 3) {
  const level = LEVELS.find((item) => item.key === levelKey) ?? LEVELS[0];
  const pool = (problems ?? [])
    .filter((problem) => problem && problem.difficulty === level.difficulty)
    .slice()
    .sort((a, b) => String(a.slug ?? a.id).localeCompare(String(b.slug ?? b.id)));

  const picks = [];
  const usedTopics = new Set();
  for (const problem of pool) {
    if (picks.length >= count) break;
    if (usedTopics.has(problem.topic)) continue;
    usedTopics.add(problem.topic);
    picks.push(problem);
  }
  for (const problem of pool) {
    if (picks.length >= count) break;
    if (!picks.includes(problem)) picks.push(problem);
  }
  return picks;
}

/** هل الطالب اختار مستوى قبل كده؟ (بيتخزن محليًا على جهازه) */
export const START_LEVEL_KEY = 'icpc.startLevel';

export function savedLevel(storage) {
  try {
    const value = storage?.getItem(START_LEVEL_KEY);
    return LEVELS.some((level) => level.key === value) ? value : null;
  } catch {
    return null;
  }
}

export function saveLevel(storage, levelKey) {
  try {
    if (LEVELS.some((level) => level.key === levelKey)) storage?.setItem(START_LEVEL_KEY, levelKey);
  } catch {
    /* التخزين المحلي ممكن يكون مقفول — مش مشكلة، الصفحة بتشتغل من غيره */
  }
}
