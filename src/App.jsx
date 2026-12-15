import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import AdminRoute from './components/AdminRoute';
import { useT } from './i18n/index.js';
import { lazyWithRetry } from './lib/lazyChunk.js';

// الصفحة الرئيسية وتسجيل الدخول بيتحمّلوا مع أول تحميل، والباقي عند فتح صفحته
// بس، عشان الحزمة الأولى تفضل صغيرة على الموبايل.
const ProblemBank = lazyWithRetry(() => import('./pages/ProblemBank'));
const ProblemSolve = lazyWithRetry(() => import('./pages/ProblemSolve'));
const CoachDashboard = lazyWithRetry(() => import('./pages/CoachDashboard'));
const LiveContest = lazyWithRetry(() => import('./pages/LiveContest'));
const Duel = lazyWithRetry(() => import('./pages/Duel'));
const DuelRoom = lazyWithRetry(() => import('./pages/DuelRoom'));
const Practice = lazyWithRetry(() => import('./pages/Practice'));
const Review = lazyWithRetry(() => import('./pages/Review'));
const PostMortem = lazyWithRetry(() => import('./pages/PostMortem'));
const CfPostMortem = lazyWithRetry(() => import('./pages/CfPostMortem'));
const TeamTraining = lazyWithRetry(() => import('./pages/TeamTraining'));
const TeamMode = lazyWithRetry(() => import('./pages/TeamMode'));
const AdminIntegrity = lazyWithRetry(() => import('./pages/AdminIntegrity'));
const AdminBalloons = lazyWithRetry(() => import('./pages/AdminBalloons'));
const TeamLive = lazyWithRetry(() => import('./pages/TeamLive'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const Leaderboard = lazyWithRetry(() => import('./pages/Leaderboard'));
const Start = lazyWithRetry(() => import('./pages/Start'));
const LearningPath = lazyWithRetry(() => import('./pages/LearningPath'));
const PublicProfile = lazyWithRetry(() => import('./pages/PublicProfile'));
const Community = lazyWithRetry(() => import('./pages/Community'));
const Submissions = lazyWithRetry(() => import('./pages/Submissions'));
const SubmissionReview = lazyWithRetry(() => import('./pages/SubmissionReview'));
const AdminDashboard = lazyWithRetry(() => import('./pages/AdminDashboard'));
const ForgotPassword = lazyWithRetry(() => import('./pages/ForgotPassword'));
const ResetPassword = lazyWithRetry(() => import('./pages/ResetPassword'));
const Terms = lazyWithRetry(() => import('./pages/Terms'));
const Privacy = lazyWithRetry(() => import('./pages/Privacy'));
const Security = lazyWithRetry(() => import('./pages/Security'));
const SkillMap = lazyWithRetry(() => import('./pages/SkillMap'));
const Numbers = lazyWithRetry(() => import('./pages/Numbers'));

/**
 * رابط الاستعادة ممكن يرجع على أي مسار حسب Site URL في Supabase، والتوكنات
 * بتبقى في الهاش. لو لقينا هاش استعادة، بنوديه لصفحة تعيين كلمة المرور.
 */
/**
 * انتهاء الجلسة (التجديد في api.js فشل): نحذّر صفحة الدخول بـ ?expired=1
 * عشان المستخدم يعرف إن جلسته خلصت بدل ما يقابل أخطاء غامضة. الصفحات
 * العامة (اللاندنج والبنك والقانوني) مش بتتحوّل — الجلسة مش لازمة ليها.
 */
const PUBLIC_PATHS = new Set([
  '/', '/login', '/forgot-password', '/reset-password', '/terms', '/privacy',
  '/problems', '/contest', '/leaderboard', '/start', '/practice', '/security',
  '/review', '/numbers',
]);

function SessionExpiryRedirect() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const onExpired = () => {
      if (PUBLIC_PATHS.has(pathname) || pathname.startsWith('/problem/') || pathname.startsWith('/u/')) return;
      navigate('/login?expired=1', { replace: true });
    };
    window.addEventListener('icpc:session-expired', onExpired);
    return () => window.removeEventListener('icpc:session-expired', onExpired);
  }, [navigate, pathname]);
  return null;
}

function RecoveryRedirect() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === '/reset-password') return;
    const hash = String(window.location.hash || '');
    if (/access_token=/.test(hash) && /type=recovery/.test(hash)) {
      navigate('/reset-password' + hash, { replace: true });
    }
  }, [navigate, pathname]);
  return null;
}

/**
 * المنصة بتفتح على صفحة رئيسية (landing) بالهوية، وزرار "دخول" فيها بيروح
 * لشاشة تسجيل الدخول. باقي الصفحات متاحة من غير تسجيل دخول — ببيانات حقيقية
 * لو الـ API متاح، وبوضع الديمو لو مش متاح.
 */
export default function App() {
  const t = useT();

  // على الرئيسية بس: بنجهّز حزمة بنك المسائل في وقت الفراغ لأنها أكتر صفحة
  // بيتحوّل لها الزائر من هنا، فأول ضغطة تفتح من غير انتظار.
  useEffect(() => {
    if (window.location.pathname !== '/') return undefined;
    const warm = () => {
      import('./pages/ProblemBank').catch(() => {});
    };
    const canIdle = typeof window.requestIdleCallback === 'function';
    const id = canIdle ? window.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500);
    return () => {
      if (canIdle && typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);

  return (
    <>
      <RecoveryRedirect />
      <SessionExpiryRedirect />
      <Suspense fallback={<div className="route-loading" role="status">{t('جاري التحميل…')}</div>}>
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/start" element={<Start />} />
      <Route path="/path" element={<LearningPath />} />
      <Route path="/problems" element={<ProblemBank />} />
      <Route path="/problem/:id" element={<ProblemSolve />} />
      <Route path="/coach" element={<CoachDashboard />} />
      <Route path="/contest" element={<LiveContest />} />
      <Route path="/duel" element={<Duel />} />
      <Route path="/duel/:id" element={<DuelRoom />} />
      <Route path="/practice" element={<Practice />} />
      <Route path="/review" element={<Review />} />
      <Route path="/post-mortem" element={<PostMortem />} />
      <Route path="/skills" element={<SkillMap />} />
      <Route path="/numbers" element={<Numbers />} />
      <Route path="/cf-postmortem" element={<CfPostMortem />} />
      <Route path="/team" element={<TeamTraining />} />
      <Route path="/team-mode" element={<TeamMode />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/u/:handle" element={<PublicProfile />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/security" element={<Security />} />
      <Route path="/community" element={<Community />} />
      <Route path="/submissions" element={<Submissions />} />
      <Route path="/submissions/:id" element={<SubmissionReview />} />
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminDashboard />
          </AdminRoute>
        }
      />
      <Route
        path="/admin/integrity"
        element={
          <AdminRoute>
            <AdminIntegrity />
          </AdminRoute>
        }
      />
      <Route
        path="/admin/balloons"
        element={
          <AdminRoute>
            <AdminBalloons />
          </AdminRoute>
        }
      />
      <Route path="/team/live" element={<TeamLive />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </>
  );
}
