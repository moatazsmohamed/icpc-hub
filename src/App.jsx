import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import ProblemBank from './pages/ProblemBank';
import ProblemSolve from './pages/ProblemSolve';
import CoachDashboard from './pages/CoachDashboard';
import LiveContest from './pages/LiveContest';
import Profile from './pages/Profile';
import Leaderboard from './pages/Leaderboard';
import Start from './pages/Start';
import PublicProfile from './pages/PublicProfile';
import Community from './pages/Community';
import Submissions from './pages/Submissions';
import AdminDashboard from './pages/AdminDashboard';
import AdminRoute from './components/AdminRoute';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';

/**
 * رابط الاستعادة ممكن يرجع على أي مسار حسب Site URL في Supabase، والتوكنات
 * بتبقى في الهاش. لو لقينا هاش استعادة، بنوديه لصفحة تعيين كلمة المرور.
 */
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
  return (
    <>
      <RecoveryRedirect />
      <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/start" element={<Start />} />
      <Route path="/problems" element={<ProblemBank />} />
      <Route path="/problem/:id" element={<ProblemSolve />} />
      <Route path="/coach" element={<CoachDashboard />} />
      <Route path="/contest" element={<LiveContest />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/u/:handle" element={<PublicProfile />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/community" element={<Community />} />
      <Route path="/submissions" element={<Submissions />} />
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminDashboard />
          </AdminRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
