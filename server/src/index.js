/**
 * نقطة التشغيل.
 */
import { createApp } from './app.js';
import { config, isProd } from './config.js';
import { log } from './lib/logger.js';

const app = createApp();

const server = app.listen(config.PORT, () => {
  log.info('server.started', {
    port: config.PORT,
    env: config.NODE_ENV,
    judge_backend: config.JUDGE_BACKEND,
    judge_service: config.JUDGE_SERVICE_URL,
    piston_fallback: config.JUDGE_FALLBACK_TO_PISTON,
    allowed_origins: config.ALLOWED_ORIGINS,
    rate_limit_submissions: `${config.SUBMISSION_RATE_LIMIT}/${config.SUBMISSION_RATE_WINDOW_MS}ms`,
    login_attempts: config.LOGIN_MAX_ATTEMPTS,
  });
  if (!isProd) {
    console.log(`\n  ICPC Hub API → http://localhost:${config.PORT}\n  health → http://localhost:${config.PORT}/healthz\n`);
  }
});

// إقفال نظيف: بنسيب الطلبات الجارية تخلص بدل ما نقطعها
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    log.info('server.stopping', { signal });
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}

process.on('unhandledRejection', (reason) => {
  log.error('process.unhandled_rejection', { error: String(reason) });
});
process.on('uncaughtException', (err) => {
  log.error('process.uncaught_exception', { error: String(err?.message ?? err) });
  process.exit(1);
});
