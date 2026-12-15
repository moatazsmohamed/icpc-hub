/**
 * middleware الميتريكس: بيقيس مدة كل طلب وبيبعت نقطة لو الـreporter شغال.
 * من غير مفتاح مفيش أي شغل زيادة — بس شوية حساب في الذاكرة.
 */
import { createMetricsReporter, routeTag } from './metrics.js';
import { config } from '../config.js';

const reporter = createMetricsReporter({
  apiKey: config.DD_API_KEY || '',
  site: config.DD_SITE || undefined,
  sampleRate: Number(config.DD_SAMPLE_RATE || 0.1),
});

export const metricsReporter = reporter;

export function metricsMiddleware(req, res, next) {
  if (!reporter.enabled) return next();
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    reporter.record({
      route: routeTag(req),
      method: req.method,
      status: res.statusCode,
      durationMs,
    });
  });
  return next();
}
