import axios from "axios";
import { useAuthStore } from "@/store/auth.store";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8083";

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || "");
    const isAuthEndpoint = reqUrl.includes("/super-admin/auth/");

    if ((status === 401 || status === 403) && !isAuthEndpoint && typeof window !== "undefined") {
      if (status === 401) {
        useAuthStore.getState().logout();
        if (!window.location.pathname.startsWith("/superadmin/login")) {
          window.location.href = "/superadmin/login";
        }
      }
    }
    return Promise.reject(error);
  },
);

export function extractApiError(err: any): string {
  const resData = err?.response?.data;
  if (resData) {
    if (typeof resData.error === "string") return resData.error;
    if (resData.error?.message) {
      return Array.isArray(resData.error.message)
        ? resData.error.message.join(", ")
        : String(resData.error.message);
    }
    if (resData.message) {
      return Array.isArray(resData.message)
        ? resData.message.join(", ")
        : String(resData.message);
    }
  }
  return err?.message || "Unexpected request error occurred.";
}
