import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import * as api from './api';

type AuthState = {
  member: api.Member | null;
  loading: boolean;
  login: (loginId: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<api.Member | null>(null);
  const [loading, setLoading] = useState(true);

  // 401(비로그인)은 member=null로 처리하고, 그 외 오류도 비로그인으로 본다.
  const refresh = useCallback(async () => {
    setMember(await api.getMe().catch(() => null));
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const value = useMemo<AuthState>(
    () => ({
      member,
      loading,
      refresh,
      login: async (loginId, password) =>
        setMember(await api.login(loginId, password)),
      logout: async () => {
        await api.logout().catch(() => undefined);
        setMember(null);
      },
    }),
    [member, loading, refresh],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthContext);
  if (!v) throw new Error('AuthProvider 안에서만 useAuth를 쓸 수 있어요.');
  return v;
}
