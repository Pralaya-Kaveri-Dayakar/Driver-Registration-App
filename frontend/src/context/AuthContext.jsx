import { createContext, useCallback, useEffect, useState } from "react";
import { authService } from "../services/authService";
import {
  clearStoredAuth,
  getStoredAuth,
  setStoredAuth,
} from "../services/apiClient";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => getStoredAuth());

  useEffect(() => {
    const handleRefreshed = (event) => {
      setAuth(event.detail);
    };
    const handleExpired = () => {
      setAuth(null);
    };
    window.addEventListener("auth:refreshed", handleRefreshed);
    window.addEventListener("auth:expired", handleExpired);
    return () => {
      window.removeEventListener("auth:refreshed", handleRefreshed);
      window.removeEventListener("auth:expired", handleExpired);
    };
  }, []);

  const loginDriverWithOtp = useCallback((verifyData) => {
    const nextAuth = {
      accessToken: verifyData.access_token,
      refreshToken: verifyData.refresh_token,
      role: verifyData.user?.role || "driver",
      user: verifyData.user,
    };
    setStoredAuth(nextAuth);
    setAuth(nextAuth);
    return nextAuth;
  }, []);

  const loginAdmin = useCallback((adminData) => {
    const nextAuth = {
      accessToken: adminData.access_token,
      refreshToken: adminData.refresh_token,
      role: adminData.admin?.role || "admin",
      user: adminData.admin,
    };
    setStoredAuth(nextAuth);
    setAuth(nextAuth);
    return nextAuth;
  }, []);

  const updateAuthUser = useCallback((partialUser) => {
    setAuth((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, user: { ...prev.user, ...partialUser } };
      setStoredAuth(updated);
      return updated;
    });
  }, []);

  const logout = useCallback(async () => {
    const current = getStoredAuth();
    try {
      if (current?.accessToken) {
        await authService.logout(current.refreshToken);
      }
    } catch {
      // Ignore network/token errors on logout and clear local session anyway
    } finally {
      clearStoredAuth();
      setAuth(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        auth,
        user: auth?.user || null,
        role: auth?.role || null,
        isAuthenticated: Boolean(auth?.accessToken),
        loginDriverWithOtp,
        loginAdmin,
        updateAuthUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
