import { useEffect, useState } from 'react';
import Brand from '../components/Brand';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IconCheck, IconBolt, IconEye, IconTarget, IconUsers } from '../components/Icons';
import { adoptSession, login, register, resendConfirmation } from '../lib/endpoints.js';
import { API_CONFIGURED, API_HOST } from '../lib/api.js';
import { request } from '../lib/api.js';
import { useT } from '../i18n/index.js';
import { landingPathFor } from '../lib/roles.js';

// نصوص القائمة بتتترجم وقت العرض (مش وقت تحميل الملف)
const points = [
  {
    icon: IconTarget,
    text: 'بنك مسائل مصنّف بالموضوع والمستوى، وكل مسألة بتوريك نسبة الحل قبل ما تبدأ.',
  },
  {
    icon: IconBolt,
    text: 'hints تدريجية بدل الحل الجاهز — كل تلميح بيفتح خطوة تفكير، مش بيحرق المسألة.',
  },
  {
    icon: IconUsers,
    text: 'المدرب بيشوف أداء الفريق كله من مكان واحد، والبيانات جاية من نفس تدريب الطلبة.',
  },
];

/** أرقام بفاصلة الآلاف زي اللاندنج (3,625 مش 3625). */
function fmt(value) {
  return Number.isFinite(value) ? value.toLocaleString('en-US') : '—';
}

export default function Login() {
  const navigate = useNavigate();
  const t = useT();
  // أرقام المنصة بتتقرأ من الـ API وقت فتح الصفحة — مفيش رقم مكتوب في الكود،
  // وبتبقى «—» لو الـ API مش متاح بدل ما تعرض رقم قديم.
  const [stats, setStats] = useState(null);
  useEffect(() => {
    let alive = true;
    request('/api/stats', { auth: false })
      .then((data) => {
        if (alive && data && Number.isFinite(data.problems)) setStats(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  // الصفحة الرئيسية بتبعت `?mode=register&role=coach` على زرار "سجل كمدرب":
  // النية دي بتظهر ملحوظة إن دور المدرب بيحتاج موافقة أدمن بعد التسجيل
  // (الحساب بيبدأ student دايمًا — محدش يرقّي نفسه).
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(() => (searchParams.get('mode') === 'register' ? 'register' : 'login'));
  const coachIntent = searchParams.get('role') === 'coach';
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  // مفيش أي بيانات دخول مكتوبة في الكود: كل اللي بيوصل للمتصفح بيتشاف.
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [university, setUniversity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resendNote, setResendNote] = useState('');
  // لينك التأكيد في الإيميل بيرجع هنا بـ `?confirmed=1`، فنقول للطالب إن حسابه اتفتح.
  // وانتهاء الجلسة (تجديد التوكن فشل) بيرجع بـ `?expired=1` من App.jsx.
  const [notice, setNotice] = useState(() =>
    searchParams.get('confirmed') === '1'
      ? 'الإيميل اتأكد. تقدر تدخل دلوقتي.'
      : searchParams.get('expired') === '1'
        ? 'جلستك انتهت. سجّل دخول تاني عشان تكمل.'
        : null,
  );

  const goToApp = (user) => {
    navigate(landingPathFor(user?.role));
  };

  // رابط تأكيد الإيميل بيرجع بتوكنات جاهزة في الهاش (`type=signup`)، فبنستخدمها
  // على طول: اللي أكّد إيميله بيدخل من غير ما يكتب الإيميل والباسورد تاني.
  // روابط الاستعادة (`type=recovery`) مش بتتلمس هنا — صفحتها ليها.
  useEffect(() => {
    const raw = String(window.location.hash || '').replace(/^#/, '');
    if (!raw) return undefined;
    const params = new URLSearchParams(raw);
    const accessToken = params.get('access_token');
    if (!accessToken || params.get('type') === 'recovery') return undefined;

    let alive = true;
    setBusy(true);
    setNotice('بنجهّز حسابك…');
    adoptSession({
      access_token: accessToken,
      refresh_token: params.get('refresh_token'),
      expires_at: params.get('expires_at'),
    })
      .then((session) => {
        if (!alive) return;
        window.history.replaceState({}, '', window.location.pathname);
        goToApp(session.user);
      })
      .catch(() => {
        if (!alive) return;
        window.history.replaceState({}, '', window.location.pathname);
        setBusy(false);
        setNotice('الإيميل اتأكد. سجّل دخولك.');
      });

    return () => {
      alive = false;
    };
    // مرة واحدة عند فتح الصفحة
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'login') {
        const session = await login({ email, password, remember });
        goToApp(session.user);
        return;
      }

      const result = await register({
        email,
        password,
        name,
        handle: handle || undefined,
        university: university || undefined,
        remember,
      });

      // الـ API بيرد 202 من غير جلسة: الحساب اتعمل بس محتاج تأكيد الإيميل.
      if (result?.needsEmailConfirmation) {
        setNotice(
          coachIntent
            ? `${result.message} ${t('لو ناوي تدرب فريق: بعد ما تأكد إيميلك وتدخل، اطلب دور المدرب من ملفك الشخصي والأدمن هيفعّله.')}`
            : result.message,
        );
        setMode('login');
        setPassword('');
        return;
      }

      goToApp(result.user);
    } catch (err) {
      // إيميل مش متأكد: بنقول له يعمل إيه بدل «الإيميل أو الباسورد غلط».
      if (err?.code === 'email_not_confirmed') {
        setError(err.message || t('لازم تأكد إيميلك الأول'));
        setNeedsConfirm(true);
        return;
      }
      setError(
        err?.message ||
          t(mode === 'login' ? 'مش قادر أسجل دخول دلوقتي' : 'مش قادر أعمل الحساب دلوقتي'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__wordmark">
          <Brand variant="stacked" />
          <div className="auth__tagline">{t('منصة تدريب وإدارة مسابقات ICPC')}</div>
        </div>

        <h1 className="auth__headline">
          {t('من أول تدريب لحد')} <em>{t('المسابقة')}</em> {t('— رحلة واحدة، وبيانات واحدة بتنتقل معاك.')}
        </h1>

        <div className="auth__points">
          {points.map(({ icon: Icon, text }) => (
            <div className="auth__point" key={text}>
              <span className="auth__point-icon">
                <Icon width={15} height={15} />
              </span>
              <span>{t(text)}</span>
            </div>
          ))}
        </div>

        {stats && (
          <div className="auth__stats">
            <div className="auth__stat">
              <b className="num">{fmt(stats.problems)}</b>
              <span>{t('مسألة في البنك')}</span>
            </div>
            <div className="auth__stat">
              <b className="num">{fmt(stats.tests)}</b>
              <span>{t('اختبار بيتحسب عليه الحل')}</span>
            </div>
            <div className="auth__stat">
              <b className="num">{fmt(stats.contests)}</b>
              <span>{t('مسابقة عامة')}</span>
            </div>
          </div>
        )}
      </section>

      <section className="auth__panel">
        <div className="auth-mobile-brand">
          <Brand variant="lockup" />
        </div>
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h2 className="auth-card__title">
              {mode === 'login' ? t('ادخل على حسابك') : t('اعمل حساب جديد')}
            </h2>
            <p className="auth-card__sub">
              {mode === 'login'
                ? t('سجّل دخولك وكمّل من المكان اللي وقفت عنده.')
                : t('الحساب مجاني بالكامل، ومحتاج بس بريدك الجامعي — وهيوصلك إيميل تأكيد قبل ما تقدر تدخل.')}
            </p>
          </div>

          {mode === 'register' && coachIntent && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>{t('حساب المدرب بيحتاج موافقة أدمن: اعمل حسابك عادي، وبعد تأكيد الإيميل اطلب دور المدرب من ملفك الشخصي والأدمن هيفعّله.')}</span>
            </div>
          )}

          <div className="auth-tabs" role="tablist" aria-label={t('الدخول أو إنشاء حساب')}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'auth-tab--active' : ''}`}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              {t('تسجيل الدخول')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'auth-tab--active' : ''}`}
              onClick={() => {
                setMode('register');
                setError(null);
                setNotice(null);
              }}
            >
              {t('إنشاء حساب')}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <label className="field">
                <span className="field__label">{t('الاسم بالكامل')}</span>
                <input
                  className="input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('معتز محمد')}
                  autoComplete="name"
                  required
                />
              </label>

              <label className="field">
                <span className="field__label">{t('اسم المستخدم (handle)')}</span>
                <input
                  className="input"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.toLowerCase())}
                  placeholder="moataz"
                  pattern="[a-z0-9_]{3,32}"
                  title={t('حروف إنجليزي صغيرة وأرقام و _ (3-32 حرف)')}
                />
              </label>

              <label className="field">
                <span className="field__label">{t('الجامعة / الكلية')}</span>
                <input
                  className="input"
                  type="text"
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder={t('جامعة عين شمس — حاسبات ومعلومات')}
                />
              </label>
            </>
          )}

          <label className="field">
            <span className="field__label">{t('البريد الإلكتروني')}</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.edu.eg"
              autoComplete="email"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'auth-form-error' : undefined}
            />
          </label>

          <label className="field">
            <span className="field__label">{t('كلمة المرور')}</span>
            <span className="field__pass">
              <input
                className="input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 10 : 1}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'auth-form-error' : undefined}
              />
              <button
                type="button"
                className="field__pass-btn"
                aria-label={t(showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور')}
                aria-pressed={showPassword}
                onClick={(e) => {
                  e.preventDefault();
                  setShowPassword((v) => !v);
                }}
              >
                <IconEye width={17} height={17} />
              </button>
            </span>
          </label>

          <div className="auth-row">
            <label className="check">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>{t('افتكرني على الجهاز ده')}</span>
            </label>
            <Link to="/forgot-password" className="auth-row__link">
              {t('نسيت كلمة المرور؟')}
            </Link>
          </div>

          <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
            {busy ? t('لحظة…') : mode === 'login' ? t('تسجيل الدخول') : t('إنشاء الحساب')}
            <IconCheck width={16} height={16} />
          </button>

          {notice && (
            <div className="auth-note" role="status">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>{t(notice)}</span>
            </div>
          )}

          {error && (
            <div className="auth-note" role="alert" id="auth-form-error">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>
                {t(error)}
              </span>
            </div>
          )}

          {needsConfirm && (
            <div className="auth-note">
              <span style={{ color: 'var(--accent)' }}>●</span>
              <span>
                {resendNote ? t(resendNote) : t('لسه مستلمتش الرسالة؟')}{' '}
                {!resendNote && (
                  <button
                    type="button"
                    style={{ background: 'none', border: 0, color: 'var(--accent)', cursor: 'pointer', textDecoration: 'underline', padding: 0, font: 'inherit' }}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await resendConfirmation(email);
                        setResendNote('بعتنالك رسالة تأكيد جديدة. بص على البريد (وكمان الـ spam).');
                      } catch {
                        setResendNote('مش قادر أبعت الرسالة دلوقتي. جرّب تاني بعد شوية.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {t('ابعتلي رسالة تأكيد تانية')}
                  </button>
                )}
              </span>
            </div>
          )}

          <div className="auth-note">
            <span style={{ color: 'var(--accent)' }}>●</span>
            <span>
              {API_CONFIGURED
                ? t('تسجيل الدخول وإنشاء الحساب بيتبعتوا للـ API الحقيقي على {host}. مفيش أي مفتاح أو سر مخزّن في كود الواجهة، والتوكن بيتخزن في الجلسة بس.', { host: API_HOST })
                : t('تسجيل الدخول وإنشاء الحساب بيتبعتوا لسيرفر المنصة. مفيش أي مفتاح أو سر مخزّن في كود الواجهة، والتوكن بيتخزن في الجلسة بس.')}
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
