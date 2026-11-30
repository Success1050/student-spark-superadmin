"use client";

import React, { Suspense } from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { WebPortalShell } from "@/components/layout/WebPortalShell";

export default function SchoolAdminPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-xs text-slate-500">Loading School Admin Portal...</div>}>
      <RoleGuard allowedRoles={["SCHOOL_ADMIN"]}>
        <WebPortalShell>{children}</WebPortalShell>
      </RoleGuard>
    </Suspense>
  );
}
