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
import { forgotPasswordSchema, loginSchema, parse, refreshSchema, registerSchema, resetPasswordSchema } from '../lib/validate.js';
import { badRequest, conflict, tooMany, unauthorized, unavailable } from '../lib/errors.js';
import { clientIp } from '../lib/sanitize.js';
import { log, securityEvent } from '../lib/logger.js';
import { loginEmailThrottle, loginIpLimiter, loginThrottle, refreshLimiter, registerLimiter, teamActionLimiter } from '../lib/rateLimit.js';
import { buildCreateUserPayload, buildSignupConfirmRequest, registerResponseBody } from '../lib/registration.js';
import { validateDeleteRequest, teamBlockMessage } from '../lib/accountDeletion.js';
import { optionalAuth, requireAuth } from '../lib/auth.js';
import { config } from '../config.js';
import { createClient } from '@supabase/supabase-js';

const RESET_REDIRECT = `${config.PUBLIC_SITE_URL}/reset-password`;
// رد واحد للحالتين: الإيميل موجود أو لأ. مفيش أي فرق في الحالة ولا النص.
const RESET_REQUEST_MESSAGE =
  'لو الإيميل ده عليه حساب، هيوصلك رابط لإعادة تعيين كلمة المرور. افتح الرابط وحدد كلمة مرور جديدة.';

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
    // الحساب اتعمل من الـ admin API، والـ API ده مش بيبعت رسالة تأكيد لوحده —
    // فبنطلبها هنا صريح، وإلا الحساب بيفضل مقفول ومفيش حاجة بتوصل للطالب.
    const { error: confirmError } = await supabaseAuth.auth.resend(
      buildSignupConfirmRequest(body.email, config.PUBLIC_SITE_URL),
    );
    if (confirmError) {
      // السبب في اللوج بس؛ الرد للعميل واحد في كل الحالات.
      log.warn('auth.confirm_email_failed', {
        email_domain: emailDomain,
        reason: String(confirmError.message ?? confirmError),
      });
    }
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

    const lock = await loginThrottle.check(body.email, ip);
    if (lock.locked) {
      await securityEvent('auth.login_locked', { email_domain: body.email.split('@')[1], ip });
      throw tooMany('الحساب مقفول مؤقتًا بعد محاولات فاشلة كتير', {
        retry_after_ms: lock.retryAfterMs,
      });
    }

    // عدّاد الإيميل لوحده: بيبطّئ المحاولات الموزّعة على IPs مختلفة (من غير قفل).
    const emailDelay = (await loginEmailThrottle.check(body.email)).delayMs;
    if (emailDelay) await sleep(emailDelay);

    const { data, error } = await supabaseAuth.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error) {
      // إيميل مش متأكد ≠ باسورد غلط. Supabase بيرجّع السبب في error.code،
      // وقبل كده كنا بنرمي رسالة واحدة للكل فالطالب يفضل يدوّر على باسورد
      // مش غلط أصلًا. الرسالة دلوقتي بتقول له يعمل إيه، وفيه مسار لإعادة
      // إرسال التأكيد.
      if (error.code === 'email_not_confirmed' || error.code === 'email_not_verified') {
        await audit('auth.login_unconfirmed', { ip, meta: { email_domain: body.email.split('@')[1] } });
        return res.status(403).json({
          error: {
            code: 'email_not_confirmed',
            message: 'لازم تأكد إيميلك الأول. افتح الرسالة اللي بعتناها على بريدك، أو اطلب واحدة جديدة.',
            resend: '/api/auth/resend-confirmation',
          },
        });
      }
      const state = await loginThrottle.fail(body.email, ip);
      await loginEmailThrottle.fail(body.email);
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

    await loginThrottle.reset(body.email, ip);
    await loginEmailThrottle.reset(body.email);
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

/**
 * نسيت كلمة المرور — بيطلب من Supabase يبعت رابط الاستعادة (Supabase Auth نفسه،
 * مفيش جدول توكنات عندنا). الرد دايمًا 202 بنفس النص عشان ما نكشفش مين عنده حساب.
 */
/**
 * POST /api/auth/resend-confirmation — إعادة إرسال رسالة تأكيد الإيميل.
 * نفس قاعدة التسجيل: الرد واحد دايمًا (202) عشان ما نكشفش مين عنده حساب.
 */
authRouter.post('/resend-confirmation', loginIpLimiter, optionalAuth, async (req, res, next) => {
  try {
    // لو الطالب مسجّل دخول، إحنا عارفين إيميله — فبنقدر نقول له الحقيقة:
    // اتبعتت ولا فشلت وليه. للزائر الرد بيفضل 202 دايمًا عشان ما نكشفش
    // مين عنده حساب.
    const signedInEmail = String(req.user?.email ?? '').trim().toLowerCase();
    const email = signedInEmail || String(req.body?.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw badRequest('الإيميل مش صالح');
    }
    const { error } = await supabaseAuth.auth.resend(
      buildSignupConfirmRequest(email, config.PUBLIC_SITE_URL),
    );

    if (error) {
      log.warn('auth.resend_confirmation_failed', {
        email_domain: email.split('@')[1],
        reason: String(error.message ?? error),
      });
      if (!signedInEmail) {
        return res.status(202).json({ message: 'لو الإيميل ده محتاج تأكيد، رسالة جديدة في الطريق.' });
      }
      throw unavailable(
        'email_delivery_failed',
        'الإيميل اتبعت للمزوّد بس الإرسال فشل — غالبًا عنوان البريد نفسه مش موجود أو النطاق غلط. راجع الإيميل أو كلّم الأدمن يفعّل حسابك يدويًا.',
      );
    }

    if (!signedInEmail) {
      return res.status(202).json({ message: 'لو الإيميل ده محتاج تأكيد، رسالة جديدة في الطريق.' });
    }
    res.json({ sent: true, email, message: 'بعتنالك رسالة تأكيد جديدة. بص على البريد (وكمان الـspam).' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', loginIpLimiter, async (req, res, next) => {
  try {
    const body = parse(forgotPasswordSchema, req.body);
    const ip = clientIp(req);
    const emailDomain = body.email.split('@')[1];

    const { error } = await supabaseAuth.auth.resetPasswordForEmail(body.email, {
      redirectTo: RESET_REDIRECT,
    });
    if (error) {
      // بنسجّل السبب من غير ما نبعته للعميل: الرد واحد في كل الحالات.
      log.warn('auth.reset_request_failed', { ip, email_domain: emailDomain, reason: String(error.message ?? error) });
    }
    await audit('auth.password_reset_requested', { ip, meta: { email_domain: emailDomain } });
    return res.status(202).json({ message: RESET_REQUEST_MESSAGE });
  } catch (err) {
    next(err);
  }
});

/**
 * تعيين كلمة مرور جديدة: بنستخدم توكنات الاستعادة اللي Supabase بعتها في
 * الرابط، بنفتح بيها جلسة، وبنحدّث الباسورد. مفيش توكن خاص بينا.
 */
authRouter.post('/reset-password', registerLimiter, async (req, res, next) => {
  try {
    const body = parse(resetPasswordSchema, req.body);
    const ip = clientIp(req);

    const client = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: sessionData, error: sessionError } = await client.auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    });
    if (sessionError || !sessionData?.session) {
      throw badRequest('الرابط انتهى أو مش صالح. اطلب رابط جديد من صفحة نسيت كلمة المرور.');
    }

    const { data: updated, error } = await client.auth.updateUser({ password: body.password });
    if (error) {
      log.warn('auth.reset_failed', { ip, reason: String(error.message ?? error) });
      throw badRequest('مش قادرين نغيّر كلمة المرور بالرابط ده. اطلب رابط جديد وجرّب تاني.');
    }

    await audit('auth.password_reset', { userId: updated?.user?.id, ip });
    return res.json({ ok: true, email: updated?.user?.email ?? null });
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

/**
 * طلب تفعيل دور مدرب — الطالب بيطلبه من ملفه الشخصي، والأدمن هو اللي
 * يوافق من لوحة الإدارة (PATCH /api/admin/users/:id/role). الطلب بيتسجل
 * في audit_log بس ومابيغيّرش الدور: محدش يرقّي نفسه.
 */
authRouter.post('/coach-request', requireAuth, teamActionLimiter, async (req, res, next) => {
  try {
    if (req.user.role !== 'student') {
      throw conflict('حسابك دوره مش طالب — دور المدرب مفعّل عندك بالفعل أو أعلى');
    }

    const { data: existing, error } = await supabaseAdmin
      .from('audit_log')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('action', 'coach.requested')
      .limit(1);
    if (error) throw error;
    if (existing?.length) {
      throw conflict('طلب دور المدرب اتبعت قبل كده — الأدمن بيراجعه من لوحة الإدارة');
    }

    await audit('coach.requested', {
      userId: req.user.id,
      ip: clientIp(req),
      meta: { current_role: req.user.role },
    });
    res.status(201).json({ requested: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    // طلب دور مدرب لسه مستني موافقة؟ التنقّل بيوري تنبيه، والملف الشخصي
    // بيقول «الطلب اتبعت».
    let coachRequestPending = false;
    if (req.user.role === 'student') {
      const { data } = await supabaseAdmin
        .from('audit_log')
        .select('id')
        .eq('action', 'coach.requested')
        .eq('user_id', req.user.id)
        .limit(1)
        .maybeSingle();
      coachRequestPending = Boolean(data);
    }

    res.json({
      // الإيميل غير المؤكد مش بيمنع أي حاجة في المنصة — بيظهر بادج بس.
      email_confirmed: req.user.email_confirmed !== false,
      coach_request_pending: coachRequestPending,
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
  } catch (err) {
    next(err);
  }
});

/**
 * حذف الحساب نهائيًا — من صاحب الحساب نفسه وبس.
 *
 * الحذف بيتطلب 3 حاجات مع بعض:
 *   1. كلمة المرور الحالية، عشان جهاز مفتوح مش يبقى كفاية لحذف حساب.
 *   2. كلمة تأكيد (DELETE) مكتوبة بإيد المستخدم.
 *   3. مفيش فريق باسمه كمدرب — teams.coach_id عنده ON DELETE RESTRICT،
 *      فالسيرفر بيرفض برسالة واضحة بدل ما يفشل بخطأ قاعدة بيانات.
 *
 * الباقي كله بيتشال مع الحساب بالـ cascade: التسليمات، عضوية الفرق،
 * المنشورات، والمراجعات. البروفايل نفسه بيتشال مع مستخدم الـ auth.
 */
authRouter.post('/delete-account', loginIpLimiter, requireAuth, async (req, res, next) => {
  try {
    const password = String(req.body?.password ?? '');
    const confirm = String(req.body?.confirm ?? '').trim();
    const ip = clientIp(req);

    const check = validateDeleteRequest({ password, confirm });
    if (!check.ok) {
      return res.status(400).json({ error: { code: 'validation_error', message: check.message } });
    }
    if (!req.user?.email) {
      return res.status(400).json({
        error: { code: 'validation_error', message: 'مش قادرين نتأكد من الإيميل، سجّل الدخول تاني وجرّب.' },
      });
    }

    const { error: passwordError } = await supabaseAuth.auth.signInWithPassword({
      email: req.user.email,
      password,
    });
    if (passwordError) {
      await audit('auth.delete_account_wrong_password', { userId: req.user.id, ip });
      return res.status(400).json({
        error: { code: 'invalid_credentials', message: 'كلمة المرور غلط.' },
      });
    }

    const { data: teams, error: teamsError } = await supabaseAdmin
      .from('teams')
      .select('id, name')
      .eq('coach_id', req.user.id);
    if (teamsError) throw teamsError;
    const blocked = teamBlockMessage(teams);
    if (blocked) {
      return res.status(409).json({ error: { code: 'team_owned', message: blocked } });
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(req.user.id);
    if (deleteError) throw deleteError;

    await audit('auth.account_deleted', { userId: req.user.id, ip });
    securityEvent('auth.account_deleted', { user_id: req.user.id, ip });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
