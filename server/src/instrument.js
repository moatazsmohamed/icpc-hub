/**
 * Sentry للسيرفر (icpc-hub-api).
 *
 * القاعدة هنا نفس قاعدة باقي الإعدادات: كل حاجة من متغيرات البيئة. من غير
 * SENTRY_DSN الملف بيسجّل إن الرصد مقفول وبس — مفيش أي استيراد لعميل Sentry
 * ومفيش أي طلب شبكة، والسيرفر شغال عادي.
 *
 * اللي بيتبعت: الخطأ وstack بتاعه وrequest_id والمسار. اللي مبيتبعتش أبدًا:
 * جسم الطلب (فيه كلمات مرور وتوكنات) ولا هيدر Authorization/Cookie.
 */
import * as Sentry from '@sentry/node';

const DSN = String(process.env.SENTRY_DSN ?? '').trim();

let enabled = false;

if (DSN) {
  try {
    Sentry.init({
      dsn: DSN,
      environment: process.env.NODE_ENV || 'development',
      release: process.env.SENTRY_RELEASE || undefined,
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
      sendDefaultPii: false,
      beforeSend(event) {
        if (event.request) {
          delete event.request.data;
          delete event.request.cookies;
          if (event.request.headers) {
            delete event.request.headers.authorization;
            delete event.request.headers.Authorization;
            delete event.request.headers.cookie;
            delete event.request.headers.Cookie;
          }
        }
        // أي حقل بيشبه توكن في extra بيتشال قبل الإرسال
        if (event.extra) {
          for (const key of Object.keys(event.extra)) {
            if (/token|password|secret|authorization|cookie|apikey|api_key/i.test(key)) {
              delete event.extra[key];
            }
          }
        }
        return event;
      },
    });
    enabled = true;
  } catch (err) {
    console.warn('[sentry] تعطّل الرصد من غير أثر على التطبيق:', err?.message ?? err);
  }
}

/**
 * تسجيل خطأ سيرفر. من غير DSN بترجع على طول — الكود اللي بيناديها مش محتاج
 * يعرف إذا كان الرصد شغال ولا لأ.
 */
export function captureServerError(err, context = {}) {
  if (!enabled) return;
  Sentry.captureException(err, {
    tags: {
      ...(context.request_id ? { request_id: context.request_id } : {}),
      ...(context.method ? { method: context.method } : {}),
      ...(context.code ? { error_code: context.code } : {}),
    },
    extra: {
      ...(context.path ? { path: context.path } : {}),
      ...(context.user_id ? { user_id: context.user_id } : {}),
    },
  });
}

/** انتظار خروج آخر الأحداث قبل إقفال العملية (زي uncaughtException). */
export async function flushMonitoring(ms = 2000) {
  if (!enabled) return;
  try {
    await Sentry.flush(ms);
  } catch {
    // مفيش حاجة نعملها لو الفلاش نفسه فشل
  }
}

export const monitoringEnabled = enabled;
