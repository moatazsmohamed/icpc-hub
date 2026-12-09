import * as Sentry from '@sentry/react';

/**
 * رصد الأخطاء في المتصفح (Sentry).
 *
 * الـ DSN مش سر: ده مفتاح عام مكتوب عشان يتحط في كود الواجهة (Sentry نفسها
 * بتقول كده) — بيسمح بإرسال الأخطاء بس، ومش بيسمح بقراءتها. عشان كده هو
 * مكتوب هنا كافتراضي في نسخة الإنتاج، ولو المشروع اتنقل لمشروع Sentry تاني
 * يكفي VITE_SENTRY_DSN وقت البناء.
 *
 * من غير DSN (تطوير محلي أو اختبارات) كل حاجة بتقف لوحدها: مفيش إرسال، ومفيش
 * أي طلب شبكة، والواجهة شغالة زي ما هي.
 */

const DEFAULT_DSN =
  'https://0dfcc34a42052774cef1aa635ae343b0@o4512570316161024.ingest.us.sentry.io/4512574154473473';

/** الـ DSN الفعلي: متغير البيئة الأول، وبعده الافتراضي في نسخة الإنتاج بس. */
export function resolveDsn(env = {}) {
  const explicit = typeof env.VITE_SENTRY_DSN === 'string' ? env.VITE_SENTRY_DSN.trim() : '';
  if (explicit) return explicit;
  return env.PROD ? DEFAULT_DSN : '';
}

/**
 * بيتنادى مرة واحدة من main.jsx قبل أول رندر.
 * بيرجّع true لو الرصد اتفعّل.
 */
export function initMonitoring(env = import.meta.env ?? {}) {
  const dsn = resolveDsn(env);
  if (!dsn) return false;

  try {
    Sentry.init({
      dsn,
      environment: env.VITE_SENTRY_ENV || env.MODE || 'production',
      // نسبة بسيطة من الجلسات للقياس — مش لازم 100% عشان الحصة تفضل تكفي
      tracesSampleRate: 0.1,
      sendDefaultPii: false,
      // ضوضاء المتصفح/الإضافات: مش أخطاء بتاعتنا ومش بتتصلح عندنا
      ignoreErrors: [
        'ResizeObserver loop limit exceeded',
        'ResizeObserver loop completed with undelivered notifications',
        'Non-Error promise rejection captured',
        /^Loading chunk .* failed/i,
      ],
      beforeSend(event) {
        // مفيش أي توكن أو كوكي يطلع بره: بنشيل الهيدرز الحساسة والجسم لو موجودين
        if (event.request) {
          delete event.request.cookies;
          if (event.request.headers) {
            delete event.request.headers.Authorization;
            delete event.request.headers.authorization;
            delete event.request.headers.Cookie;
            delete event.request.headers.cookie;
          }
          delete event.request.data;
        }
        return event;
      },
    });
    return true;
  } catch (err) {
    // لو حصل أي عطل في التهيئة، التطبيق بيكمل عادي — الرصد ميزة مش شرط
    console.warn('monitoring.disabled', err?.message ?? err);
    return false;
  }
}
