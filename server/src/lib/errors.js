/**
 * أخطاء الـ API. القاعدة: العميل يشوف رسالة قصيرة ومفيدة، والسيرفر يسجّل
 * التفاصيل. ممنوع أي stack أو رسالة من قاعدة البيانات تخرج للعميل.
 */
import { log, newRequestId } from './logger.js';
import { captureServerError } from '../instrument.js';

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new ApiError(400, 'bad_request', msg, details);
export const unauthorized = (msg = 'محتاج تسجيل دخول') => new ApiError(401, 'unauthorized', msg);
export const forbidden = (msg = 'مش مسموح') => new ApiError(403, 'forbidden', msg);
export const notFound = (msg = 'مش موجود') => new ApiError(404, 'not_found', msg);
export const conflict = (msg) => new ApiError(409, 'conflict', msg);
export const tooMany = (msg, details) => new ApiError(429, 'too_many_requests', msg, details);
// 503: الخدمة شغالة بس ميزة معينة مش متظبطة على السيرفر ده (زي محرك تصحيح).
// expose = الرسالة دي مكتوبة لينا وآمنة للعميل، فتخرج زي ما هي حتى مع 5xx
// (الطالب لازم يقرا "التصحيح مش متفعل" مش "حصل خطأ في السيرفر").
export const unavailable = (code, msg) => {
  const err = new ApiError(503, code, msg);
  err.expose = true;
  return err;
};

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'المسار ده مش موجود' } });
}

/**
 * الخدمة اللي تحت (Supabase/PostgREST، أو وسيط زي Cloudflare) بترجّع أحيانًا
 * صفحة HTML بدل JSON لما تكون واقعة أو بتعدّي حد الاستخدام (502/503/522).
 * قبل كده الخطأ ده كان بيوصل للعميل 500 «حصل خطأ في السيرفر» ويروح Sentry
 * كأنه عيب في الكود (ICPC-HUB-7)، ومفيش أي إشارة إن المشكلة في الخدمة نفسها.
 * دلوقتي بنعرفه ونرجّع 503 برسالة مفهومة، والتفاصيل تفضل في اللوج.
 */
const HTML_BODY_RE = /^\s*<(?:!doctype|html|head|body)\b/i;

export function isUpstreamHtmlError(err) {
  const message = typeof err?.message === 'string' ? err.message : '';
  return message.length > 0 && HTML_BODY_RE.test(message.slice(0, 200));
}

/**
 * أخطاء المكتبات (body-parser / http-errors) بتوصل هنا كأخطاء عادية بـ `type`
 * و`status`، مش ApiError. قبل كده أي خطأ منهم كان بيتحوّل 500، ورسالة الـ
 * parser نفسها كانت بتطلع للعميل (body-parser بيحط expose = true)، فـ JSON
 * مكسور كان بيرجّع 500 "Expected property name..." بدل 400 مفهومة.
 */
const LIBRARY_ERRORS = {
  'entity.parse.failed': [400, 'invalid_json', 'الـ JSON اللي في الطلب مش صالح'],
  'entity.too.large': [413, 'payload_too_large', 'الطلب أكبر من الحد المسموح'],
  'charset.unsupported': [415, 'unsupported_charset', 'ترميز النص مش مدعوم'],
  'encoding.unsupported': [415, 'unsupported_encoding', 'ترميز الضغط مش مدعوم'],
  'request.aborted': [400, 'request_aborted', 'الطلب اتقطع قبل ما يكتمل'],
};

/**
 * تصنيف الخطأ لـ (status, code, message, details) قبل ما يتبعت للعميل.
 * القاعدة: العميل يشوف رسالة قصيرة ومفيدة، والمكتبات ما تسرّبش نصها الداخلي.
 */
export function classifyError(err) {
  if (err instanceof ApiError) {
    const serverError = err.status >= 500;
    return {
      status: err.status,
      code: err.code,
      // 5xx: رسالة عامة إلا لو إحنا كاتبينها ومعلّمينها expose
      message: serverError && err.expose !== true ? 'حصل خطأ في السيرفر' : err.message,
      details: serverError ? undefined : err.details,
    };
  }

  const mapped = LIBRARY_ERRORS[err?.type];
  if (mapped) {
    const [status, code, message] = mapped;
    return { status, code, message, details: undefined };
  }

  // رد HTML من الخدمة اللي تحت = الخدمة نفسها مش متاحة، مش عيب في الكود.
  if (isUpstreamHtmlError(err)) {
    return {
      status: 503,
      code: 'upstream_unavailable',
      message: 'خدمة البيانات مش متاحة دلوقتي، جرّب تاني بعد شوية',
      details: undefined,
    };
  }

  // أي خطأ تاني بـ status رقمي في نطاق 4xx (http-errors) بيتحوّل لرسالة عامة
  // آمنة؛ من غير status أو في نطاق 5xx = خطأ سيرفر من غير أي تفاصيل.
  const raw = Number(err?.status ?? err?.statusCode);
  if (Number.isInteger(raw) && raw >= 400 && raw < 500) {
    return { status: raw, code: 'bad_request', message: 'الطلب مش صالح', details: undefined };
  }
  return { status: 500, code: 'internal_error', message: 'حصل خطأ في السيرفر', details: undefined };
}

export function errorHandler(err, req, res, _next) {
  // الأخطاء اللي بتحصل قبل ميدلوير الـ request-id (زي جسم JSON مكسور) بتوصل
  // هنا من غير req.id، فبنولّد واحد عشان الرد دايمًا يبقى فيه request_id.
  const requestId = req.id || newRequestId();
  req.id = requestId;

  const { status, code, message, details } = classifyError(err);
  const serverError = status >= 500;

  if (serverError) {
    // التفاصيل (stack، أسماء هوستات، رسائل قاعدة البيانات) هنا في اللوج بس
    log.error('request.failed', {
      request_id: req.id,
      method: req.method,
      path: req.path,
      user_id: req.user?.id,
      message: err.message,
      stack: err.stack,
      ...(err.details ? { details: err.details } : {}),
    });
    // نفس الخطأ بيروح لـ Sentry (لو الرصد متظبط) مع request_id عشان نربطه باللوج
    captureServerError(err, {
      request_id: req.id,
      method: req.method,
      path: req.path,
      user_id: req.user?.id,
      code,
    });
  } else {
    log.warn('request.rejected', {
      request_id: req.id,
      method: req.method,
      path: req.path,
      user_id: req.user?.id,
      code,
      message: err.message,
    });
  }

  const body = {
    error: {
      code,
      // 5xx: رسالة عامة بس + request_id — العميل مش بيشوف stack ولا تفاصيل
      // داخلية. الاستثناء الوحيد: رسالة كتبناها إحنا ومعلّمة expose.
      message,
      request_id: requestId,
    },
  };

  // تفاصيل الأخطاء اللي إحنا عاملينها بنفسنا (4xx) مفيدة للعميل؛ تفاصيل 5xx لأ
  if (!serverError && details) body.error.details = details;

  // 429: هيدر Retry-After قياسي — العميل (ووسيط زي CDN) بيقراه من غير ما
  // يفك جسم الرد، وده اللي بيخلي إعادة المحاولة محترمة بدل ما تتكرر فورًا.
  if (status === 429) {
    const retryMs = Number(details?.retry_after_ms);
    if (Number.isFinite(retryMs) && retryMs > 0) {
      res.setHeader('Retry-After', String(Math.ceil(retryMs / 1000)));
    }
  }

  res.status(status).json(body);
}
