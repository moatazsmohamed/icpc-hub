/**
 * أخطاء الـ API. القاعدة: العميل يشوف رسالة قصيرة ومفيدة، والسيرفر يسجّل
 * التفاصيل. ممنوع أي stack أو رسالة من قاعدة البيانات تخرج للعميل.
 */
import { log } from './logger.js';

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

export function errorHandler(err, req, res, _next) {
  const status = err instanceof ApiError ? err.status : 500;
  const code = err instanceof ApiError ? err.code : 'internal_error';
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
      message: serverError && err.expose !== true ? 'حصل خطأ في السيرفر' : err.message,
      request_id: req.id,
    },
  };

  // تفاصيل الأخطاء اللي إحنا عاملينها بنفسنا (4xx) مفيدة للعميل؛ تفاصيل 5xx لأ
  if (!serverError && err.details) body.error.details = err.details;

  res.status(status).json(body);
}
