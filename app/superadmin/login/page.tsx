"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { authApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useAuthStore } from "@/store/auth.store";

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);

  const [step, setStep] = useState<"CREDENTIALS" | "OTP">("CREDENTIALS");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [tempTicket, setTempTicket] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (hydrated && accessToken && user?.role === "SUPER_ADMIN") {
      router.replace("/superadmin/dashboard");
    }
  }, [hydrated, accessToken, user, router]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    if (!email.trim() || !password) {
      setErrorBanner("Enter both your SuperAdmin email and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.login({ email: email.trim(), password });
      if (!res.requiresOtp && res.session?.access_token && res.user) {
        setSession(
          res.session.access_token,
          res.session.refresh_token || null,
          res.user,
        );
        setStep("CREDENTIALS");
        setPassword("");
        setOtpCode("");
        setTempTicket("");
        setMaskedEmail("");
        toast.success(`Welcome back, ${res.user.fullName}`);
        router.replace("/superadmin/dashboard");
        return;
      }

      setTempTicket(res.tempTicket || "");
      setMaskedEmail(res.maskedEmail || email.trim());
      setStep("OTP");
      toast.success("Verification code dispatched to your SuperAdmin email.");
    } catch (err) {
      setErrorBanner(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    if (otpCode.trim().length !== 6) {
      setErrorBanner("Enter the 6-digit verification code sent to your email.");
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.verifyOtp({
        tempTicket,
        code: otpCode.trim(),
      });
      setSession(
        res.session.access_token,
        res.session.refresh_token || null,
        res.user,
      );
      setStep("CREDENTIALS");
      setPassword("");
      setOtpCode("");
      setTempTicket("");
      setMaskedEmail("");
      toast.success(`Authenticated as ${res.user.fullName}`);
      router.replace("/superadmin/dashboard");
    } catch (err) {
      setErrorBanner(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!tempTicket) return;
    setResending(true);
    setErrorBanner(null);
    try {
      const res = await authApi.resendOtp(tempTicket);
      toast.success(`Fresh verification code sent to ${res.maskedEmail}`);
    } catch (err) {
      setErrorBanner(extractApiError(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen overflow-hidden bg-[#060B16] text-slate-100">
      {/* Ambient Mesh Gradients */}
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-indigo-600/25 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[28rem] w-[28rem] rounded-full bg-cyan-500/15 blur-3xl" />

      {/* Left Executive Branding Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 border-r border-slate-800/70 bg-gradient-to-br from-[#0B1120] via-[#0F172A] to-[#060B16]">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/30">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">
              StudentSpark 2.0
            </p>
            <p className="text-xs font-medium text-indigo-300">
              SuperAdmin Command Center
            </p>
          </div>
        </div>

        <div className="max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Strict Zero-Trust Operator Access
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white leading-tight">
            Centralized Governance Across Every Campus & Learner.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Onboard institutions with instant credential handover, manage granular
            Tertiary & Non-Tertiary feature plans, approve AI-curated scholarships,
            news & textbooks, and monitor academic performance in real time.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              "OTP Email Verification Enforced",
              "Instant School Suspension Lock",
              "OpenAI & Gemini Live Switcher",
              "Human-Reviewed AI Publishing",
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/60 px-3.5 py-2.5 text-xs font-medium text-slate-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Unauthorized sign-in attempts by non-SuperAdmin accounts are blocked and
          audited automatically.
        </p>
      </div>

      {/* Right Authentication Panel */}
      <div className="relative z-10 flex w-full lg:w-1/2 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/80 p-8 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div>
              <span className="inline-block rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                {step === "CREDENTIALS" ? "Step 1 · Operator Sign-In" : "Step 2 · Email OTP"}
              </span>
              <h2 className="mt-3 text-2xl font-bold text-white">
                {step === "CREDENTIALS"
                  ? "SuperAdmin Access"
                  : "Verify Your Identity"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {step === "CREDENTIALS"
                  ? "Sign in with credentials provisioned by a Root SuperAdmin."
                  : `Enter the 6-digit verification code sent to ${maskedEmail}`}
              </p>
            </div>
            <div className="flex lg:hidden h-11 w-11 items-center justify-center rounded-xl bg-indigo-600">
              <ShieldCheck className="h-6 w-6 text-white" />
            </div>
          </div>

          {errorBanner && (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}

          {step === "CREDENTIALS" ? (
            <form onSubmit={handleCredentialsSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Operator Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="superadmin@studentspark.ng"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-3 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-300">
                    Password
                  </label>
                  <Link
                    href="/auth/forgot-password?from=superadmin"
                    className="text-xs font-semibold text-indigo-400 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter operator password"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-3 pl-10 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 transition-all cursor-pointer"
              >
                {loading ? "Verifying Credentials..." : "Continue to Email OTP"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="mt-6 space-y-5">

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  6-Digit Verification Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) =>
                      setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 py-3.5 pl-10 pr-4 font-mono text-center text-xl font-bold tracking-[0.5em] text-white placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 transition-all cursor-pointer"
              >
                {loading ? "Authenticating..." : "Verify & Launch Console"}
                <ShieldCheck className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep("CREDENTIALS");
                    setOtpCode("");
                    setErrorBanner(null);
                  }}
                  className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  ← Use different account
                </button>
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-400 hover:text-indigo-300 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
                  />
                  Resend Code
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
