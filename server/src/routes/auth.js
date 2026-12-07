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
import { badRequest, conflict, tooMany, unauthorized } from '../lib/errors.js';
import { clientIp, cleanText } from '../lib/sanitize.js';
import { log, securityEvent } from '../lib/logger.js';
import { loginThrottle, loginIpLimiter } from '../lib/rateLimit.js';
import { requireAuth } from '../lib/auth.js';

export const authRouter = Router();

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

authRouter.post('/register', async (req, res, next) => {
  try {
    const body = parse(registerSchema, req.body);
    const ip = clientIp(req);

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true, // المنصة تدريبية؛ لو عايز تأكيد إيميل شيل السطر ده
      user_metadata: {
        name: cleanText(body.name, { max: 80, multiline: false }),
        handle: body.handle,
        role: body.role,
        university: body.university ? cleanText(body.university, { max: 120, multiline: false }) : null,
      },
    });

    if (error) {
      if (String(error.message).toLowerCase().includes('already')) {
        throw conflict('الإيميل ده مسجّل بالفعل');
      }
      throw badRequest('التسجيل فشل', [{ field: 'email', message: error.message }]);
    }

    const { data: session, error: signInError } = await supabaseAuth.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });
    if (signInError) throw badRequest('اتعمل الحساب بس الدخول فشل، جرّب تسجل دخول');

    await audit('auth.registered', { userId: data.user.id, ip, meta: { role: body.role } });
    log.info('auth.registered', { user_id: data.user.id, role: body.role });

    res.status(201).json({
      user: { id: data.user.id, email: data.user.email },
      session: {
        access_token: session.session.access_token,
        refresh_token: session.session.refresh_token,
        expires_at: session.session.expires_at,
      },
    });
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

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error) {
      const state = loginThrottle.fail(body.email, ip);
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

authRouter.post('/refresh', async (req, res, next) => {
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
