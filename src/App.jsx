import { Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import ProblemBank from './pages/ProblemBank';
import ProblemSolve from './pages/ProblemSolve';
import CoachDashboard from './pages/CoachDashboard';
import LiveContest from './pages/LiveContest';
import Profile from './pages/Profile';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/problems" element={<ProblemBank />} />
      <Route path="/problem/:id" element={<ProblemSolve />} />
      <Route path="/coach" element={<CoachDashboard />} />
      <Route path="/contest" element={<LiveContest />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="*" element={<Navigate to="/problems" replace />} />
    </Routes>
  );
}
