/**
 * عميل Codeforces Public API — قراءة بس، من غير أي مفتاح أو حساب.
 *
 * الـAPI عام ومفتوح للـCORS (`access-control-allow-origin: *`)، فبنداء من
 * المتصفح مباشرة. القيود اللي بنحترمها:
 *   • Codeforces بتطلب طلب واحد كل ثانيتين تقريبًا → بنعمل طابور بيفصل بين
 *     النداءات، مش بنرمي طلبات ورا بعضها.
 *   • timeout لكل طلب + إعادة محاولة محدودة (٢) بانتظار متزايد.
 *   • كاش في الذاكرة + sessionStorage لمدة ١٠ دقايق، عشان فتح نفس التقرير
 *     تاني ما يضربش الـAPI من جديد.
 *
 * كل الأخطاء بترجع كـ`CfError` برسالة عربية مفهومة و`kind` يفرّق بين:
 * handle مش موجود، contest مش موجود، مفيش بيانات، API واقع، أو رد بايظ.
 */

export const CF_BASE = 'https://codeforces.com/api';
export const CF_CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_GAP_MS = 2000;

export class CfError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'CfError';
    this.kind = kind;
  }
}

const memory = new Map();
let lastCallAt = 0;

function cacheKey(path) {
  return `icpc.cf.v1:${path}`;
}

function readCache(path) {
  const hit = memory.get(path);
  if (hit && Date.now() - hit.at < CF_CACHE_TTL_MS) return hit.value;
  try {
    const raw = globalThis.sessionStorage?.getItem(cacheKey(path));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.at > CF_CACHE_TTL_MS) return null;
    memory.set(path, parsed);
    return parsed.value;
  } catch {
    return null;
  }
}

function writeCache(path, value) {
  const entry = { at: Date.now(), value };
  memory.set(path, entry);
  try {
    globalThis.sessionStorage?.setItem(cacheKey(path), JSON.stringify(entry));
  } catch {
    /* التخزين مقفول — الذاكرة كفاية */
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** طابور بسيط: كل نداء بيستنى لحد ما يعدّى ثانيتين على اللي قبله. */
let queue = Promise.resolve();
function schedule(fn) {
  const run = queue.then(async () => {
    const wait = MIN_GAP_MS - (Date.now() - lastCallAt);
    if (wait > 0) await sleep(wait);
    lastCallAt = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

function classify(comment = '') {
  const text = String(comment).toLowerCase();
  if (text.includes('not found') && text.includes('handle')) return 'handle-not-found';
  if (text.includes('not found') && text.includes('contest')) return 'contest-not-found';
  if (text.includes('limit')) return 'rate-limited';
  return 'api';
}

async function request(path, { timeoutMs = 8000, retries = 2 } = {}) {
  const cached = readCache(path);
  if (cached) return cached;

  return schedule(async () => {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await fetch(`${CF_BASE}/${path}`, {
          signal: controller?.signal,
          headers: { Accept: 'application/json' },
        });
        const payload = await response.json().catch(() => null);
        if (timer) clearTimeout(timer);
        if (!payload) throw new CfError('api', 'رد Codeforces مش مقروء. جرّب تاني.');
        if (payload.status !== 'OK') {
          const kind = classify(payload.comment);
          throw new CfError(kind, payload.comment || 'Codeforces رجّعت خطأ.');
        }
        writeCache(path, payload.result);
        return payload.result;
      } catch (error) {
        if (timer) clearTimeout(timer);
        if (error instanceof CfError && error.kind !== 'api') throw error;
        lastError = error;
        if (attempt < retries) await sleep(600 * (attempt + 1));
      }
    }
    throw new CfError('network', 'مش قادرين نوصل لـCodeforces دلوقتي. جرّب بعد شوية.');
  });
}

export function validateHandle(handle) {
  const value = String(handle ?? '').trim();
  if (!value) return 'اكتب اسم مستخدم واحد على الأقل.';
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(value)) {
    return `«${value}» مش صيغة handle صحيحة — حروف إنجليزي وأرقام و_ و. و- بس، من ٣ لـ٢٤ حرف.`;
  }
  return null;
}

export function parseHandles(input) {
  const list = String(input ?? '')
    .split(/[\s,،]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(list)];
}

export function validateContestId(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return 'اكتب رقم المسابقة (contest ID).';
  if (!/^\d{1,9}$/.test(raw)) return 'رقم المسابقة لازم يكون أرقام بس.';
  return null;
}

export async function fetchContest(contestId) {
  const result = await request(`contest.standings?contestId=${encodeURIComponent(contestId)}`);
  if (!result?.contest) throw new CfError('contest-not-found', 'المسابقة مش موجودة على Codeforces.');
  return { contest: result.contest, problems: result.problems ?? [] };
}

export async function fetchHandleSubmissions(handle, { count = 10000 } = {}) {
  const result = await request(`user.status?handle=${encodeURIComponent(handle)}&from=1&count=${count}`);
  return Array.isArray(result) ? result : [];
}

/**
 * كل تسليمات المسابقة لكل الـhandles، بنداء واحد لكل handle.
 * وبرضه بنرجّع `historyByHandle`: كل تسليمات الـhandle اللي جبناها (من أي
 * مسابقة) عشان نبني اتجاه الأداء من غير أي طلب زيادة على Codeforces.
 */
export async function fetchContestSubmissions(handles, contestId, { onProgress } = {}) {
  const out = [];
  const missing = [];
  const historyByHandle = {};
  for (const [index, handle] of handles.entries()) {
    onProgress?.({ handle, index, total: handles.length });
    let list = [];
    try {
      list = await fetchHandleSubmissions(handle);
    } catch (error) {
      if (error instanceof CfError && error.kind === 'handle-not-found') {
        missing.push(handle);
        continue;
      }
      throw error;
    }
    historyByHandle[handle] = list;
    for (const submission of list) {
      if (String(submission.contestId) !== String(contestId)) continue;
      out.push({ ...submission, handle });
    }
  }
  return { submissions: out, missingHandles: missing, historyByHandle };
}
