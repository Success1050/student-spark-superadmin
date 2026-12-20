"use client";

import { useMemo } from "react";
import { useWebAuthStore } from "@/store/web-auth.store";

/** Areas a school admin can be limited to (same keys as the backend). */
export const ADMIN_PERMISSION_OPTIONS = [
  { key: "STUDENTS", label: "Students & parents", description: "Add, edit and remove students; link parents." },
  { key: "STAFF", label: "Teachers & staff", description: "Add, edit and remove teachers and staff." },
  { key: "CLASSES", label: "Classes, sessions & structure", description: "Classes, departments, sessions and terms." },
  { key: "RESULTS", label: "Results & promotions", description: "Broadsheets, grading settings, report cards and promotions." },
  { key: "FINANCE", label: "Fees & finance", description: "Fee structures, invoices, payments and reconciliation." },
  { key: "COMMUNICATION", label: "Broadcasts & circulars", description: "Announcements to students, staff and parents." },
  { key: "VACANCIES", label: "Vacancies", description: "Post and manage school vacancies." },
  { key: "SUPPORT_TICKETS", label: "Support tickets", description: "See and answer help requests from people in the school." },
  { key: "SETTINGS", label: "School settings", description: "School profile, branding, plan and other settings." },
] as const;

export type AdminPermissionKey = (typeof ADMIN_PERMISSION_OPTIONS)[number]["key"];

export const NO_ADMIN_ACCESS_MESSAGE = "Ask the main admin for access.";

export function adminPermissionLabel(key: string): string {
  return ADMIN_PERMISSION_OPTIONS.find((o) => o.key === key)?.label || key.replace(/_/g, " ").toLowerCase();
}

/** Only the main (full access) admin can open this page. */
export const MANAGE_ADMINS = "MANAGE_ADMINS";

/**
 * Which area(s) a school-admin page needs. Any one of the listed areas unlocks it.
 * Pages not listed are open to every admin.
 */
const PATH_AREAS: Array<[string, string[]]> = [
  ["/school-admin/admins", [MANAGE_ADMINS]],
  ["/school-admin/students", ["STUDENTS"]],
  ["/school-admin/parent-circulars", ["STUDENTS", "COMMUNICATION"]],
  ["/school-admin/staff-sign-in", ["STAFF"]],
  ["/school-admin/staff", ["STAFF"]],
  ["/school-admin/teachers", ["STAFF"]],
  ["/school-admin/hierarchy", ["CLASSES"]],
  ["/school-admin/classes", ["CLASSES"]],
  ["/school-admin/sessions", ["CLASSES"]],
  ["/school-admin/academic-calendar", ["CLASSES"]],
  ["/school-admin/session-stats/intake", ["STUDENTS", "STAFF"]],
  ["/school-admin/session-stats", ["RESULTS"]],
  ["/school-admin/broadsheet", ["RESULTS"]],
  ["/school-admin/grading-settings", ["RESULTS"]],
  ["/school-admin/promotions", ["RESULTS"]],
  ["/school-admin/lesson-notes", ["RESULTS"]],
  ["/school-admin/exam-papers", ["RESULTS"]],
  ["/school-admin/broadcasts", ["COMMUNICATION", "STUDENTS"]],
  ["/school-admin/vacancies", ["VACANCIES"]],
  ["/school-admin/support-tickets", ["SUPPORT_TICKETS"]],
  ["/school-admin/support", ["SUPPORT_TICKETS"]],
  ["/school-admin/sug-hub", ["STUDENTS"]],
  ["/school-admin/sug-continuity", ["SETTINGS"]],
  ["/school-admin/settings", ["SETTINGS"]],
  ["/school-finance", ["FINANCE"]],
];

export function adminAreasForPath(path: string): string[] | null {
  for (const [prefix, areas] of PATH_AREAS) {
    if (path === prefix || path.startsWith(`${prefix}/`)) return areas;
  }
  return null;
}

export interface AdminAccess {
  isSchoolAdmin: boolean;
  isRestricted: boolean;
  permissions: string[];
  canManageAdmins: boolean;
  can: (area: string) => boolean;
  canPath: (path: string) => boolean;
}

export function buildAdminAccess(role: string | undefined | null, isRestrictedAdmin: boolean, permissions: string[]): AdminAccess {
  const isSchoolAdmin = String(role || "").toUpperCase() === "SCHOOL_ADMIN";
  const isRestricted = isSchoolAdmin && isRestrictedAdmin;
  const set = new Set(permissions);
  const can = (area: string) => {
    if (!isSchoolAdmin) return true;
    if (area === MANAGE_ADMINS) return !isRestricted;
    return !isRestricted || set.has(area);
  };
  return {
    isSchoolAdmin,
    isRestricted,
    permissions: isRestricted ? permissions : [],
    canManageAdmins: isSchoolAdmin && !isRestricted,
    can,
    canPath: (path: string) => {
      const areas = adminAreasForPath(path);
      if (!areas) return true;
      return areas.some(can);
    },
  };
}

/** What the signed-in school admin may use (from /auth/entitlements, else the sign-in payload). */
export function useAdminAccess(): AdminAccess {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const fromEnt = entitlements?.adminAccess || undefined;
  const restricted = Boolean(fromEnt ? fromEnt.isRestrictedAdmin : user?.isRestrictedAdmin);
  const perms = (fromEnt ? fromEnt.adminPermissions : user?.adminPermissions) || [];
  const permsKey = perms.join(",");
  return useMemo(
    () => buildAdminAccess(user?.role, restricted, perms),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.role, restricted, permsKey],
  );
}
