"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, CheckCircle2, Search, Sparkles } from "lucide-react";
import { webAuthApi } from "@/lib/api/web-auth.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { useWebAuthStore } from "@/store/web-auth.store";

export default function SugFastJoinPage() {
  const router = useRouter();
  const setSession = useWebAuthStore((s) => s.setSession);

  const [inviteCode, setInviteCode] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [campaignData, setCampaignData] = useState<Awaited<
    ReturnType<typeof webAuthApi.lookupSugCampaign>
  > | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [matricNo, setMatricNo] = useState("");
  const [password, setPassword] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [level, setLevel] = useState("100L");
  const [submitting, setSubmitting] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inviteCode.trim().toUpperCase();
    if (!clean) {
      toast.error("Enter an SUG or Departmental invite code (e.g. SUG-UNZ-4A2B).");
      return;
    }
    setLookingUp(true);
    try {
      const res = await webAuthApi.lookupSugCampaign(clean);
      setCampaignData(res);
      setDepartmentId(
        res.campaign.department?.id || res.departments[0]?.id || "",
      );
      setClassId(res.campaign.schoolClass?.id || res.classes[0]?.id || "");
      setLevel(res.campaign.defaultLevel || "100L");
    } catch (err) {
      setCampaignData(null);
      toast.error(extractWebApiError(err));
    } finally {
      setLookingUp(false);
    }
  };

  const handleFastOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignData?.campaign) return;
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      toast.error("Enter full name, email, and password (min 6 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await webAuthApi.fastOnboardSug({
        code: campaignData.campaign.shortCode,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        matricNo: matricNo.trim() || undefined,
        password,
        departmentId: departmentId || undefined,
        classId: classId || undefined,
        level: level.trim() || undefined,
      });

      if (res.session?.access_token && (res.user || res.session.user)) {
        setSession(
          res.session.access_token,
          res.session.refresh_token || null,
          res.user || res.session.user!,
        );
      }
      toast.success(res.message || "Campus profile ready!");
      router.replace("/app");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060B16] px-4 py-10">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/auth/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-300">
            <Sparkles className="h-3 w-3" />
            14-Day Pro Trial
          </span>
        </div>

        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            SUG &amp; Departmental Fast Join
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Enter your campus association invite code to join your school immediately.
          </p>
        </div>

        <form onSubmit={handleLookup} className="flex gap-2">
          <input
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="e.g. SUG-UNILAG-4A2B"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={lookingUp}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            {lookingUp ? "Checking..." : "Lookup"}
          </button>
        </form>

        {campaignData?.campaign && (
          <form onSubmit={handleFastOnboard} className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">
                  {campaignData.campaign.school?.name || "Verified Campus"}
                </p>
                <p className="opacity-80">
                  Campaign: {campaignData.campaign.title || campaignData.campaign.shortCode}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Matric No (optional)</label>
                <input
                  value={matricNo}
                  onChange={(e) => setMatricNo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Level</label>
                <input
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="100L"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            {campaignData.departments.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold">Department</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {campaignData.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {campaignData.classes.length > 0 && (
              <div>
                <label className="mb-1 block text-xs font-semibold">Class / Cohort</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {campaignData.classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Create Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-bold text-white shadow-lg hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Joining Campus..." : "Join Campus & Enter App"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
