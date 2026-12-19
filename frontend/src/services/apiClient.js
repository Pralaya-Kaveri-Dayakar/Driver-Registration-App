import axios from "axios";
import { API_BASE_URL } from "../utils/constants";

const TOKEN_STORAGE_KEY = "driveverify_auth";

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(authData) {
  if (!authData) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    return;
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(authData));
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

let refreshPromise = null;

apiClient.interceptors.request.use(
  (config) => {
    const auth = getStoredAuth();
    if (auth?.accessToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${auth.accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const statusCode = error?.response?.status;

    const isAuthRoute =
      originalRequest?.url?.includes("/api/auth/send-otp") ||
      originalRequest?.url?.includes("/api/auth/verify-otp") ||
      originalRequest?.url?.includes("/api/auth/refresh-token") ||
      originalRequest?.url?.includes("/api/admin/login");

    if (statusCode === 401 && !originalRequest?._retry && !isAuthRoute) {
      const auth = getStoredAuth();
      if (auth?.refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post(`${API_BASE_URL}/api/auth/refresh-token`, {
                refresh_token: auth.refreshToken,
              })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const refreshRes = await refreshPromise;
          const tokenData = refreshRes.data?.data;
          if (tokenData?.access_token) {
            const updatedAuth = {
              ...auth,
              accessToken: tokenData.access_token,
              refreshToken: tokenData.refresh_token || auth.refreshToken,
            };
            setStoredAuth(updatedAuth);
            window.dispatchEvent(new CustomEvent("auth:refreshed", { detail: updatedAuth }));
            originalRequest.headers.Authorization = `Bearer ${tokenData.access_token}`;
            return apiClient(originalRequest);
          }
        } catch {
          clearStoredAuth();
          window.dispatchEvent(new CustomEvent("auth:expired"));
        }
      } else {
        clearStoredAuth();
        window.dispatchEvent(new CustomEvent("auth:expired"));
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
