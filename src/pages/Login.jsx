import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import { IconCheck, IconBolt, IconTarget, IconUsers } from '../components/Icons';
import { login, register } from '../lib/endpoints.js';
import { setDemoMode } from '../lib/session.js';
import { API_BASE } from '../lib/api.js';
import { useT } from '../i18n/index.js';
import LanguageSwitch from '../components/LanguageSwitch';
import ThemeSwitch from '../components/ThemeSwitch';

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

export default function Login() {
  const navigate = useNavigate();
  const t = useT();
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('moataz@cis.asu.edu.eg');
  const [password, setPassword] = useState('demo1234');
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [university, setUniversity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const goToApp = (user) => {
    setDemoMode(false);
    navigate(user?.role === 'coach' ? '/coach' : '/problems');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const session =
        mode === 'login'
          ? await login({ email, password })
          : await register({
              email,
              password,
              name,
              handle: handle || undefined,
              role,
              university: university || undefined,
            });
      goToApp(session.user);
    } catch (err) {
      setError(err?.message || t('مش قادر أسجل دخول دلوقتي'));
    } finally {
      setBusy(false);
    }
  };

  const enterDemo = () => {
    setDemoMode(true);
    navigate('/problems');
  };

  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__wordmark">
          <Logo size={52} />
          <div>
            <div className="auth__title">ICPC Hub</div>
            <div className="auth__tagline">{t('منصة تدريب وإدارة مسابقات ICPC')}</div>
          </div>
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

        <div className="auth__stats">
          <div className="auth__stat">
            <b className="num">20</b>
            <span>{t('مسألة في البنك')}</span>
          </div>
          <div className="auth__stat">
            <b className="num">8</b>
            <span>{t('فرق مسجّلة')}</span>
          </div>
          <div className="auth__stat">
            <b className="num">5</b>
            <span>{t('جولات محاكاة')}</span>
          </div>
        </div>
      </section>

      <section className="auth__panel">
        <div className="auth-lang">
          <ThemeSwitch />
          <LanguageSwitch />
        </div>
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h2 className="auth-card__title">
              {mode === 'login' ? t('ادخل على حسابك') : t('اعمل حساب جديد')}
            </h2>
            <p className="auth-card__sub">
              {mode === 'login'
                ? t('سجّل دخولك وكمّل من المكان اللي وقفت عنده.')
                : t('الحساب مجاني بالكامل، ومحتاج بس بريدك الجامعي.')}
            </p>
          </div>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'auth-tab--active' : ''}`}
              onClick={() => setMode('login')}
            >
              {t('تسجيل الدخول')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'auth-tab--active' : ''}`}
              onClick={() => setMode('register')}
            >
              {t('إنشاء حساب')}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <div className="field">
                <span className="field__label">{t('نوع الحساب')}</span>
                <div className="role-switch">
                  <button
                    type="button"
                    className={`role-option ${role === 'student' ? 'role-option--active' : ''}`}
                    onClick={() => setRole('student')}
                  >
                    <span className="avatar avatar--sm">{t('طالب').charAt(0)}</span>
                    <span>
                      <span className="role-option__title">{t('طالب')}</span>
                      <span className="role-option__sub" style={{ display: 'block' }}>
                        {t('تدريب ومحاكاة')}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`role-option ${role === 'coach' ? 'role-option--active' : ''}`}
                    onClick={() => setRole('coach')}
                  >
                    <span className="avatar avatar--sm">{t('مدرب').charAt(0)}</span>
                    <span>
                      <span className="role-option__title">{t('مدرب')}</span>
                      <span className="role-option__sub" style={{ display: 'block' }}>
                        {t('متابعة فريق')}
                      </span>
                    </span>
                  </button>
                </div>
              </div>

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
            />
          </label>

          <label className="field">
            <span className="field__label">{t('كلمة المرور')}</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'register' ? 10 : 1}
              required
            />
          </label>

          <div className="auth-row">
            <label className="check">
              <input type="checkbox" defaultChecked />
              <span>{t('افتكرني على الجهاز ده')}</span>
            </label>
            <a href="#forgot" style={{ color: 'var(--accent)', fontWeight: 600 }}>
              {t('نسيت كلمة المرور؟')}
            </a>
          </div>

          <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
            {busy ? t('لحظة…') : mode === 'login' ? t('تسجيل الدخول') : t('إنشاء الحساب')}
            <IconCheck width={16} height={16} />
          </button>

          <div className="auth-divider">{t('أو')}</div>

          <button className="btn btn--secondary btn--block" type="button" onClick={enterDemo}>
            {t('دخول بوضع الديمو (بيانات تجريبية)')}
          </button>

          {error && (
            <div className="auth-note" role="alert">
              <span style={{ color: 'var(--hard)' }}>●</span>
              <span>
                {error}
                <br />
                <span style={{ color: 'var(--muted-2)' }}>
                  {t('لو الـ API مش شغال، استخدم «دخول بوضع الديمو» عشان تشوف المنصة بالبيانات التجريبية.')}
                </span>
              </span>
            </div>
          )}

          <div className="auth-note">
            <span style={{ color: 'var(--accent)' }}>●</span>
            <span>
              {t('تسجيل الدخول وإنشاء الحساب بيتبعتوا للـ API الحقيقي ({base}). مفيش أي مفتاح أو سر مخزّن في كود الواجهة، والتوكن بيتخزن في الجلسة بس. وضع الديمو بيشغّل نفس الصفحات ببيانات تجريبية لما الـ API مش متاح.', { base: API_BASE })}
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
