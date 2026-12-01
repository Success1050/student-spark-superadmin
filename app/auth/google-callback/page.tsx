"use client";

import React, { Suspense, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { webAuthApi } from "@/lib/api/web-auth.api";
import { extractWebApiError, WEB_API_BASE_URL } from "@/lib/api/web-client";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";
import { useWebAuthStore } from "@/store/web-auth.store";

function GoogleCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setSession = useWebAuthStore((s) => s.setSession);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const errParam = searchParams.get("error");
    const code = searchParams.get("code");

    if (errParam) {
      toast.error(errParam);
      router.replace("/auth/login");
      return;
    }

    if (!code) {
      toast.error("Google sign-in did not complete. Please try again.");
      router.replace("/auth/login");
      return;
    }

    (async () => {
      try {
        const res = await webAuthApi.exchangeGoogleCode(code);
        const token = res.session?.access_token;
        const authUser = res.user || res.session?.user;

        if (!token || !authUser) {
          throw new Error("Could not establish your StudentSpark session.");
        }

        setSession(token, res.session?.refresh_token || null, {
          ...authUser,
          mustChangePassword: false,
        });

        if (authUser.id) {
          fetch(`${WEB_API_BASE_URL}/api/motivation-gen`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ userId: authUser.id }),
          }).catch(() => undefined);
        }

        toast.success(
          res.isNewUser
            ? `Welcome to StudentSpark, ${authUser.fullName || "Scholar"}!`
            : `Welcome back, ${authUser.fullName || "Scholar"}!`,
        );
        router.replace(getRoleHomeRoute(authUser.role));
      } catch (err) {
        toast.error(extractWebApiError(err));
        router.replace("/auth/login");
      }
    })();
  }, [searchParams, router, setSession]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 dark:bg-[#060B16] px-4 text-center">
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-8 py-10 shadow-xl max-w-sm w-full space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/50">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400" />
        </div>
        <div>
          <h1 className="text-base font-extrabold text-slate-900 dark:text-white">
            Completing Google Sign-In...
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Setting up your independent StudentSpark workspace.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function GoogleCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060B16] text-xs text-slate-500">
          Completing Google sign-in...
        </div>
      }
    >
      <GoogleCallbackContent />
    </Suspense>
  );
}
