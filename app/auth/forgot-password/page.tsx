"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, School, User } from "lucide-react";
import { webAuthApi, type ForgotPasswordResponse, type WebAccountChoice } from "@/lib/api/web-auth.api";
import { AccountChoicePicker } from "@/components/auth/AccountChoicePicker";
import { extractWebApiError } from "@/lib/api/web-client";

type Step = "IDENTIFIER" | "CODE" | "CHOOSE_ACCOUNT" | "SCHOOL_ADMIN" | "DONE";

const inputClass =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:outline-none";
const buttonClass =
  "w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer";

function ForgotPasswordFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Super admins come from their own sign-in page; send them back there.
  const signInHref = searchParams.get("from") === "superadmin" ? "/superadmin/login" : "/auth/login";

  const [step, setStep] = useState<Step>("IDENTIFIER");
  const [identifier, setIdentifier] = useState("");
  const [ticket, setTicket] = useState("");
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  // The email has more than one account: ask which one to reset (each has its own password).
  const [accountChoices, setAccountChoices] = useState<WebAccountChoice[]>([]);
  const [choosingAccountId, setChoosingAccountId] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const applyResponse = (res: ForgotPasswordResponse) => {
    if (res.needsSchoolAdmin || res.needsSupport) {
      setInfoMessage(res.message || "Ask your school admin to reset your password.");
      setStep("SCHOOL_ADMIN");
      return;
    }
    setTicket(res.ticket || "");
    setMaskedEmail(res.maskedEmail || null);
    setInfoMessage(res.message || "");
    setResendIn(res.resendInSeconds ?? 60);
    setStep("CODE");
  };

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!identifier.trim()) {
      setError("Enter your email or login ID.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      applyResponse(await webAuthApi.forgotPassword(identifier.trim()));
    } catch (err) {
      setError(extractWebApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0 || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await webAuthApi.forgotPassword(identifier.trim());
      applyResponse(res);
      toast.success(res.message || "We sent a new code.");
    } catch (err) {
      setError(extractWebApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    await submitReset();
  };

  const submitReset = async (accountId?: string) => {
    setError("");
    if (accountId) setChoosingAccountId(accountId);
    else setLoading(true);
    try {
      const res = await webAuthApi.resetPassword({
        ticket,
        code: code.trim(),
        newPassword,
        accountId,
      });
      if (res?.needsAccountChoice && Array.isArray(res.accounts) && res.accounts.length > 0) {
        setAccountChoices(res.accounts);
        setStep("CHOOSE_ACCOUNT");
        return;
      }
      setStep("DONE");
    } catch (err) {
      setError(extractWebApiError(err));
    } finally {
      setLoading(false);
      setChoosingAccountId(null);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060B16] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xl space-y-5">
        <Link
          href={signInHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {step === "IDENTIFIER" && (
          <>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Forgot password</h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Enter your email or login ID. We&apos;ll email you a 6-digit code.
              </p>
            </div>
            <form onSubmit={sendCode} className="space-y-4">
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  autoFocus
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Email or login ID"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={loading} className={buttonClass}>
                {loading ? "Sending..." : "Send code"}
              </button>
            </form>
          </>
        )}

        {step === "CODE" && (
          <>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Enter code</h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {maskedEmail ? (
                  <>
                    If an account matches, we sent a code to <strong>{maskedEmail}</strong>. It expires in 10 minutes.
                  </>
                ) : (
                  infoMessage || "If an account matches, we sent a code to its email."
                )}
              </p>
            </div>
            <form onSubmit={resetPassword} className="space-y-4">
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="6-digit code"
                  className={`${inputClass} tracking-[0.3em] font-mono`}
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (at least 6 characters)"
                  className={`${inputClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Show or hide password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className={inputClass}
                />
              </div>
              <button type="submit" disabled={loading} className={buttonClass}>
                {loading ? "Saving..." : "Set new password"}
              </button>
            </form>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep("IDENTIFIER");
                  setCode("");
                  setError("");
                }}
                className="font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
              >
                Use a different account
              </button>
              <button
                type="button"
                onClick={() => void resend()}
                disabled={resendIn > 0 || loading}
                className="font-semibold text-indigo-600 dark:text-indigo-400 disabled:text-slate-400 cursor-pointer disabled:cursor-default"
              >
                {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
              </button>
            </div>
          </>
        )}

        {step === "CHOOSE_ACCOUNT" && (
          <div>
            <AccountChoicePicker
              title="Which account do you want to reset?"
              description="This email has more than one StudentSpark account, and each one has its own password. Pick the one to change. The others keep their passwords."
              accounts={accountChoices}
              busyAccountId={choosingAccountId}
              onChoose={(accountId) => void submitReset(accountId)}
              onBack={() => {
                setError("");
                setStep("CODE");
              }}
            />
          </div>
        )}

        {step === "SCHOOL_ADMIN" && (
          <div className="space-y-4 py-2 text-center">
            <School className="mx-auto h-10 w-10 text-indigo-500" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Ask your school</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{infoMessage}</p>
            <button type="button" onClick={() => router.push(signInHref)} className={buttonClass}>
              Back to sign in
            </button>
          </div>
        )}

        {step === "DONE" && (
          <div className="space-y-4 py-2 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Password changed</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Sign in with your new password. You were signed out on your other devices.
            </p>
            <button type="button" onClick={() => router.push(signInHref)} className={buttonClass}>
              Sign in
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordFlow />
    </Suspense>
  );
}
