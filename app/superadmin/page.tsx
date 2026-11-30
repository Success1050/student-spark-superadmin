"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/store/auth.store";

export default function SuperAdminIndexPage() {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (!hydrated) return;
    if (accessToken && user?.role === "SUPER_ADMIN") {
      router.replace("/superadmin/dashboard");
    } else {
      router.replace("/superadmin/login");
    }
  }, [hydrated, accessToken, user, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#060B16] text-white">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/20 ring-1 ring-indigo-400/30 animate-pulse">
        <ShieldCheck className="h-7 w-7 text-indigo-400" />
      </div>
      <p className="mt-4 text-sm font-medium text-slate-300">
        Verifying SuperAdmin Operator Session...
      </p>
    </div>
  );
}
