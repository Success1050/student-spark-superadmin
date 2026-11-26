import React, { Suspense } from "react";
import { ConsoleShell } from "@/components/layout/ConsoleShell";

export default function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060B16] text-xs text-slate-500">
          Loading SuperAdmin Command Center...
        </div>
      }
    >
      <ConsoleShell>{children}</ConsoleShell>
    </Suspense>
  );
}
