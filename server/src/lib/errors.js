/**
 * أخطاء الـ API. القاعدة: العميل يشوف رسالة قصيرة ومفيدة، والسيرفر يسجّل
 * التفاصيل. ممنوع أي stack أو رسالة من قاعدة البيانات تخرج للعميل.
 */
import { isProd } from '../config.js';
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

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'not_found', message: 'المسار ده مش موجود' } });
}

export function errorHandler(err, req, res, _next) {
  const status = err instanceof ApiError ? err.status : 500;
  const code = err instanceof ApiError ? err.code : 'internal_error';

  if (status >= 500) {
    log.error('request.failed', {
      request_id: req.id,
      method: req.method,
      path: req.path,
      user_id: req.user?.id,
      message: err.message,
      stack: isProd ? undefined : err.stack,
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

  res.status(status).json({
    error: {
      code,
      message: status >= 500 && isProd ? 'حصل خطأ في السيرفر' : err.message,
      ...(err.details ? { details: err.details } : {}),
      request_id: req.id,
    },
  });
}
