"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Sparkles } from "lucide-react";
import { useWebAuthStore, type AppUserRole } from "@/store/web-auth.store";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";
import { webAuthApi } from "@/lib/api/web-auth.api";

interface RoleGuardProps {
  allowedRoles: AppUserRole[];
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const hydrated = useWebAuthStore((s) => s.hydrated);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const user = useWebAuthStore((s) => s.user);
  const setEntitlements = useWebAuthStore((s) => s.setEntitlements);

  const normalizedRole = String(user?.role || "").toUpperCase() as AppUserRole;
  const isAuthenticated = Boolean(hydrated && accessToken && user);
  const isAuthorized = Boolean(
    isAuthenticated && allowedRoles.includes(normalizedRole),
  );

  const userId = user?.id;

  useEffect(() => {
    if (!hydrated) return;

    if (!accessToken || !userId) {
      router.replace("/auth/login");
      return;
    }

    if (normalizedRole === "SUPER_ADMIN") {
      // Never mix SuperAdmin into student/school user portals
      router.replace("/superadmin/dashboard");
      return;
    }

    if (!allowedRoles.includes(normalizedRole)) {
      router.replace(getRoleHomeRoute(normalizedRole));
      return;
    }

    webAuthApi
      .getEntitlements()
      .then((snap) => {
        if (snap) setEntitlements(snap);
      })
      .catch(() => undefined);
  }, [hydrated, accessToken, userId, normalizedRole, allowedRoles, router, setEntitlements]);

  if (!hydrated || !isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 dark:bg-[#060B16] text-slate-700 dark:text-slate-200">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 animate-pulse">
          <Sparkles className="h-6 w-6" />
        </div>
        <p className="mt-3 text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
          Loading your StudentSpark workspace...
        </p>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 dark:bg-[#060B16] px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
          Portal Access Restricted
        </h2>
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
          Redirecting you to your assigned workspace...
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
