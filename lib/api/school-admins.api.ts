import { webApiClient } from "./web-client";

export interface SchoolAdminRow {
  membershipId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  avatarUrl?: string | null;
  loginId: string | null;
  status: "ACTIVE" | "SUSPENDED" | "PENDING_FIRST_LOGIN" | string;
  fullAccess: boolean;
  isRestrictedAdmin: boolean;
  permissions: string[];
  createdById?: string | null;
  createdByName?: string | null;
  createdAt?: string;
  lastLoginAt?: string | null;
  mustChangePassword?: boolean;
  isYou?: boolean;
}

export interface SchoolAdminCredentialSlip {
  fullName: string | null;
  email: string;
  loginId: string | null;
  initialPassword: string;
  schoolName: string;
  schoolCode: string | null;
  fullAccess: boolean;
  permissions: string[];
  permissionLabels?: string[];
}

export interface CreateSchoolAdminBody {
  fullName: string;
  email: string;
  password?: string;
  fullAccess: boolean;
  permissions: string[];
  mustChangePassword?: boolean;
}

const base = (schoolId: string) => `/schools/${encodeURIComponent(schoolId)}/admins`;

export const schoolAdminsApi = {
  list: (schoolId: string) =>
    webApiClient.get<{ admins: SchoolAdminRow[]; permissions?: Array<{ key: string; label: string; description: string }> }>(base(schoolId)),
  create: (schoolId: string, body: CreateSchoolAdminBody) =>
    webApiClient.post<{ admin: SchoolAdminRow; credentialSlip: SchoolAdminCredentialSlip }>(base(schoolId), body),
  update: (schoolId: string, membershipId: string, body: { fullName?: string; fullAccess?: boolean; permissions?: string[] }) =>
    webApiClient.patch<{ admin: SchoolAdminRow }>(`${base(schoolId)}/${encodeURIComponent(membershipId)}`, body),
  resetPassword: (schoolId: string, membershipId: string, password?: string) =>
    webApiClient.post<{ credentialSlip: SchoolAdminCredentialSlip }>(
      `${base(schoolId)}/${encodeURIComponent(membershipId)}/reset-password`,
      password ? { password } : {},
    ),
  suspend: (schoolId: string, membershipId: string) =>
    webApiClient.post<{ admin: SchoolAdminRow }>(`${base(schoolId)}/${encodeURIComponent(membershipId)}/suspend`, {}),
  reactivate: (schoolId: string, membershipId: string) =>
    webApiClient.post<{ admin: SchoolAdminRow }>(`${base(schoolId)}/${encodeURIComponent(membershipId)}/reactivate`, {}),
  remove: (schoolId: string, membershipId: string) =>
    webApiClient.delete<{ removed: boolean }>(`${base(schoolId)}/${encodeURIComponent(membershipId)}`),
};
