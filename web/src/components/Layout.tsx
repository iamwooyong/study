import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { useAuth } from '../auth';

type Theme = 'light' | 'dark';

// 저장된 선택이 없으면 OS 설정을 따른다. index.html의 인라인 스크립트가 첫 화면 전에 같은 값을 적용한다.
function currentTheme(): Theme {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function Layout() {
  const { member, logout } = useAuth();
  const [theme, setTheme] = useState<Theme>(currentTheme);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {}
    setTheme(next);
  };

  return (
    <>
      <header className="header">
        <Link to="/" className="header-brand">
          스터디 앱
        </Link>
        <span className="header-right">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '라이트 모드로' : '다크 모드로'}
          >
            {theme === 'dark' ? '☀️ 라이트' : '🌙 다크'}
          </button>
          {member && (
            <>
              <span>{member.nickname}</span>
              <button type="button" onClick={() => void logout()}>
                로그아웃
              </button>
            </>
          )}
        </span>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
