import { useWebAuthStore } from "@/store/web-auth.store";
import { dispatchHttp403Enforcement } from "./enforcement-events";
import { toast } from "sonner";

export const WEB_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8083";

export const WEB_WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") || WEB_API_BASE_URL;

export interface WebApiError extends Error {
  status?: number;
  code?: string;
  suspensionReason?: string | null;
  limitReached?: boolean;
  requiredModules?: string[];
  isPlanExpired?: boolean;
  tierName?: string;
  isIndependent?: boolean;
  raw?: unknown;
}

let sessionExpiring = false;

type ActivityListener = (activeCount: number) => void;
const activityListeners = new Set<ActivityListener>();
let activeMutationCount = 0;

export interface CreditSyncPayload {
  balance?: number;
  creditsSpent?: number;
}
type CreditSyncListener = (info?: CreditSyncPayload) => void;
const creditSyncListeners = new Set<CreditSyncListener>();
const CREDIT_CONSUMING_ENDPOINT_RE =
  /\/(api\/(ai|tutor|notes|upload|study-plan)|note-study|learning|exam-tracks|drills|pq|adaptive-plan|games|arcade|credits)\b/i;

export function subscribeCreditSync(listener: CreditSyncListener): () => void {
  creditSyncListeners.add(listener);
  return () => {
    creditSyncListeners.delete(listener);
  };
}

export function notifyCreditSync(info?: CreditSyncPayload): void {
  creditSyncListeners.forEach((listener) => {
    try {
      listener(info);
    } catch {
      // ignore subscriber errors
    }
  });
}

function updateActiveMutations(delta: number) {
  activeMutationCount = Math.max(0, activeMutationCount + delta);
  activityListeners.forEach((listener) => {
    try {
      listener(activeMutationCount);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeGlobalWebActivity(
  listener: ActivityListener,
): () => void {
  activityListeners.add(listener);
  listener(activeMutationCount);
  return () => {
    activityListeners.delete(listener);
  };
}

function handleExpiredSession(errorCode?: string) {
  if (sessionExpiring || typeof window === "undefined") return;
  sessionExpiring = true;

  useWebAuthStore.getState().logout();
  if (errorCode === "SESSION_REPLACED") {
    toast.error(
      "You were signed out because this account signed in on another device.",
    );
  } else {
    toast.error("Your session expired. Please sign in again.");
  }

  if (!window.location.pathname.startsWith("/auth/")) {
    window.location.replace("/auth/login");
  }

  setTimeout(() => {
    sessionExpiring = false;
  }, 4000);
}

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  preserveEnvelope?: boolean;
}

async function webRequest<T = unknown>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${WEB_API_BASE_URL}${cleanEndpoint}`;

  const { accessToken, activeSchoolId } = useWebAuthStore.getState();

  const headers = new Headers(options.headers || {});
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  if (activeSchoolId && !headers.has("x-school-id")) {
    headers.set("x-school-id", activeSchoolId);
  }

  const method = String(options.method || "GET").toUpperCase();
  const isSilentTelemetry = /\/(click|read|motivation-gen)(\?|$)/i.test(
    cleanEndpoint,
  );
  const trackAsAction =
    method !== "GET" && method !== "HEAD" && !isSilentTelemetry;

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 25_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  let payload: any = {};
  if (trackAsAction) updateActiveMutations(1);
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    payload = await response.json().catch(() => ({}));
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(
        "Request timed out while contacting StudentSpark. Please check your connection.",
      );
    }
    throw new Error(
      err?.message || "Network error while contacting StudentSpark server.",
    );
  } finally {
    clearTimeout(timer);
    if (trackAsAction) updateActiveMutations(-1);
  }

  if (!response.ok) {
    const nestedMessage = payload?.error?.message;
    const errorMessage =
      (Array.isArray(nestedMessage)
        ? nestedMessage.join(", ")
        : nestedMessage) ||
      (typeof payload?.error === "string" ? payload.error : undefined) ||
      payload?.message ||
      payload?.error?.error ||
      `Request failed with status ${response.status}`;

    const errorCode =
      (typeof payload?.code === "string" ? payload.code : undefined) ||
      (typeof payload?.error?.code === "string"
        ? payload.error.code
        : undefined);

    const err = new Error(
      typeof errorMessage === "string"
        ? errorMessage
        : JSON.stringify(errorMessage),
    ) as WebApiError;

    err.status = response.status;
    err.code = errorCode;
    err.limitReached = Boolean(
      payload?.limitReached || payload?.error?.limitReached,
    );
    err.suspensionReason =
      payload?.suspensionReason ??
      payload?.error?.suspensionReason ??
      payload?.reason ??
      payload?.error?.reason ??
      null;
    err.requiredModules = Array.isArray(
      payload?.requiredModules ?? payload?.error?.requiredModules,
    )
      ? (payload?.requiredModules ?? payload?.error?.requiredModules)
      : undefined;
    err.isPlanExpired = Boolean(
      payload?.isPlanExpired ?? payload?.error?.isPlanExpired,
    );
    err.tierName =
      payload?.tierName ?? payload?.error?.tierName ?? payload?.planName;
    err.isIndependent = Boolean(
      payload?.isIndependent ?? payload?.error?.isIndependent,
    );
    err.raw = payload;

    const isAuthRoute =
      /\/auth\/(login|verify-login-otp|resend-login-otp|institution-login|register|forgot-password|reset-password)/.test(
        cleanEndpoint,
      );

    // Only sign out if this request used the token we still hold (an older in-flight request
    // must never wipe a fresh sign-in).
    if (response.status === 401 && accessToken && !isAuthRoute && useWebAuthStore.getState().accessToken === accessToken) {
      handleExpiredSession(errorCode);
    }

    if (response.status === 403 && accessToken && !isAuthRoute) {
      dispatchHttp403Enforcement(errorCode, payload, err.message);
    }

    // Restricted school admin opened an area they weren't given. Pages show mutation errors
    // themselves; for loads we show one friendly toast.
    if (response.status === 403 && String(errorCode || "").toUpperCase() === "ADMIN_PERMISSION_DENIED") {
      err.message = err.message || "You don't have access to this area. Ask the main admin for access.";
      if (method === "GET" || method === "HEAD") {
        toast.error(err.message, { id: "admin-permission-denied" });
      }
    }

    throw err;
  }

  if (method !== "GET" && method !== "HEAD") {
    const bodyObj =
      payload?.data && typeof payload.data === "object"
        ? payload.data
        : payload;
    const balance =
      typeof bodyObj?.creditsBalance === "number"
        ? bodyObj.creditsBalance
        : typeof bodyObj?.balanceAfter === "number"
          ? bodyObj.balanceAfter
          : typeof payload?.creditsBalance === "number"
            ? payload.creditsBalance
            : typeof payload?.balanceAfter === "number"
              ? payload.balanceAfter
              : undefined;
    const creditsSpent =
      typeof bodyObj?.creditsSpent === "number"
        ? bodyObj.creditsSpent
        : typeof payload?.creditsSpent === "number"
          ? payload.creditsSpent
          : undefined;
    if (
      balance !== undefined ||
      (creditsSpent !== undefined && creditsSpent > 0) ||
      CREDIT_CONSUMING_ENDPOINT_RE.test(cleanEndpoint)
    ) {
      notifyCreditSync({ balance, creditsSpent });
    }
  }

  if (
    !options.preserveEnvelope &&
    payload &&
    typeof payload === "object" &&
    "success" in payload &&
    "data" in payload &&
    !("pastQuestion" in payload)
  ) {
    return payload.data as T;
  }

  return payload as T;
}

export const webApiClient = {
  get: <T = unknown>(endpoint: string, opts?: { timeoutMs?: number }) =>
    webRequest<T>(endpoint, { method: "GET", ...opts }),

  getRaw: <T = unknown>(endpoint: string) =>
    webRequest<T>(endpoint, { method: "GET", preserveEnvelope: true }),

  post: <T = unknown>(
    endpoint: string,
    body?: unknown,
    opts?: { timeoutMs?: number },
  ) =>
    webRequest<T>(endpoint, {
      method: "POST",
      body:
        body instanceof FormData
          ? body
          : body !== undefined
            ? JSON.stringify(body)
            : undefined,
      ...opts,
    }),

  patch: <T = unknown>(endpoint: string, body?: unknown) =>
    webRequest<T>(endpoint, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T = unknown>(endpoint: string, body?: unknown) =>
    webRequest<T>(endpoint, {
      method: "DELETE",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
};

export async function logoutWebSession(): Promise<void> {
  try {
    const token = useWebAuthStore.getState().accessToken;
    if (token) {
      await fetch(`${WEB_API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => undefined);
    }
  } finally {
    useWebAuthStore.getState().logout();
  }
}

export function extractWebApiError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Unexpected error occurred. Please try again.";
}
