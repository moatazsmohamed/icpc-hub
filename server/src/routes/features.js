/**
 * /api/features — إيه اللي شغال في السيرفر ده دلوقتي.
 *
 * الواجهة بتسأل عليه قبل ما تورّي زرار زي "مراجعة الكود" — فالزرار ما يظهرش
 * لو الميزة مقفولة. مفيش أي سر هنا: أعلام تشغيل بس.
 */
import { Router } from 'express';
import { config } from '../config.js';
import { judgingEnabled } from '../judge/policy.js';

export const featuresRouter = Router();

featuresRouter.get('/', (_req, res) => {
  res.json({
    ai_review: config.AI_REVIEW_ENABLED,
    review_engine: config.AI_REVIEW_ENABLED ? 'static-analyzer' : null,
    judge_backend: config.JUDGE_BACKEND,
    // false = مفيش محرك تصحيح على السيرفر ده؛ الواجهة تعطّل زرار التسليم
    judging_enabled: judgingEnabled(config.JUDGE_BACKEND),
    similarity: config.SIMILARITY_ENABLED,
    hints: 'authored',
    // أسماء اللغات اللي POST /api/submissions بيقبلها بالحرف. الواجهة بتبعت
    // 'cpp' مش 'cpp17' — أي اسم تاني بيرجع 400 validation_error.
    languages: ['cpp', 'python', 'java'],
    max_code_bytes: config.MAX_CODE_BYTES,
    submission_rate_limit: `${config.SUBMISSION_RATE_LIMIT}/${Math.round(config.SUBMISSION_RATE_WINDOW_MS / 1000)}s`,
  });
});
