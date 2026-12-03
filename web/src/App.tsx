import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth';
import { Layout } from './components/Layout';
import type { MemberRole } from './domain';
import { AdminMembersPage } from './pages/AdminMembersPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NicknamePage } from './pages/NicknamePage';
import { ReportPage } from './pages/ReportPage';
import { SetupPage } from './pages/SetupPage';
import { SignupPage } from './pages/SignupPage';
import { TalkPage } from './pages/TalkPage';

const homeOf = (role: MemberRole) =>
  role === 'ADMIN' ? '/admin/members' : '/';

// 로그인 가드 + 역할 가드. 역할이 다르면 그 역할의 첫 화면으로 보낸다.
function Guard({ allow }: { allow: MemberRole }) {
  const { member, loading } = useAuth();
  if (loading) return <p role="status">불러오는 중…</p>;
  if (!member) return <Navigate to="/login" replace />;
  if (member.role !== allow)
    return <Navigate to={homeOf(member.role)} replace />;
  return <Outlet />;
}

// 로그인한 회원이 로그인·가입 화면에 오면 첫 화면으로 보낸다.
function GuestOnly() {
  const { member, loading } = useAuth();
  if (loading) return <p role="status">불러오는 중…</p>;
  if (member) return <Navigate to={homeOf(member.role)} replace />;
  return <Outlet />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route element={<GuestOnly />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
            </Route>
            <Route element={<Guard allow="LEARNER" />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/nickname" element={<NicknamePage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="/talk" element={<TalkPage />} />
              <Route path="/report/:sessionId" element={<ReportPage />} />
            </Route>
            <Route element={<Guard allow="ADMIN" />}>
              <Route path="/admin/members" element={<AdminMembersPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
