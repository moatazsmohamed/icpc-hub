import { Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import ProblemBank from './pages/ProblemBank';
import ProblemSolve from './pages/ProblemSolve';
import CoachDashboard from './pages/CoachDashboard';
import LiveContest from './pages/LiveContest';
import Profile from './pages/Profile';
import AdminDashboard from './pages/AdminDashboard';
import AdminRoute from './components/AdminRoute';

/**
 * المنصة بتفتح على صفحة رئيسية (landing) بالهوية، وزرار "دخول" فيها بيروح
 * لشاشة تسجيل الدخول. باقي الصفحات متاحة من غير تسجيل دخول — ببيانات حقيقية
 * لو الـ API متاح، وبوضع الديمو لو مش متاح.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/problems" element={<ProblemBank />} />
      <Route path="/problem/:id" element={<ProblemSolve />} />
      <Route path="/coach" element={<CoachDashboard />} />
      <Route path="/contest" element={<LiveContest />} />
      <Route path="/profile" element={<Profile />} />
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
  );
}
