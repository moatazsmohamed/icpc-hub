/**
 * Auth routes — غلاف رفيع حوالين Supabase Auth.
 *
 * ليه غلاف أصلًا؟ عشان نقدر نحط قفل المحاولات (5 محاولات) وتسجيل المحاولات
 * في audit_log. Supabase Auth نفسه بيعمل تحديد معدل على مشروعه، لكن ده مش
 * كافي لحماية حساب واحد من تخمين مركّز.
 *
 * حد معروف ومكتوب في docs/security.md: أي حد يقدر يكلم مشروع Supabase
 * مباشرة من غير ما يعدي على الـ API، فالقفل ده بيحمي المسار الرسمي بتاعنا بس.
 * الحل الكامل = قفل في قاعدة البيانات أو WAF على مستوى الـ project.
 */
import { Router } from 'express';
import { supabaseAdmin, supabaseAuth } from '../lib/supabase.js';
import { loginSchema, parse, refreshSchema, registerSchema } from '../lib/validate.js';
import { tooMany, unauthorized } from '../lib/errors.js';
import { clientIp } from '../lib/sanitize.js';
import { log, securityEvent } from '../lib/logger.js';
import { loginEmailThrottle, loginIpLimiter, loginThrottle, refreshLimiter, registerLimiter } from '../lib/rateLimit.js';
import { buildCreateUserPayload, registerResponseBody } from '../lib/registration.js';
import { requireAuth } from '../lib/auth.js';

export const authRouter = Router();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function audit(action, { userId, ip, meta }) {
  try {
    await supabaseAdmin.from('audit_log').insert({
      user_id: userId ?? null,
      action,
      client_ip: ip ?? null,
      meta: meta ?? {},
    });
  } catch (err) {
    log.warn('audit.write_failed', { action, error: String(err?.message ?? err) });
  }
}

authRouter.post('/register', registerLimiter, async (req, res, next) => {
  try {
    const body = parse(registerSchema, req.body);
    const ip = clientIp(req);
    const emailDomain = body.email.split('@')[1];

    const { data, error } = await supabaseAdmin.auth.admin.createUser(buildCreateUserPayload(body));

    if (error) {
      // مفيش تمييز بين "الإيميل مسجّل" وأي فشل تاني، لا في الرسالة ولا في
      // الكود ولا في الحالة: الاتنين 202 بنفس النص. قبل كده كان 409
      // "الإيميل ده مسجّل بالفعل" وده كان بيكشف مين عنده حساب.
      log.warn('auth.register_rejected', { ip, email_domain: emailDomain });
      await audit('auth.register_rejected', { ip, meta: { email_domain: emailDomain } });
      return res.status(202).json(registerResponseBody());
    }

    await audit('auth.registered', { userId: data.user.id, ip, meta: { role: 'student' } });
    log.info('auth.registered', { user_id: data.user.id });
    // مفيش session هنا: الحساب مقفول لحد ما الإيميل يتأكد.
    return res.status(202).json(registerResponseBody());
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', loginIpLimiter, async (req, res, next) => {
  try {
    const body = parse(loginSchema, req.body);
    const ip = clientIp(req);

    const lock = loginThrottle.check(body.email, ip);
    if (lock.locked) {
      await securityEvent('auth.login_locked', { email_domain: body.email.split('@')[1], ip });
      throw tooMany('الحساب مقفول مؤقتًا بعد محاولات فاشلة كتير', {
        retry_after_ms: lock.retryAfterMs,
      });
    }

    // عدّاد الإيميل لوحده: بيمسك المحاولات الموزّعة على IPs مختلفة.
    const emailGate = loginEmailThrottle.check(body.email);
    if (emailGate.blocked) {
      await securityEvent('auth.login_email_locked', { email_domain: body.email.split('@')[1], ip });
      throw tooMany('محاولات كتير على الحساب ده، استنى شوية وجرّب تاني', {
        retry_after_ms: emailGate.retryAfterMs,
      });
    }
    if (emailGate.delayMs) await sleep(emailGate.delayMs);

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error) {
      const state = loginThrottle.fail(body.email, ip);
      loginEmailThrottle.fail(body.email);
      await audit('auth.login_failed', { ip, meta: { email_domain: body.email.split('@')[1] } });
      log.warn('auth.login_failed', { ip, email_domain: body.email.split('@')[1] });
      if (state.locked) {
        await securityEvent('auth.bruteforce_suspected', {
          email_domain: body.email.split('@')[1],
          ip,
          lockout_ms: state.retryAfterMs,
        });
      }
      throw unauthorized('الإيميل أو الباسورد غلط');
    }

    loginThrottle.reset(body.email, ip);
    loginEmailThrottle.reset(body.email);
    await audit('auth.login', { userId: data.user.id, ip });
    log.info('auth.login', { user_id: data.user.id, ip });

    res.json({
      user: { id: data.user.id, email: data.user.email },
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', refreshLimiter, async (req, res, next) => {
  try {
    const body = parse(refreshSchema, req.body);
    const { data, error } = await supabaseAuth.auth.refreshSession({ refresh_token: body.refresh_token });
    if (error || !data.session) throw unauthorized('الجلسة انتهت، سجل دخول تاني');
    res.json({
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    // إلغاء الجلسة عند Supabase — التوكن مايفضلش صالح بعد الخروج
    await supabaseAdmin.auth.admin.signOut(req.user.token).catch(() => {});
    await audit('auth.logout', { userId: req.user.id, ip: clientIp(req) });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
      handle: req.user.handle,
      name: req.user.name,
      role: req.user.role,
      university: req.user.university,
      faculty: req.user.faculty,
      created_at: req.user.created_at,
    },
  });
});
