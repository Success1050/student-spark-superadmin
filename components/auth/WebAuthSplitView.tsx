"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  User,
  UserCheck,
  Users,
} from "lucide-react";
import { webAuthApi, WebSessionResponse } from "@/lib/api/web-auth.api";
import { ParentJoinWithCodeForm } from "@/components/auth/ParentJoinWithCodeForm";
import { extractWebApiError, WEB_API_BASE_URL } from "@/lib/api/web-client";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";
import { useWebAuthStore } from "@/store/web-auth.store";

type LoginMode = "PERSONAL" | "INSTITUTION" | "PARENT";
type AuthView = "SIGNIN" | "SIGNUP" | "PARENT_JOIN";

function GoogleGIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.03 21.18 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.02 14.03A7.2 7.2 0 0 1 4.64 12c0-.7.13-1.39.38-2.03V6.83H1.01A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.01 5.17l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.82 1.01 6.83l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"
      />
    </svg>
  );
}

function WebAuthSplitContent({ initialView = "SIGNIN" }: { initialView?: AuthView }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode")?.toUpperCase();
  const viewParam = searchParams.get("view")?.toUpperCase();

  const hydrated = useWebAuthStore((s) => s.hydrated);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const user = useWebAuthStore((s) => s.user);
  const setSession = useWebAuthStore((s) => s.setSession);
  const updateUser = useWebAuthStore((s) => s.updateUser);

  const [authView, setAuthView] = useState<AuthView>(
    viewParam === "SIGNUP" ? "SIGNUP" : viewParam === "PARENT_JOIN" ? "PARENT_JOIN" : initialView,
  );
  const [mode, setMode] = useState<LoginMode>(
    initialMode === "INSTITUTION"
      ? "INSTITUTION"
      : initialMode === "PARENT"
        ? "PARENT"
        : "PERSONAL",
  );

  // Personal / Parent Sign-In credentials
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Institution Sign-In credentials
  const [schoolCode, setSchoolCode] = useState("");
  const [verifiedSchool, setVerifiedSchool] = useState<{
    id: string;
    name: string;
    schoolCode: string;
    institutionType?: string;
    logoUrl?: string | null;
  } | null>(null);
  const [lookingUpSchool, setLookingUpSchool] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [instPassword, setInstPassword] = useState("");
  const [showInstPassword, setShowInstPassword] = useState(false);

  // Independent Sign-Up fields
  const [signupRole, setSignupRole] = useState<"STUDENT" | "TEACHER" | "PARENT">("STUDENT");
  const [fullName, setFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [agree, setAgree] = useState(true);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);

  // OTP Step
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpTicket, setOtpTicket] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // First-Login Password Change Step
  const [firstLoginOpen, setFirstLoginOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [pendingRole, setPendingRole] = useState<string>("STUDENT");

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (firstLoginOpen || user?.mustChangePassword) {
      if (user?.mustChangePassword && !firstLoginOpen) {
        setPendingRole(user?.role || "STUDENT");
        setFirstLoginOpen(true);
      }
      return;
    }
    if (accessToken && user && user.role !== "SUPER_ADMIN") {
      router.replace(getRoleHomeRoute(user.role));
    }
  }, [hydrated, accessToken, user, firstLoginOpen, router]);

  useEffect(() => {
    if (!otpModalOpen || resendCooldown <= 0) return;
    const id = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [otpModalOpen, resendCooldown]);

  const finishAuthenticatedSession = (
    token: string,
    refreshToken: string | null | undefined,
    authUser: any,
    mustChangePassword?: boolean,
  ) => {
    if (String(authUser?.role || "").toUpperCase() === "SUPER_ADMIN") {
      setErrorBanner(
        "Operator accounts cannot sign in through the campus portal.",
      );
      return;
    }

    const needsPasswordChange = Boolean(
      mustChangePassword || authUser?.mustChangePassword,
    );

    if (needsPasswordChange) {
      setPendingRole(authUser?.role || "STUDENT");
      setFirstLoginOpen(true);
      setSession(token, refreshToken || null, {
        ...authUser,
        mustChangePassword: true,
      });
    } else {
      setSession(token, refreshToken || null, {
        ...authUser,
        mustChangePassword: false,
      });
    }

    if (authUser?.id) {
      fetch(`${WEB_API_BASE_URL}/api/motivation-gen`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userId: authUser.id }),
      }).catch(() => undefined);
    }

    if (needsPasswordChange) {
      return;
    }

    toast.success(`Welcome back, ${authUser?.fullName || "Scholar"}!`);
    router.replace(getRoleHomeRoute(authUser?.role));
  };

  const handleSchoolLookup = async (codeOverride?: string) => {
    const clean = (codeOverride ?? schoolCode).trim();
    if (!clean) {
      setVerifiedSchool(null);
      return;
    }
    setLookingUpSchool(true);
    try {
      const res = await webAuthApi.lookupSchoolByCode(clean);
      setVerifiedSchool(res.school || null);
    } catch {
      setVerifiedSchool(null);
    } finally {
      setLookingUpSchool(false);
    }
  };

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (mode === "INSTITUTION") {
      if (!identifier.trim() || !instPassword) {
        setErrorBanner(
          "Enter your email, login ID or phone number and password.",
        );
        return;
      }
    } else {
      if (!email.trim() || !password) {
        setErrorBanner(
          mode === "PARENT"
            ? "Enter your email, login ID or phone number and password."
            : "Enter your email and password.",
        );
        return;
      }
    }

    setLoading(true);
    try {
      const res =
        mode === "INSTITUTION"
          ? await webAuthApi.institutionLogin({
              identifier: identifier.trim(),
              password: instPassword,
              schoolCode: schoolCode.trim() || undefined,
            })
          : await webAuthApi.login({
              email: email.trim(),
              password,
            });

      if (res.requiresOtp) {
        setOtpTicket(res.tempTicket || "");
        setMaskedEmail(res.maskedEmail || email.trim() || identifier.trim());
        setOtpCode("");
        setResendCooldown(60);
        setOtpModalOpen(true);
        toast.success("6-digit verification code sent to your email.");
        return;
      }

      if (res.session?.access_token && (res.user || res.session.user)) {
        finishAuthenticatedSession(
          res.session.access_token,
          res.session.refresh_token,
          res.user || res.session.user,
          res.mustChangePassword,
        );
      }
    } catch (err) {
      setErrorBanner(extractWebApiError(err));
    } finally {
      setLoading(false);
    }
  };

  // Parent joined with phone + code: finish sign-in exactly like a normal login.
  const handleParentJoined = (res: WebSessionResponse, phone: string) => {
    if (res.requiresOtp) {
      setOtpTicket(res.tempTicket || "");
      setMaskedEmail(res.maskedEmail || phone);
      setOtpCode("");
      setResendCooldown(60);
      setOtpModalOpen(true);
      return;
    }
    if (res.session?.access_token && (res.user || res.session.user)) {
      finishAuthenticatedSession(
        res.session.access_token,
        res.session.refresh_token,
        res.user || res.session.user,
        res.mustChangePassword,
      );
      return;
    }
    // No session returned: drop them on the parent sign-in with their phone filled in.
    setMode("PARENT");
    setEmail(phone);
    setAuthView("SIGNIN");
  };

  const handleSubmitSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);

    if (!fullName.trim() || !signupEmail.trim() || !signupPassword) {
      toast.error("Please fill in all required fields.");
      return;
    }
    if (signupPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (signupPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (!agree) {
      toast.error("Please accept the Terms & Privacy Policy.");
      return;
    }

    setSignupLoading(true);
    try {
      const normalizedEmail = signupEmail.trim().toLowerCase();
      await webAuthApi.register({
        fullName: fullName.trim(),
        email: normalizedEmail,
        password: signupPassword,
        referralCode: referralCode.trim() || undefined,
        role: signupRole,
      });
      toast.success("Account created! Please sign in to verify your email.");
      setEmail(normalizedEmail);
      setPassword("");
      setMode("PERSONAL");
      setAuthView("SIGNIN");
    } catch (err) {
      setErrorBanner(extractWebApiError(err));
    } finally {
      setSignupLoading(false);
    }
  };

  const handleGoogleContinue = (flow: "signin" | "signup") => {
    if (flow === "signup" && !agree) {
      toast.error("Please accept the Terms & Privacy Policy.");
      return;
    }
    setGoogleLoading(true);
    window.location.href = webAuthApi.getGoogleStartUrl({
      redirectUri: `${window.location.origin}/auth/google-callback`,
      ...(flow === "signup"
        ? {
            role: signupRole,
            referralCode: referralCode.trim() || undefined,
          }
        : {}),
      mode: flow,
    });
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const clean = otpCode.trim();
    if (clean.length !== 6) {
      toast.error("Enter the full 6-digit verification code.");
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await webAuthApi.verifyLoginOtp({
        tempTicket: otpTicket,
        code: clean,
      });

      if (res.session?.access_token && (res.user || res.session.user)) {
        setOtpModalOpen(false);
        setOtpCode("");
        finishAuthenticatedSession(
          res.session.access_token,
          res.session.refresh_token,
          res.user || res.session.user,
          res.mustChangePassword,
        );
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !otpTicket) return;
    try {
      const res = await webAuthApi.resendLoginOtp(otpTicket);
      if (res.tempTicket) setOtpTicket(res.tempTicket);
      setResendCooldown(60);
      toast.success("Fresh verification code dispatched to your email.");
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleFirstLoginPasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      await webAuthApi.firstLoginChangePassword(newPassword);
      updateUser({ mustChangePassword: false });
      toast.success("Password updated! Launching your portal...");
      setFirstLoginOpen(false);
      router.replace(getRoleHomeRoute(pendingRole));
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const switchAuthView = (nextView: AuthView) => {
    setErrorBanner(null);
    setAuthView(nextView);
  };

  return (
    <div className="relative flex min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase (Always Visible) */}
      <div className="hidden lg:flex lg:w-[46%] flex-col justify-between bg-gradient-to-br from-[#1e1b4b] via-[#0f172a] to-[#060b16] p-12 text-white border-r border-slate-800/70">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-10 w-10 rounded-xl shadow-lg shadow-indigo-500/30"
            />
            <div>
              <p className="text-base font-extrabold tracking-tight">StudentSpark</p>
              <p className="text-xs font-medium text-indigo-300">
                Web &amp; iPhone PWA
              </p>
            </div>
          </Link>
          <Link
            href="/guide"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-white/10"
          >
            <Sparkles className="h-3.5 w-3.5" />
            App Guide
          </Link>
        </div>

        <div className="max-w-md space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-xs font-bold text-indigo-300">
            {authView === "SIGNUP" ? "Independent Portal Onboarding" : "Triple-Path Portal Sign-In"}
          </span>
          <h1 className="text-4xl font-extrabold leading-tight">
            {authView === "SIGNUP"
              ? "Start Learning. Built for Every Scholar."
              : "One Sign-In. Tailored to Your Campus Role."}
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Whether you&apos;re an Independent JAMB/Uni Scholar, Institutional Student, Course Rep, Lecturer, School Admin, Bursar, or Parent — you are routed straight to your protected workspace.
          </p>

          <div className="grid grid-cols-1 gap-2.5 pt-2 text-xs">
            {[
              { label: "Personal / Independent", desc: "Email & Google sign-in with AI Study Studio & Exam Tracks" },
              { label: "Institution Member", desc: "School Code + Matric / Admission No / Staff Email" },
              { label: "Parent / Guardian", desc: "Phone number + the parent code on your child's slip" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-bold text-white">{item.label}</p>
                  <p className="text-slate-400">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Need SUG fast onboarding?{" "}
          <Link href="/auth/sug-join" className="font-bold text-indigo-300 hover:underline">
            Join with your SUG Invite Code →
          </Link>
        </p>
      </div>

      {/* Right Card (Switches cleanly between Sign In and Create Account) */}
      <div className="flex w-full lg:w-[54%] flex-col justify-center px-5 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <ArrowLeft className="h-4 w-4" />
              Guide &amp; Home
            </Link>
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-9 w-9 rounded-xl"
            />
          </div>

          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-8 shadow-xl">
            {authView === "PARENT_JOIN" ? (
              <ParentJoinWithCodeForm
                onJoined={handleParentJoined}
                onBack={() => {
                  setMode("PARENT");
                  switchAuthView("SIGNIN");
                }}
              />
            ) : authView === "SIGNIN" ? (
              <>
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  Sign In to StudentSpark
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Choose how your account was created.
                </p>

                {/* Triple Mode Tabs */}
                <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-950 p-1">
                  {[
                    { key: "PERSONAL" as const, label: "Personal", icon: UserCheck },
                    { key: "INSTITUTION" as const, label: "School", icon: Building2 },
                    { key: "PARENT" as const, label: "Parent", icon: Users },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = mode === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setMode(tab.key);
                          setErrorBanner(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {errorBanner && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitLogin} className="mt-5 space-y-4">
                  {mode === "INSTITUTION" ? (
                    <>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          School Code (optional if using email)
                        </label>
                        <div className="flex gap-2">
                          <input
                            value={schoolCode}
                            onChange={(e) => {
                              setSchoolCode(e.target.value.toUpperCase());
                              setVerifiedSchool(null);
                            }}
                            onBlur={() => void handleSchoolLookup()}
                            placeholder="e.g. UNILAG-01"
                            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSchoolLookup()}
                            disabled={lookingUpSchool || !schoolCode.trim()}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            {lookingUpSchool ? "..." : "Verify"}
                          </button>
                        </div>
                        {verifiedSchool && (
                          <div className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span className="truncate font-semibold">
                              {verifiedSchool.name}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Email, login ID or phone number
                        </label>
                        <input
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="e.g. CSC/2023/041 or you@gmail.com"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Matric, admission or staff number from your login slip, or your email.
                        </p>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Password
                          </label>
                          <Link
                            href="/auth/forgot-password"
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Forgot password?
                          </Link>
                        </div>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type={showInstPassword ? "text" : "password"}
                            required
                            value={instPassword}
                            onChange={(e) => setInstPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-10 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowInstPassword((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          >
                            {showInstPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {mode === "PARENT" ? "Email, login ID or phone number" : "Email Address"}
                        </label>
                        <div className="relative">
                          <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type={mode === "PARENT" ? "text" : "email"}
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={
                              mode === "PARENT"
                                ? "0803 123 4567, parent@email.com or PAR-2026-..."
                                : "you@example.com"
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Password
                          </label>
                          <Link
                            href="/auth/forgot-password"
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Forgot password?
                          </Link>
                        </div>
                        <div className="relative">
                          <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                          <input
                            type={showPassword ? "text" : "password"}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter password"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-10 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={loading || googleLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? "Signing In..." : "Sign In"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                {mode === "PARENT" && (
                  <button
                    type="button"
                    onClick={() => switchAuthView("PARENT_JOIN")}
                    className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-left text-xs cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
                  >
                    <span>
                      <span className="block font-bold text-emerald-800 dark:text-emerald-200">
                        New parent? Join with a code
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Use your phone number and the parent code on your child&rsquo;s slip.
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  </button>
                )}

                {mode === "PERSONAL" && (
                  <div className="mt-4 space-y-3">
                    <div className="relative flex items-center">
                      <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                      <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        or
                      </span>
                      <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    </div>

                    <button
                      type="button"
                      disabled={googleLoading || loading}
                      onClick={() => handleGoogleContinue("signin")}
                      className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-60 cursor-pointer transition-colors"
                    >
                      <GoogleGIcon />
                      {googleLoading ? "Connecting to Google..." : "Continue with Google"}
                    </button>
                    <p className="text-center text-[11px] text-slate-400">
                      For independent accounts only. School &amp; Parent accounts sign in above.
                    </p>
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    New to StudentSpark?{" "}
                    <button
                      type="button"
                      onClick={() => switchAuthView("SIGNUP")}
                      className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Create account
                    </button>
                  </span>
                  <Link
                    href="/auth/sug-join"
                    className="font-bold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    SUG Invite Code →
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  Create Your Account
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Independent sign-up for learners, educators, and parents.
                </p>

                {/* Role Selector */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-950 p-1">
                  {[
                    { id: "STUDENT" as const, label: "Student", icon: GraduationCap },
                    { id: "TEACHER" as const, label: "Teacher", icon: UserCheck },
                    { id: "PARENT" as const, label: "Parent", icon: Users },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = signupRole === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSignupRole(item.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? "bg-indigo-600 text-white shadow-sm"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                {errorBanner && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorBanner}</span>
                  </div>
                )}

                {signupRole === "PARENT" && (
                  <button
                    type="button"
                    onClick={() => switchAuthView("PARENT_JOIN")}
                    className="mt-4 flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-left text-xs cursor-pointer hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
                  >
                    <span>
                      <span className="block font-bold text-emerald-800 dark:text-emerald-200">
                        I&rsquo;m a parent — join with a code
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Got a parent code on your child&rsquo;s login slip? Use your phone number, no email needed.
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  </button>
                )}

                {/* Continue with Google (Independent accounts only) */}
                <div className="mt-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => handleGoogleContinue("signup")}
                    disabled={googleLoading || signupLoading}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-2.5 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 shadow-xs hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-60 cursor-pointer transition-colors"
                  >
                    <GoogleGIcon />
                    {googleLoading ? "Connecting to Google..." : "Continue with Google"}
                  </button>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                    <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      or sign up with email
                    </span>
                    <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  </div>
                </div>

                <form onSubmit={handleSubmitSignup} className="mt-3 space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Full Name</label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Adaeze Okafor"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">Email</label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Password</label>
                      <div className="relative">
                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type={showSignupPassword ? "text" : "password"}
                          required
                          minLength={6}
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-9 pr-9 text-sm focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignupPassword((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
                        >
                          {showSignupPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Confirm Password
                      </label>
                      <input
                        type={showSignupPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Referral Code (optional)
                    </label>
                    <input
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="e.g. SPARK-2026"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agree}
                      onChange={(e) => setAgree(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    I agree to the StudentSpark Terms &amp; Privacy Policy.
                  </label>

                  <button
                    type="submit"
                    disabled={signupLoading || googleLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
                  >
                    {signupLoading ? "Creating Account..." : "Create Account"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-4 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchAuthView("SIGNIN")}
                      className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </span>
                  <Link
                    href="/auth/sug-join"
                    className="font-bold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    SUG Invite Code →
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Email 6-Digit Login OTP Modal */}
      {otpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={() => setOtpModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              Two-Factor Verification
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter the 6-digit code sent to{" "}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {maskedEmail}
              </span>
            </p>

            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  required
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-3 pl-10 pr-4 text-center font-mono text-xl font-bold tracking-[0.45em] focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={verifyingOtp}
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-bold text-white shadow-md hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 cursor-pointer"
              >
                {verifyingOtp ? "Verifying..." : "Verify & Continue"}
              </button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setOtpModalOpen(false)}
                  className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={handleResendOtp}
                  className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {resendCooldown > 0
                    ? `Resend in ${resendCooldown}s`
                    : "Resend Code"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* First-Login Forced Password Update Modal */}
      {firstLoginOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs" />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              Set Your New Password
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your institution provisioned a temporary password. Choose a personal password to secure your account.
            </p>

            <form
              onSubmit={handleFirstLoginPasswordSave}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  New Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
              >
                {savingPassword ? "Updating..." : "Save Password & Enter Portal"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function WebAuthSplitView({
  initialView = "SIGNIN",
}: {
  initialView?: AuthView;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060B16] text-xs text-slate-500">
          Loading authentication...
        </div>
      }
    >
      <WebAuthSplitContent initialView={initialView} />
    </Suspense>
  );
}
