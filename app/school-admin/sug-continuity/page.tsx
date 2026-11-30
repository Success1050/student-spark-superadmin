"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Plus, Shield } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";

export default function SchoolAdminSugContinuityPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const isTertiary = isTertiaryInstitution(user?.institutionType);

  const [assocName, setAssocName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");

  const { data: continuity, refetch: refetchCont } = useQuery({
    queryKey: ["web", "school-admin", "continuity", schoolId],
    queryFn: () => schoolAdminPortalApi.continuityStatus(schoolId),
    enabled: Boolean(schoolId && isTertiary),
  });

  const { data: campaignsRes, refetch: refetchCamp } = useQuery({
    queryKey: ["web", "school-admin", "sug-campaigns", schoolId],
    queryFn: () => schoolAdminPortalApi.sugCampaigns(schoolId),
    enabled: Boolean(schoolId && isTertiary),
  });

  if (!isTertiary) {
    return (
      <div className="space-y-6">
        <PortalPageHeader
          backHref="/school-admin"
          eyebrow="Tertiary Feature Only"
          title="SUG & Continuity Unavailable"
          subtitle="SUG Onboarding & Continuity Mode applies only to tertiary institutions (Universities, Polytechnics & Colleges of Education)."
        />
      </div>
    );
  }

  const campaigns = campaignsRes?.campaigns || [];
  const isStrike = continuity?.academicContinuityMode === "STRIKE_BREAK";

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Tertiary Union & Strike Resilience"
        title="SUG Fast-Onboard & Continuity Mode"
        subtitle="Create student union join codes and toggle Strike-Proof Virtual Campus Continuity mode."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-700/50 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Strike-Proof Campus Continuity
            </h2>
            <StatusBadge
              status={isStrike ? "STRIKE BREAK ACTIVE" : "NORMAL SESSION"}
              variant={isStrike ? "amber" : "emerald"}
            />
          </div>
          <input
            value={noticeTitle}
            onChange={(e) => setNoticeTitle(e.target.value)}
            placeholder="Continuity Notice Title (e.g. Virtual Revision Active)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <textarea
            rows={3}
            value={noticeBody}
            onChange={(e) => setNoticeBody(e.target.value)}
            placeholder="Instructions for scholars during break..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <button
            type="button"
            onClick={async () => {
              try {
                await schoolAdminPortalApi.updateContinuityStatus(schoolId, {
                  mode: isStrike ? "ACTIVE" : "STRIKE_BREAK",
                  noticeTitle: noticeTitle.trim() || undefined,
                  noticeBody: noticeBody.trim() || undefined,
                });
                toast.success("Continuity mode updated!");
                await refetchCont();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="w-full rounded-xl bg-amber-600 py-2.5 font-bold text-white cursor-pointer"
          >
            {isStrike ? "Restore Normal Campus Mode" : "Activate Strike Continuity Mode"}
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-500" />
            SUG / Faculty Association Invite Codes
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!assocName.trim()) return;
              try {
                await schoolAdminPortalApi.createSugCampaign(schoolId, {
                  associationName: assocName.trim(),
                  shortCode: shortCode.trim() || undefined,
                });
                setAssocName("");
                setShortCode("");
                toast.success("SUG campaign created!");
                await refetchCamp();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input required value={assocName} onChange={(e) => setAssocName(e.target.value)} placeholder="Association Name (e.g. NUESA SUG)" className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input value={shortCode} onChange={(e) => setShortCode(e.target.value.toUpperCase())} placeholder="Code (optional)" className="w-32 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase" />
            <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          <div className="space-y-2">
            {campaigns.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div>
                  <p className="font-bold">{c.associationName}</p>
                  <p className="text-[11px] text-slate-400">Joined: {c.joinedCount ?? 0} students</p>
                </div>
                <StatusBadge status={c.shortCode} variant="indigo" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
