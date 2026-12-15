/**
 * مصادر مذاكرة لكل موضوع — عبر SerpApi (بحث جوجل).
 *
 * ليه مش بحث بعنوان المسألة؟ لأن المنصة بتبني على إن الطالب يوصّل بنفسه:
 * بحث بعنوان المسألة بيطلّع editorials وحلول جاهزة، وده بيلغي فكرة التلميحات
 * المتدرجة. فالكويري مبني على الموضوع (DP، Graphs، …) وبيرجّع شروحات ومراجع،
 * وكمان بنفلتر أي نتيجة شكلها حل/editorial.
 *
 * المفتاح بييجي من env (`SERPAPI_KEY`) — عمره ما بيتكتب في الكود ولا بيرجع
 * في أي رد. المفتاح اللي عندنا ألف بحث إجمالي (مش شهري)، فالكاش والعدّاد
 * جزء من التصميم مش تحسين.
 */

export const TOPIC_QUERIES = {
  DP: 'dynamic programming tutorial explained beginner guide',
  Graphs: 'graph algorithms bfs dfs tutorial explained',
  Greedy: 'greedy algorithms tutorial explained examples',
  'Data Structures': 'data structures tutorial competitive programming explained',
  Strings: 'string algorithms tutorial competitive programming explained',
  Math: 'competitive programming math number theory tutorial explained',
  'Binary Search': 'binary search on the answer tutorial explained',
  Geometry: 'computational geometry tutorial competitive programming',
};

export const RESOURCE_TOPICS = Object.keys(TOPIC_QUERIES);

/**
 * كويري عربي لكل موضوع. الطالب المصري بيدرس عربي، والمصادر العربية بتوصل
 * أسرع للفهم حتى لو الترميز الإنجليزي هو اللي في المسابقة. البحث العربي
 * مش بديل عن الإنجليزي: الاتنين بيتعرضوا جنب بعض.
 */
export const TOPIC_QUERIES_AR = {
  DP: 'البرمجة الديناميكية شرح مبسط أمثلة',
  Graphs: 'خوارزميات الجراف BFS DFS شرح عربي',
  Greedy: 'الخوارزميات الجشعة Greedy شرح أمثلة',
  'Data Structures': 'هياكل البيانات شرح عربي مسابقات برمجة',
  Strings: 'خوارزميات النصوص Strings شرح عربي',
  Math: 'رياضيات البرمجة التنافسية نظرية الأعداد شرح عربي',
  'Binary Search': 'البحث الثنائي Binary Search شرح عربي',
  Geometry: 'الهندسة الحسابية شرح عربي مسابقات برمجة',
};

export const RESOURCE_LANGS = ['en', 'ar'];

export function normalizeLang(value) {
  const lang = String(value ?? '').trim().toLowerCase();
  return RESOURCE_LANGS.includes(lang) ? lang : 'en';
}

function queryFor(topic, lang) {
  return lang === 'ar' ? TOPIC_QUERIES_AR[topic] : TOPIC_QUERIES[topic];
}

/**
 * التحقق من لينكات المصادر (Browserless) — اختياري. لو مفيش توكن، الدالة
 * بترجّع نفس النتايج زي ما هي، فالمسار بيفضل شغال من غيره.
 */
export { verifyItems } from './linkCheck.js';

/**
 * سقف وقت نداء SerpApi. كان ٨ ثواني وده كان قليل: الخدمة بترد أحيانًا في ٦–٩
 * ثواني، فالنداء كان بيتقطع والمسار يرد 503 والكارت يختفي — والنداء المقطوع
 * بياخد بحث من الرصيد برضه. الدالة على فيرسال مسموح لها ٦٠ ثانية، فـ٢٥ ثانية
 * بتغطي البطيء الطبيعي من غير ما نعلّق الطالب كتير. ومفيش retry عن قصد: كل
 * محاولة تانية بتاكل بحث من الألف.
 */
export const SERPAPI_TIMEOUT_MS = 25000;

/** نتايج شكلها حل/editorial بتتشال قبل ما توصل للطالب. */
const SOLUTION_LOOKING = /(\bsolutions?\b|\beditorials?\b|\banswer key\b|\bwalkthrough of the problem\b|حل المسألة|الحل الكامل)/i;

export class ResourcesUnavailable extends Error {
  constructor(code) {
    super(code);
    this.name = 'ResourcesUnavailable';
    this.code = code;
  }
}

/** بيحوّل رد SerpApi لشكل صغير بنعرضه: عنوان + لينك + مصدر + مقتطف. */
export function parseSerpApi(payload, { limit = 4 } = {}) {
  const organic = payload?.organic_results;
  if (!Array.isArray(organic)) return [];
  const out = [];
  const seen = new Set();
  for (const row of organic) {
    const title = typeof row?.title === 'string' ? row.title.trim() : '';
    const link = typeof row?.link === 'string' ? row.link : '';
    if (!title || !link.startsWith('http')) continue;
    if (SOLUTION_LOOKING.test(`${title} ${link}`)) continue;
    let source = '';
    try {
      source = new URL(link).hostname.replace(/^www\./, '');
    } catch {
      continue;
    }
    if (seen.has(source)) continue;
    seen.add(source);
    out.push({
      title,
      link,
      source,
      snippet: String(row?.snippet ?? '').replace(/\s+/g, ' ').trim().slice(0, 220),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** كاش في الذاكرة لكل موضوع: نفس الموضوع مش بيستهلك بحث تاني. */
export function createResourcesCache({ ttlMs = 6 * 60 * 60 * 1000, max = 64 } = {}) {
  const map = new Map();
  return {
    get(key, now = Date.now()) {
      const hit = map.get(key);
      if (!hit) return null;
      if (now - hit.at > ttlMs) {
        map.delete(key);
        return null;
      }
      return hit.items;
    },
    set(key, items, now = Date.now()) {
      if (!map.has(key) && map.size >= max) {
        const oldest = [...map.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) map.delete(oldest[0]);
      }
      map.set(key, { at: now, items });
    },
    get size() {
      return map.size;
    },
  };
}

/** سقف نداءات حقيقي: المفتاح ألف بحث بس، فبنحاسب نفسنا قبل ما جوجل تحاسبنا. */
export function createCallBudget({ maxCalls = 200 } = {}) {
  let used = 0;
  return {
    take() {
      if (used >= maxCalls) return false;
      used += 1;
      return true;
    },
    get used() {
      return used;
    },
  };
}

/**
 * بيرجّع `{ items, cached }`. بيرمي `ResourcesUnavailable` بالكود:
 * not_configured / unknown_topic / quota_exhausted / bad_key / upstream.
 */
export async function searchResources({
  topic,
  apiKey,
  fetchImpl = fetch,
  cache,
  budget,
  now = Date.now(),
  limit = 4,
  timeoutMs = SERPAPI_TIMEOUT_MS,
  lang = 'en',
  verify,
}) {
  const normalized = normalizeLang(lang);
  const query = queryFor(topic, normalized);
  if (!query) throw new ResourcesUnavailable('unknown_topic');
  if (!apiKey) throw new ResourcesUnavailable('not_configured');

  const cacheKey = `${topic}:${normalized}`;
  const cached = cache?.get(cacheKey, now);
  if (cached) return { items: cached, cached: true };

  if (budget && !budget.take()) throw new ResourcesUnavailable('quota_exhausted');

  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google');
  url.searchParams.set('q', query);
  url.searchParams.set('num', '10');
  url.searchParams.set('hl', normalized);
  if (normalized === 'ar') url.searchParams.set('gl', 'eg');
  url.searchParams.set('api_key', apiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let payload;
  try {
    const res = await fetchImpl(url.toString(), { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) {
      throw new ResourcesUnavailable(res.status === 401 || res.status === 403 ? 'bad_key' : 'upstream');
    }
    payload = await res.json();
  } catch (err) {
    if (err instanceof ResourcesUnavailable) throw err;
    throw new ResourcesUnavailable('upstream');
  } finally {
    clearTimeout(timer);
  }

  if (payload?.error) {
    const msg = String(payload.error);
    throw new ResourcesUnavailable(/run out of searches|quota|plan/i.test(msg) ? 'quota_exhausted' : 'upstream');
  }

  const parsed = parseSerpApi(payload, { limit });
  // التحقق بمتصفح حقيقي قبل ما النتيجة تتحفظ في الكاش: لو اللينك ميت بنشيله،
  // ولو الصفحة عنوانها مختلف بنستخدم عنوانها الحقيقي.
  const items = verify ? await verify(parsed) : parsed;
  if (items.length) cache?.set(cacheKey, items, now);
  return { items, cached: false };
}
