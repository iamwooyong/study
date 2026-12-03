import { Link } from 'react-router';
import { useAuth } from '../auth';

export function HomePage() {
  const { logout } = useAuth();
  return (
    <>
      <h1>홈</h1>
      <Link to="/setup">학습 시작</Link>{' '}
      <button type="button" onClick={() => void logout()}>
        로그아웃
      </button>
    </>
  );
}
