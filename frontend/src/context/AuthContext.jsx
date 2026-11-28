import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  bootstrapSession,
  clearAccessToken,
  registerRequest,
  signInRequest,
  signOutRequest,
} from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    const expireSession = () => { if (active) setUser(null); };
    window.addEventListener('splitease:session-expired', expireSession);
    bootstrapSession()
      .then((payload) => {
        if (active) setUser(payload.user);
      })
      .catch(() => {
        clearAccessToken();
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setStatus('ready');
      });
    return () => { active = false; window.removeEventListener('splitease:session-expired', expireSession); };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const payload = await signInRequest(credentials);
    setUser(payload.user);
    return payload.user;
  }, []);

  const register = useCallback(async (details) => {
    const payload = await registerRequest(details);
    setUser(payload.user);
    return payload.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await signOutRequest();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, status, signIn, register, signOut }), [user, status, signIn, register, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
