/**
 * مراجعة الكود بعد القبول — تحليل ساكن محلي (static analysis).
 *
 * ليه مش LLM؟ عشان المسار الأساسي للمنصة يبقى بدون أي API مدفوع ومفتاح.
 * التحليل ده بيشتغل على نص الكود بس، مفيش أي نداء شبكة، ومفيش أي بيانات
 * بتطلع من السيرفر. لو حبيت تحط موديل مكانه، نقطة الاستبدال واحدة:
 * الدالة generateReview تحت — الباقي (الصلاحيات والمسار) ما بيتغيّرش.
 *
 * الحد المعروف: تقدير التعقيد من شكل الكود تقريبي، مش قياس تنفيذ. عشان كده
 * الرد بيقول "تقديري" ومش بيدّعي إنه حكم على صحة الحل.
 */

const COMMENT_RE = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*/g;
const STRING_RE = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;

/** بنشيل التعليقات والنصوص عشان نحسب على الكود الفعلي بس. */
export function stripNoise(code) {
  return String(code ?? '')
    .replace(COMMENT_RE, ' ')
    .replace(STRING_RE, '""');
}

/** أقصى عمق تداخل للأقواس — مؤشر على تداخل الحلقات والشروط. */
function maxBraceDepth(code) {
  let depth = 0;
  let max = 0;
  for (const char of code) {
    if (char === '{') {
      depth += 1;
      max = Math.max(max, depth);
    } else if (char === '}') {
      depth = Math.max(0, depth - 1);
    }
  }
  return max;
}

function countMatches(code, regex) {
  const matches = code.match(regex);
  return matches ? matches.length : 0;
}

const LOOP_PATTERNS = /\b(for|while)\b/g;
const SORT_PATTERNS = /\b(sort|sorted|priority_queue|multiset|set)\b/;
const HASH_PATTERNS = /\b(unordered_map|unordered_set|HashMap|HashSet|dict|set\(|defaultdict|Counter)\b/;
const BINARY_SEARCH = /while\s*\(\s*(l|lo|low|left)\s*(<=|<)\s*(r|hi|high|right)\s*\)/;
const MEMO_PATTERNS = /\b(memo|cache|dp|memoization|@lru_cache)\b/;
const RECURSION_HINT = /\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;

/** بيقدّر التعقيد الزمني من شكل الحلقات والفرز والاستدعاء الذاتي. */
export function estimateComplexity(code, language) {
  const body = stripNoise(code);
  const loops = countMatches(body, LOOP_PATTERNS);
  const depth = maxBraceDepth(body);
  const hasSort = SORT_PATTERNS.test(body);
  const hasHash = HASH_PATTERNS.test(body);
  const hasBinarySearch = BINARY_SEARCH.test(body);
  const hasMemo = MEMO_PATTERNS.test(body);

  // استدعاء ذاتي: دالة بتستدعي نفسها (كلمات اللغة مش دوال)
  const KEYWORDS = new Set([
    'for',
    'while',
    'if',
    'else',
    'switch',
    'case',
    'catch',
    'do',
    'return',
    'sizeof',
    'function',
    'def',
    'try',
  ]);
  const names = new Set();
  for (const match of body.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\([^)]*\)\s*\{/g)) {
    if (!KEYWORDS.has(match[1])) names.add(match[1]);
  }
  const recursive = [...names].some((name) => {
    const uses = countMatches(body, new RegExp(`\\b${name}\\s*\\(`, 'g'));
    return uses > 1;
  });

  const reasons = [];

  let time = 'O(1)';
  if (recursive) {
    time = hasMemo ? 'O(n) تقريبًا (recursion + memo)' : 'O(2^n) تقريبًا (recursion بدون memo)';
    reasons.push(hasMemo ? 'استدعاء ذاتي مع تخزين نتائج' : 'استدعاء ذاتي بدون تخزين نتائج');
  } else if (hasBinarySearch && loops <= 2) {
    time = loops > 1 ? 'O(n log n) تقريبًا' : 'O(log n) تقريبًا';
    reasons.push('نمط بحث ثنائي');
  } else if (loops === 0) {
    time = 'O(1) تقريبًا';
    reasons.push('مفيش حلقات');
  } else if (loops === 1) {
    time = hasSort ? 'O(n log n) تقريبًا' : 'O(n) تقريبًا';
    reasons.push(hasSort ? 'حلقة واحدة + فرز' : 'حلقة واحدة');
  } else if (loops === 2) {
    time = hasSort && hasHash ? 'O(n log n) تقريبًا' : 'O(n²) تقريبًا';
    reasons.push('حلقتين');
  } else {
    time = loops >= 3 ? 'O(n³) تقريبًا أو أكتر' : 'O(n²) تقريبًا';
    reasons.push(`${loops} حلقات`);
  }

  const spaceBits = [];
  let space = 'O(1)';
  if (/\b(vector|array|list|\[\]|new\s+\w+\[)/.test(body) && loops > 0) {
    space = loops >= 2 ? 'O(n²) تقريبًا' : 'O(n) تقريبًا';
    spaceBits.push('مصفوفة/حاوية بحجم المدخلات');
  }
  if (hasHash) {
    space = space === 'O(1)' ? 'O(n) تقريبًا' : space;
    spaceBits.push('hash map/set');
  }
  if (recursive && !hasMemo) space = 'O(n) تقريبًا (stack)';

  return {
    time_complexity: time,
    space_complexity: space,
    basis: [...reasons, ...spaceBits].join(' · ') || 'شكل الكود',
    metrics: { loops, max_depth: depth, has_sort: hasSort, has_hash: hasHash, recursive },
    language,
  };
}

/** ملاحظات أسلوب وأداء — كلها من الكود نفسه، مش تخمين على المسألة. */
export function styleNotes(code, language) {
  const notes = [];
  const raw = String(code ?? '');
  const lines = raw.split('\n');

  const longLines = lines.filter((line) => line.length > 120).length;
  if (longLines > 0) {
    notes.push({ level: 'أسلوب', text: `${longLines} سطر أطول من 120 حرف — صعّب قراءته على المراجع.` });
  }

  if (language === 'cpp') {
    if (!/sync_with_stdio|scanf|getchar_unlocked/.test(raw)) {
      notes.push({
        level: 'أداء',
        text: 'مفيش تسريع للإدخال (ios::sync_with_stdio(false)) — مع مدخلات كبيرة ممكن يبقى أبطأ من اللازم.',
      });
    }
    if (/\bint\s+\w+\s*=\s*0\s*;/.test(raw) && !/\blong\s+long\b/.test(raw)) {
      notes.push({
        level: 'دقة',
        text: 'في متغيرات int ومفيش long long — لو المجاميع كبيرة ممكن يحصل overflow.',
      });
    }
  }

  if (language === 'python') {
    if (/\binput\s*\(\s*\)/.test(raw) && /for\s+.*\bin\b[\s\S]{0,80}range/.test(raw)) {
      notes.push({
        level: 'أداء',
        text: 'بتستخدم input() جوه حلقة — sys.stdin.buffer.read().split() أسرع بكتير مع مدخلات كبيرة.',
      });
    }
    if (/for\s+\w+\s+in\s+range\([^)]*\)\s*:\s*\n\s*for\s+\w+\s+in\s+range/.test(raw)) {
      notes.push({ level: 'أداء', text: 'حلقتين متداخلتين — لو المدخلات 10^5 ده هيبقى بطيء.' });
    }
  }

  if (language === 'java') {
    if (/\bScanner\b/.test(raw)) {
      notes.push({
        level: 'أداء',
        text: 'Scanner بطيء مع المدخلات الكبيرة — BufferedReader + StringTokenizer أسرع.',
      });
    }
  }

  if (/\bgoto\b/.test(raw)) {
    notes.push({ level: 'أسلوب', text: 'في goto — صعّب تتبع التنفيذ، ينفع يتشال بـ break/continue.' });
  }

  if (/\bwhile\s*\(\s*(true|1)\s*\)/.test(raw) && !/\bbreak\b/.test(raw)) {
    notes.push({ level: 'خطر', text: 'حلقة while(true) من غير break — احتمال loop لا نهائي.' });
  }

  if (maxBraceDepth(stripNoise(raw)) > 6) {
    notes.push({ level: 'أسلوب', text: 'تداخل الأقواس عميق — ينفع تقسّم المنطق لدوال أصغر.' });
  }

  if (!notes.length) {
    notes.push({ level: 'تمام', text: 'مفيش ملاحظات أسلوب أو أداء واضحة في الكود ده.' });
  }

  return notes.slice(0, 6);
}

/**
 * نقطة الاستبدال الوحيدة لو حبيت تحط موديل لغوي مكان التحليل الساكن.
 * (لازم تفضل على السيرفر — المفتاح عمره ما يظهر في الواجهة.)
 */
export function generateReview({ code, language }) {
  return {
    enabled: true,
    generated_by: 'static-analyzer',
    ...estimateComplexity(code, language),
    notes: styleNotes(code, language),
  };
}
