"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, Phone, ShieldAlert, User } from "lucide-react";
import { webAuthApi, WebSessionResponse } from "@/lib/api/web-auth.api";
import { extractWebApiError } from "@/lib/api/web-client";

const inputCls =
  "w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-4 text-sm focus:border-indigo-500 focus:outline-none";

function errorStatus(err: unknown): number | undefined {
  const e = err as { status?: number; response?: { status?: number }; statusCode?: number };
  return e?.status ?? e?.response?.status ?? e?.statusCode;
}

/**
 * "I'm a parent — join with a code": phone number + the parent code printed on the child's
 * login slip. No email needed. On success the caller finishes sign-in like a normal login.
 */
export function ParentJoinWithCodeForm({
  onJoined,
  onBack,
}: {
  onJoined: (res: WebSessionResponse, phone: string) => void;
  onBack: () => void;
}) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (!fullName.trim()) return setError("Enter your full name.");
    if (digits.length < 10) return setError("Enter a valid phone number, e.g. 0803 123 4567.");
    if (code.replace(/[^A-Za-z0-9]/g, "").length < 6)
      return setError("Enter the parent code from your child's login slip.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");

    setLoading(true);
    try {
      const res = await webAuthApi.parentRegisterWithCode({
        fullName: fullName.trim(),
        phone: phone.trim(),
        password,
        code: code.trim().toUpperCase(),
        email: email.trim() || undefined,
      });
      toast.success("Account created. Your child is linked.");
      onJoined(res, phone.trim());
    } catch (err) {
      if (errorStatus(err) === 409) {
        setError(
          "This phone number already has a StudentSpark account. Sign in with it (Parent tab), then use \"Link another child\" with this code.",
        );
      } else {
        setError(extractWebApiError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to sign in
      </button>
      <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
        I&rsquo;m a parent — join with a code
      </h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Use your phone number and the parent code on your child&rsquo;s login slip. No email needed.
      </p>

      {error && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold">Full name</label>
          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ngozi Okafor"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Phone number</label>
          <div className="relative">
            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0803 123 4567"
              className={inputCls}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">You&rsquo;ll sign in with this number.</p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Parent code</label>
          <div className="relative">
            <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX"
              className={`${inputCls} font-mono uppercase tracking-widest`}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Printed on your child&rsquo;s login slip. Ask the school if you don&rsquo;t have it.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 chars"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-9 pr-9 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Confirm password</label>
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repeat"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">Email (optional)</label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className={inputCls}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
        >
          {loading ? "Creating account..." : "Join & see my child"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </>
  );
}
