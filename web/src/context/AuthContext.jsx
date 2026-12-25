import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, setToken, getToken, setUnauthorizedHandler } from '../api/client';
import { useLang } from '../i18n';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const { t } = useLang();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (!getToken()) {
        setReady(true);
        return;
      }
      try {
        const data = await api('/auth/me');
        if (!cancelled) setUser(data.user);
      } catch (err) {
        if (err.status === 401) setToken('');
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // A signed-in request refused with 401 means the session is gone, not that the visitor did
  // something wrong: say so and take them to the form that fixes it.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      // One id, so several requests failing at once say it once instead of stacking.
      toast.error(t('auth.sessionExpired'), { id: 'session-expired' });
      navigate('/login', { replace: true });
    });
    return () => setUnauthorizedHandler(null);
  }, [navigate, t]);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await api('/auth/register', { method: 'POST', body: payload });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    // Ask the API to retire the token, then forget it locally. If the request fails
    // (offline, expired) the browser still signs out.
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // nothing to do: the token is dropped below either way
    }
    setToken('');
    setUser(null);
    toast.success(t('account.signedOut'));
  }, [t]);

  // The address book saves through /addresses and hands the full list back, so the
  // signed in user in context stays the one copy the checkout reads.
  const setAddresses = useCallback((addresses) => {
    setUser((current) => (current ? { ...current, addresses: addresses || [] } : current));
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const data = await api('/auth/me', { method: 'PATCH', body: payload });
    setUser(data.user);
    return data.user;
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const data = await api('/auth/password', { method: 'PATCH', body: { currentPassword, newPassword } });
    // The API retires every token minted before the change and answers with one minted
    // after it, so this tab keeps working only if that token replaces the stored one.
    if (data.token) setToken(data.token);
    return data;
  }, []);

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!user) return null;
      const saved = (user.wishlist || []).includes(String(productId));
      const data = saved
        ? await api(`/wishlist/${productId}`, { method: 'DELETE' })
        : await api(`/wishlist/${productId}`, { method: 'POST' });
      setUser((current) => ({ ...current, wishlist: data.items }));
      return !saved;
    },
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      ready,
      isAdmin: user && user.role === 'admin',
      login,
      register,
      logout,
      updateProfile,
      changePassword,
      setAddresses,
      toggleWishlist,
    }),
    [user, ready, login, register, logout, updateProfile, changePassword, setAddresses, toggleWishlist]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
