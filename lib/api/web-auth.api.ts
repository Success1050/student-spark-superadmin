import { getWebDeviceId } from "@/lib/auth/device-id";
import { webApiClient, WEB_API_BASE_URL } from "./web-client";
import type { WebAuthUser, WebEntitlementsSnapshot } from "@/store/web-auth.store";

/** One account the typed password opens (sent when the same email has a personal and/or school accounts). */
export interface WebAccountChoice {
  accountId: string;
  kind: "personal" | "school";
  role?: string;
  roleLabel?: string;
  schoolName?: string | null;
  label?: string;
}

export interface WebSessionResponse {
  /** The password matched more than one account: ask which one, then re-send with accountId. */
  needsAccountChoice?: boolean;
  accounts?: WebAccountChoice[];
  requiresOtp?: boolean;
  tempTicket?: string;
  maskedEmail?: string;
  message?: string;
  mustChangePassword?: boolean;
  user?: WebAuthUser;
  session?: {
    access_token: string;
    refresh_token?: string | null;
    user?: WebAuthUser;
  };
}

export interface ForgotPasswordResponse {
  success?: boolean;
  ticket?: string;
  maskedEmail?: string | null;
  resendInSeconds?: number;
  needsSchoolAdmin?: boolean;
  needsSupport?: boolean;
  schoolName?: string | null;
  message?: string;
}

export const webAuthApi = {
  login: (payload: { email: string; password: string; accountId?: string }) =>
    webApiClient.post<WebSessionResponse>("/auth/login", {
      ...payload,
      deviceId: getWebDeviceId(),
      allowAccountChoice: true,
    }),

  /** One sign-in for everyone: email, phone, login ID, admission or staff number. */
  institutionLogin: (payload: {
    identifier: string;
    password: string;
    schoolCode?: string;
    accountId?: string;
  }) =>
    webApiClient.post<WebSessionResponse>("/auth/institution-login", {
      ...payload,
      deviceId: getWebDeviceId(),
      allowAccountChoice: true,
    }),

  // deviceId: remember this browser after a correct code.
  verifyLoginOtp: (payload: { tempTicket: string; code: string }) =>
    webApiClient.post<WebSessionResponse>("/auth/verify-login-otp", { ...payload, deviceId: getWebDeviceId() }),

  resendLoginOtp: (tempTicket: string) =>
    webApiClient.post<{ tempTicket: string; message?: string }>(
      "/auth/resend-login-otp",
      { tempTicket },
    ),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    referralCode?: string;
    role: "STUDENT" | "TEACHER" | "PARENT";
  }) => webApiClient.post<WebSessionResponse>("/auth/register", payload),

  /** Public parent sign-up with the code on the child's slip. 409 = phone already has an account. */
  parentRegisterWithCode: (payload: {
    fullName: string;
    phone: string;
    password: string;
    code: string;
    email?: string;
  }) =>
    webApiClient.post<WebSessionResponse>("/auth/parent/register-with-code", {
      ...payload,
      deviceId: getWebDeviceId(),
    }),

  firstLoginChangePassword: (newPassword: string) =>
    webApiClient.post<{ message?: string }>(
      "/auth/first-login-change-password",
      { newPassword },
    ),

  /** Step 1 of forgot password: emails a 6-digit code (or says the school admin must reset it). */
  forgotPassword: (identifier: string) =>
    webApiClient.post<ForgotPasswordResponse>("/auth/forgot-password", { identifier }),

  /**
   * Step 2: sets the new password on ONE account and signs it out everywhere.
   * If the email has several accounts and no accountId is sent, nothing changes and
   * `needsAccountChoice` + `accounts` come back; re-send with the chosen accountId.
   */
  resetPassword: (payload: { ticket: string; code: string; newPassword: string; accountId?: string }) =>
    webApiClient.post<{
      success?: boolean;
      message?: string;
      needsAccountChoice?: boolean;
      accounts?: WebAccountChoice[];
    }>("/auth/reset-password", payload),

  /** Anonymises the signed-in account. `confirm` must be "DELETE". */
  deleteAccount: (payload: { password?: string; confirm: string }) =>
    webApiClient.delete<{ success?: boolean; message?: string }>("/auth/delete-account", payload),

  lookupSchoolByCode: (code: string) =>
    webApiClient.get<{
      school: {
        id: string;
        name: string;
        schoolCode: string;
        institutionType?: string;
        logoUrl?: string | null;
      };
    }>(`/schools/lookup/${encodeURIComponent(code.trim())}`),

  lookupSugCampaign: (code: string) =>
    webApiClient.get<{
      campaign: {
        id: string;
        shortCode: string;
        title?: string;
        defaultLevel?: string;
        school?: { id: string; name: string; schoolCode?: string };
        department?: { id: string; name: string };
        schoolClass?: { id: string; name: string };
      };
      departments: Array<{ id: string; name: string; code: string }>;
      classes: Array<{
        id: string;
        name: string;
        levelCode?: string;
        departmentId?: string | null;
      }>;
    }>(`/schools/sug/lookup/${encodeURIComponent(code.trim().toUpperCase())}`),

  fastOnboardSug: (payload: {
    code: string;
    fullName: string;
    email: string;
    matricNo?: string;
    password: string;
    departmentId?: string;
    classId?: string;
    level?: string;
  }) =>
    webApiClient.post<
      WebSessionResponse & { message: string }
    >("/schools/sug/fast-onboard", payload),

  getEntitlements: () =>
    webApiClient.get<WebEntitlementsSnapshot>("/auth/entitlements"),

  getGoogleStartUrl: (params: {
    redirectUri: string;
    role?: "STUDENT" | "TEACHER" | "PARENT";
    referralCode?: string;
    mode?: "signup" | "signin";
  }) => {
    const sp = new URLSearchParams();
    sp.set("redirectUri", params.redirectUri);
    if (params.role) sp.set("role", params.role);
    if (params.referralCode?.trim()) sp.set("referralCode", params.referralCode.trim());
    if (params.mode) sp.set("mode", params.mode);
    return `${WEB_API_BASE_URL}/auth/google/start?${sp.toString()}`;
  },

  exchangeGoogleCode: (code: string) =>
    webApiClient.post<WebSessionResponse & { isNewUser?: boolean }>(
      "/auth/google/exchange",
      { code },
    ),
};
