/**
 * المدرب الذكي بعد كل تسليم.
 *
 * بيقول للطالب **ليه** حله وقع، وأنهي موضوع يراجعه، وإيه الخطوة الجاية —
 * من غير ما يكشف أي تست مخفي. المدخلات الوحيدة المسموحة:
 *   • verdict (accepted / wrong_answer / time_limit / runtime_error / compile_error)
 *   • أعداد مجمّعة: tests_passed / tests_total
 *   • الموضوع والصعوبة واللغة
 *   • نص الـcompile error (ده بتاع الطالب نفسه، مش تست)
 *
 * ممنوع تمامًا: نص أي تست، مدخلات/مخرجات التستات، أو كود أي حد تاني.
 * الاختبارات بتتأكد إن المخرجات مفيهاش أي أثر لده.
 *
 * المزوّد قابل للتبديل: لو فيه مفتاح LLM في البيئة بيستخدمه، وإلا بيرجع
 * لقواعد حتمية بتشتغل دايمًا — حتى في الديمو من غير أي مفتاح.
 */

export const COACH_PROVIDERS = ['rules', 'gemini', 'groq'];

const TOPIC_STEPS = {
  DP: 'ابدأ بالبرمجة الديناميكية من الحالات الصغيرة: عرّف الحالة، وبعدها الانتقال، وبعدها الأساس.',
  Graphs: 'راجع تمثيل الجراف (adjacency list) والـBFS/DFS قبل المسألة الجاية.',
  Greedy: 'جرّب تثبت إن الاختيار المحلي سليم — لو مش قادر تثبته، يبقى الحل جشع مش صحيح.',
  'Binary Search': 'راجع شرط الرتابة: إيه اللي بيتغير بترتيب ثابت؟ ده اللي بيخلي البحث الثنائي صح.',
  Strings: 'راجع الحالات الحدية: طول صفر، حرف واحد، وحروف متكررة.',
  Math: 'راجع الحدود العددية: هل الناتج ممكن يتجاوز 32-bit؟ استخدم long long من الأول.',
  'Number Theory': 'راجع القاسم المشترك الأكبر والـmodular arithmetic قبل المسألة الجاية.',
  Bitmask: 'راجع العمليات على البتات والـmask loop قبل المسألة الجاية.',
  'Data Structures': 'راجع العمليات المتوقعة على الـstructure: إدخال، بحث، وحذف، وتعقيد كل واحدة.',
};

const VERDICT_WHY = {
  wrong_answer:
    'الحل بيدي نتيجة غلط على حالات معينة. أغلب الوقت ده حالة حدية مش مغطّاة، أو overflow، أو شرط ابتدائي غلط.',
  time_limit:
    'الحل صح منطقيًا بس بطيء على المدخلات الكبيرة. راجع التعقيد: لو O(n²) وn كبير، محتاج تحسين.',
  runtime_error:
    'الحل بيموت أثناء التشغيل. الأسباب الشائعة: فهرس بره الحدود، قسمة على صفر، أو قراءة بعد نهاية المدخلات.',
  compile_error: 'الكود مش بيتصرّف. اقرأ رسالة المترجم من أول سطر، عادةً الخطأ الحقيقي هو الأول.',
  accepted: 'الحل عدّى. لو عايز تتمرن أكتر، جرّب نفس الفكرة على صعوبة أعلى.',
};

const LANGUAGE_TIPS = {
  cpp: 'لو بتقرا كتير، استخدم ios::sync_with_stdio(false) و cin.tie(nullptr).',
  python: 'لو الحل بطيء، شيل الـprint الزيادة واستخدم sys.stdin بدل input.',
  java: 'استخدم BufferedReader و StringBuilder بدل Scanner و System.out في الحلقات.',
};

/**
 * التغذية الراجعة الحتمية (fallback) — بتشتغل من غير أي مفتاح ولا شبكة.
 */
export function ruleBasedCoach({
  verdict = 'wrong_answer',
  testsPassed = null,
  testsTotal = null,
  topic = '',
  difficulty = '',
  language = 'cpp',
} = {}) {
  const why = VERDICT_WHY[verdict] ?? VERDICT_WHY.wrong_answer;
  const step = TOPIC_STEPS[topic] ?? 'راجع المسائل الأساسية في نفس الموضوع قبل ما تعيد المحاولة.';
  const langTip = LANGUAGE_TIPS[language] ?? '';

  let progress = '';
  if (Number.isFinite(testsPassed) && Number.isFinite(testsTotal) && testsTotal > 0) {
    const ratio = testsPassed / testsTotal;
    progress =
      ratio >= 0.8
        ? 'عدّيت أغلب الحالات، فالفكرة قريبة — راجع الحالات الحدية بس.'
        : ratio >= 0.4
          ? 'عدّيت جزء من الحالات، يعني الفكرة الأساسية موجودة وفي تفصيلة ناقصة.'
          : 'الحل وقع من بدري، فالأفضل تراجع الفكرة نفسها قبل التفاصيل.';
  }

  return {
    provider: 'rules',
    why_ar: [why, progress].filter(Boolean).join(' '),
    topic_to_review: topic || null,
    next_step_ar: [step, langTip].filter(Boolean).join(' '),
  };
}

/**
 * المدرب: بيجرّب LLM لو متظبط، وبيرجع للقواعد في أي فشل.
 * `fetchImpl` قابل للحقن عشان الاختبارات تشتغل من غير شبكة.
 */
export function createCoach({
  provider = 'rules',
  apiKey = '',
  model = '',
  fetchImpl = globalThis.fetch,
  timeoutMs = 8000,
} = {}) {
  const enabled = Boolean(apiKey) && provider !== 'rules';

  async function askLlm(input) {
    const prompt = [
      'أنت مدرب برمجة تنافسية. اشرح للطالب ليه حله وقع في ٣ سطور بالعربي.',
      'ممنوع تذكر أي بيانات من تستات المسألة (مدخلات أو مخرجات).',
      `النتيجة: ${input.verdict}`,
      `الموضوع: ${input.topic} — الصعوبة: ${input.difficulty}`,
      Number.isFinite(input.testsPassed) ? `عدّى ${input.testsPassed} من ${input.testsTotal}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const isGemini = provider === 'gemini';
    const url = isGemini
      ? `https://generativelanguage.googleapis.com/v1beta/models/${model || 'gemini-2.0-flash'}:generateContent?key=${apiKey}`
      : 'https://api.groq.com/openai/v1/chat/completions';
    const body = isGemini
      ? { contents: [{ parts: [{ text: prompt }] }] }
      : { model: model || 'llama-3.1-8b-instant', messages: [{ role: 'user', content: prompt }] };
    const headers = isGemini
      ? { 'Content-Type': 'application/json' }
      : { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      const text = isGemini
        ? data?.candidates?.[0]?.content?.parts?.[0]?.text
        : data?.choices?.[0]?.message?.content;
      return typeof text === 'string' && text.trim() ? text.trim() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    provider: enabled ? provider : 'rules',

    async coach(input = {}) {
      const base = ruleBasedCoach(input);
      if (!enabled) return base;
      const text = await askLlm({ ...input, ...base });
      if (!text) return { ...base, provider: 'rules', llm_failed: true };
      return { ...base, provider, llm_text: text };
    },
  };
}
