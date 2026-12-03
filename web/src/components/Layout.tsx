import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth';

export function Layout() {
  const { member, logout } = useAuth();
  return (
    <>
      <header className="header">
        <Link to="/">스터디 앱</Link>
        {member && (
          <span>
            {member.nickname}
            <button type="button" onClick={() => void logout()}>
              로그아웃
            </button>
          </span>
        )}
      </header>
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
