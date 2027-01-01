/**
 * تركيب الـ Express app — ترتيب الميدلوير هو الأمان نفسه، فمكتوب بالتعليقات.
 */
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config, isProd } from './config.js';
import { log, newRequestId } from './lib/logger.js';
import { globalLimiter } from './lib/rateLimit.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { optionalAuth } from './lib/auth.js';
import { clientIp } from './lib/sanitize.js';
import { edgeCacheMiddleware, markNoStore, noStoreForUsers } from './lib/cache.js';
import { authRouter } from './routes/auth.js';
import { problemsRouter } from './routes/problems.js';
import { submissionsRouter } from './routes/submissions.js';
import { contestsRouter } from './routes/contests.js';
import { contestFeedRouter } from './routes/contestFeed.js';
import { teamsRouter } from './routes/teams.js';
import { duelsRouter } from './routes/duels.js';
import { teamContestsRouter } from './routes/teamContests.js';
import { reviewsRouter } from './routes/reviews.js';
import { communityRouter } from './routes/community.js';
import { featuresRouter } from './routes/features.js';
import { statsRouter } from './routes/stats.js';
import { leaderboardRouter } from './routes/leaderboard.js';
import { usersRouter } from './routes/users.js';
import { healthRouter } from './routes/health.js';
import { resourcesRouter } from './routes/resources.js';
import { graphRouter } from './routes/graph.js';
import { metricsMiddleware } from './lib/metricsMiddleware.js';
import { adminRouter } from './routes/admin.js';
import { internalRouter } from './routes/internal.js';
import { analysisRouter } from './routes/analysis.js';

/**
 * الميثودز المسموحة في CORS. لازم تشمل كل ميثود بيستخدمها العميل فعلاً،
 * وإلا المتصفح بيمنع الـ preflight وبيبان للمستخدم كأن الـ API مش موجود.
 * PUT كان ناقص، وده اللي كان بيكسر «تعديل» المسابقة في لوحة الإدارة
 * (PUT /api/admin/contests/:id/problems).
 */
export const CORS_METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'];

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // خلف proxy (Vercel/nginx) — عشان req.ip يبقى IP العميل الحقيقي.
  // القيمة في config.TRUST_PROXY: عدد الهوبات (رقم) أو قايمة CIDR موثوقة.
  // لو false، Express بيرمي x-forwarded-for و req.ip = عنوان الـ peer،
  // وده الافتراضي الآمن (مفيش هيدر من العميل بيغيّر هويته).
  if (config.TRUST_PROXY !== false) app.set('trust proxy', config.TRUST_PROXY);

  // ---------------------------------------------------------------------------
  // 0) request id من أول لحظة: أخطاء جسم الطلب (JSON مكسور، طلب كبير) بتحصل
  //    قبل أي route، ولازم الرد بتاعها يبقى فيه request_id زي أي رد تاني.
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    req.id = newRequestId();
    res.setHeader('x-request-id', req.id);
    next();
  });

  // ---------------------------------------------------------------------------
  // 1) رؤوس الحماية. الـ API بيرجّع JSON بس، فـ CSP بيقفل كل حاجة:
  //    لو حصل XSS في أي مكان، مفيش سكربت هيتنفذ ولا iframe هيفتح.
  // ---------------------------------------------------------------------------
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'none'"],
          'frame-ancestors': ["'none'"],
          'base-uri': ["'none'"],
          'form-action': ["'none'"],
          'sandbox': [],
        },
      },
      hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
      frameguard: { action: 'deny' },
      noSniff: true,
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginResourcePolicy: { policy: 'same-site' },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
    }),
  );

  // ---------------------------------------------------------------------------
  // 2) HTTPS إجباري في الإنتاج (المنصة بتنهي TLS، إحنا بنرفض أي طلب غير مشفّر)
  // ---------------------------------------------------------------------------
  if (isProd) {
    app.use((req, res, next) => {
      if (req.secure || req.get('x-forwarded-proto') === 'https') return next();
      res.status(400).json({ error: { code: 'https_required', message: 'الطلبات لازم تكون على HTTPS' } });
    });
  }

  // ---------------------------------------------------------------------------
  // 3) CORS: الدومين بتاع الواجهة بس. مفيش * ولا credentials.
  // ---------------------------------------------------------------------------
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true); // curl / server-to-server
        if (config.ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
        log.warn('cors.blocked', { origin });
        return callback(null, false);
      },
      methods: CORS_METHODS,
      allowedHeaders: ['authorization', 'content-type'],
      credentials: false,
      maxAge: 600,
    }),
  );

  // ---------------------------------------------------------------------------
  // 4) جسم الطلب: حد صريح (96KB) — أكبر من حد الكود (64KB) بشوية.
  //    أي content-type غير JSON بيترفض قبل ما يوصل لأي route.
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
      const type = req.get('content-type') || '';
      if (!type.includes('application/json')) {
        return res.status(415).json({
          error: { code: 'unsupported_media_type', message: 'لازم application/json' },
        });
      }
    }
    next();
  });
  app.use(express.json({ limit: '96kb', strict: true }));

  // ---------------------------------------------------------------------------
  // 5) access log (من غير أي كود أو توكن) — الـ request id اتحدد في 0)
  // ---------------------------------------------------------------------------
  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      log.info('http.request', {
        request_id: req.id,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration_ms: Date.now() - started,
        ip: clientIp(req),
        user_id: req.user?.id,
      });
    });
    next();
  });

  // ---------------------------------------------------------------------------
  // 6) حد عام لكل IP قبل أي شغل
  // (بيتركّب قبل optionalAuth، فالمفتاح هنا IP بس، مش المستخدم)
  // ---------------------------------------------------------------------------
  app.use(globalLimiter);

  // هوية اختيارية: لو فيه توكن بنعرفه (عشان الـ log والـ solved flags)،
  // ولو مفيش بنكمل كزائر. المسارات اللي بتحتاج دخول بتستخدم requireAuth.
  app.use(optionalAuth);

  // ردود المستخدمين المسجّلين مايتخزنوش في أي كاش (شوف lib/cache.js).
  app.use(noStoreForUsers);

  // ---------------------------------------------------------------------------
  // كاش حدود Vercel للردود العامة: كل نداء بيوصل للدالة بيتحسب تنفيذ على
  // الحساب، والردود دي واحدة لكل زائر. الجدول في lib/cache.js، والشرط إن
  // الطلب ميكونش فيه توكن — ردود المسجّلين بتفضل no-store من فوق.
  // ---------------------------------------------------------------------------
  app.use(edgeCacheMiddleware);

  // كل مسارات المصادقة (فيها توكنات وجلسات) no-store دايمًا، حتى للزائر.
  app.use('/api/auth', (_req, res, next) => {
    markNoStore(res);
    next();
  });

  // ---------------------------------------------------------------------------
  // 7) المسارات
  // ---------------------------------------------------------------------------
  app.use(metricsMiddleware);
  // صحة الخدمة: /healthz و /api/health بنفس المعالج. التاني هو اللي مكتوب في
  // وثائق التشغيل وفي إشارات المراقبة، والأول فضل زي ما هو عشان أي حد بيراقبه.
  app.use('/healthz', healthRouter);
  app.use('/api/health', healthRouter);
  app.use('/api/features', featuresRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/resources', resourcesRouter);
  app.use('/api/graph', graphRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/problems', problemsRouter);
  app.use('/api/submissions', submissionsRouter);
  app.use('/api/contests', contestFeedRouter);
  app.use('/api/contests', contestsRouter);
  // تحليل المهارات: /api/contests/:slug/analysis و /api/me/skill-map
  app.use('/api', analysisRouter);
  // وضع الفريق قبل teamsRouter: مساراته /contests مش هيتفسّر كـ /:id.
  app.use('/api/teams', teamContestsRouter);
  app.use('/api/teams', teamsRouter);
  app.use('/api/duels', duelsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/leaderboard', leaderboardRouter);
  app.use('/api/users', usersRouter);
  // لوحة الإدارة: كل مساراتها أدمن بس (الحماية جوه الراوتر نفسه).
  app.use('/api/admin', adminRouter);
  // مسارات داخلية (كنس التصحيح على serverless) — بتتحمي بتوكن، مش بجلسة.
  app.use('/api/internal', internalRouter);

  app.get('/', (_req, res) => {
    res.json({
      name: 'ICPC Hub API',
      version: '0.1.0',
      endpoints: [
        '/healthz',
        '/api/health',
        '/api/features',
        '/api/auth',
        '/api/problems',
        '/api/submissions',
        '/api/contests',
        '/api/teams',
        '/api/reviews',
        '/api/leaderboard',
        '/api/leaderboard/public',
        '/api/users/:handle',
      ],
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
