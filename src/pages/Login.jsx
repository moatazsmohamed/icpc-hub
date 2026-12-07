import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Logo from '../components/Logo';
import { IconCheck, IconBolt, IconTarget, IconUsers } from '../components/Icons';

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
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('student');

  const submit = (e) => {
    e.preventDefault();
    navigate(role === 'coach' ? '/coach' : '/problems');
  };

  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__wordmark">
          <Logo size={52} />
          <div>
            <div className="auth__title">ICPC Hub</div>
            <div className="auth__tagline">منصة تدريب وإدارة مسابقات ICPC</div>
          </div>
        </div>

        <h1 className="auth__headline">
          من أول تدريب لحد <em>المسابقة</em> — رحلة واحدة، وبيانات واحدة بتنتقل معاك.
        </h1>

        <div className="auth__points">
          {points.map(({ icon: Icon, text }) => (
            <div className="auth__point" key={text}>
              <span className="auth__point-icon">
                <Icon width={15} height={15} />
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>

        <div className="auth__stats">
          <div className="auth__stat">
            <b className="num">20</b>
            <span>مسألة في البنك</span>
          </div>
          <div className="auth__stat">
            <b className="num">8</b>
            <span>فرق مسجّلة</span>
          </div>
          <div className="auth__stat">
            <b className="num">5</b>
            <span>جولات محاكاة</span>
          </div>
        </div>
      </section>

      <section className="auth__panel">
        <form className="auth-card" onSubmit={submit}>
          <div>
            <h2 className="auth-card__title">
              {mode === 'login' ? 'ادخل على حسابك' : 'اعمل حساب جديد'}
            </h2>
            <p className="auth-card__sub">
              {mode === 'login'
                ? 'سجّل دخولك وكمّل من المكان اللي وقفت عنده.'
                : 'الحساب مجاني بالكامل، ومحتاج بس بريدك الجامعي.'}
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
              تسجيل الدخول
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'auth-tab--active' : ''}`}
              onClick={() => setMode('register')}
            >
              إنشاء حساب
            </button>
          </div>

          <div className="field">
            <span className="field__label">نوع الحساب</span>
            <div className="role-switch">
              <button
                type="button"
                className={`role-option ${role === 'student' ? 'role-option--active' : ''}`}
                onClick={() => setRole('student')}
              >
                <span className="avatar avatar--sm">ط</span>
                <span>
                  <span className="role-option__title">طالب</span>
                  <span className="role-option__sub" style={{ display: 'block' }}>
                    تدريب ومحاكاة
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={`role-option ${role === 'coach' ? 'role-option--active' : ''}`}
                onClick={() => setRole('coach')}
              >
                <span className="avatar avatar--sm">م</span>
                <span>
                  <span className="role-option__title">مدرب</span>
                  <span className="role-option__sub" style={{ display: 'block' }}>
                    متابعة فريق
                  </span>
                </span>
              </button>
            </div>
          </div>

          <label className="field">
            <span className="field__label">البريد الإلكتروني</span>
            <input
              className="input"
              type="email"
              defaultValue="moataz@cis.asu.edu.eg"
              placeholder="name@university.edu.eg"
              autoComplete="email"
            />
          </label>

          <label className="field">
            <span className="field__label">كلمة المرور</span>
            <input
              className="input"
              type="password"
              defaultValue="demo1234"
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </label>

          <div className="auth-row">
            <label className="check">
              <input type="checkbox" defaultChecked />
              <span>افتكرني على الجهاز ده</span>
            </label>
            <a href="#forgot" style={{ color: 'var(--accent)', fontWeight: 600 }}>
              نسيت كلمة المرور؟
            </a>
          </div>

          <button className="btn btn--primary btn--block" type="submit">
            {mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب'}
            <IconCheck width={16} height={16} />
          </button>

          <div className="auth-divider">أو</div>

          <button
            className="btn btn--secondary btn--block"
            type="button"
            onClick={() => navigate('/problems')}
          >
            الدخول بحساب الجامعة
          </button>

          <div className="auth-note">
            <span style={{ color: 'var(--accent)' }}>●</span>
            <span>
              نسخة المرحلة الأولى: مفيش باك إند ولا قاعدة بيانات، والبيانات اللي بتشوفها تجريبية.
              مفيش أي مفتاح أو توكن مخزّن في كود الواجهة.
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
