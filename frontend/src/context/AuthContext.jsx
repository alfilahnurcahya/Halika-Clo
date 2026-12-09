import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, tokenStorage } from '@/lib/api';

const AuthContext = createContext(null);

// Batasi profil pada field yang dijamin oleh kontrak backend.
function normalizeUser(profile) {
  if (!profile) return null;
  const { id, email, name, displayName, isActive, createdAt } = profile;
  return { id, email, name, displayName, isActive, createdAt };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(tokenStorage.get()));
  const [sessionError, setSessionError] = useState(null);

  const checkSession = useCallback(async () => {
    if (!tokenStorage.get()) {
      setUser(null);
      setSessionError(null);
      setChecking(false);
      return null;
    }

    setChecking(true);
    setSessionError(null);
    try {
      const profile = await authApi.me();
      const verifiedUser = normalizeUser(profile);
      setUser(verifiedUser);
      return verifiedUser;
    } catch (error) {
      setUser(null);
      if (error.response?.status === 401 || !tokenStorage.get()) {
        // 401 atau event auth:expired dari interceptor mengakhiri sesi.
        tokenStorage.clear();
        setSessionError(null);
        return null;
      }

      // Gangguan jaringan/server bukan bukti bahwa token sudah tidak valid.
      setSessionError(error);
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  // Validasi token tersimpan saat aplikasi dibuka.
  useEffect(() => {
    if (tokenStorage.get()) checkSession();
  }, [checkSession]);

  useEffect(() => {
    const onExpired = () => {
      tokenStorage.clear();
      setUser(null);
      setSessionError(null);
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const login = useCallback(async (credentials) => {
    const { token, user: profile } = await authApi.login(credentials);
    tokenStorage.set(token);
    const loggedIn = normalizeUser(profile);
    setUser(loggedIn);
    setSessionError(null);
    return loggedIn;
  }, []);

  const logout = useCallback(() => {
    tokenStorage.clear();
    setUser(null);
    setSessionError(null);
  }, []);

  const value = useMemo(
    () => ({ user, checking, sessionError, login, logout, retrySession: checkSession }),
    [user, checking, sessionError, login, logout, checkSession],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
};
