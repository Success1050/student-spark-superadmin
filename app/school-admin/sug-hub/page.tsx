"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone, Plus, Shield, Trophy, Vote } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { campusApi } from "@/lib/api/student-social-campus.api";
import { extractWebApiError, webApiClient } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

export default function SchoolAdminSugHubPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const isTertiary = isTertiaryInstitution(user?.institutionType);

  const [roleTitle, setRoleTitle] = useState("");
  const [electionTitle, setElectionTitle] = useState("");
  const [electionRoleId, setElectionRoleId] = useState("");
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");

  const { data: sug, refetch } = useQuery({
    queryKey: ["web", "school-admin", "sug-overview", schoolId],
    queryFn: () => schoolAdminPortalApi.sugOverview(schoolId),
    enabled: Boolean(schoolId && isTertiary),
  });

  if (!isTertiary) {
    return (
      <div className="space-y-6">
        <PortalPageHeader
          backHref="/school-admin"
          eyebrow="Tertiary Governance Only"
          title="SUG Hub Unavailable"
          subtitle="Student Union Government (SUG) Roles, Executives & Elections are only active for tertiary institutions (Universities & Polytechnics)."
        />
      </div>
    );
  }

  const roles = sug?.roles || [];
  const elections = sug?.elections || [];
  const execs = sug?.executives || [];
  const posts = sug?.publicPosts || [];
  const tickets = sug?.welfareTickets || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Tertiary Union Governance"
        title="SUG Roles, Executives & Live Elections"
        subtitle="Configure union offices, appoint campus executives, launch live elections, and manage student welfare tickets."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
        {/* Create Role & Election */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!roleTitle.trim()) return;
              try {
                await webApiClient.post("/sug/roles", {
                  schoolId,
                  title: roleTitle.trim(),
                  tier: "SUG_CENTRAL",
                  canPostPublicUpdates: true,
                  canManageWelfare: true,
                });
                setRoleTitle("");
                toast.success("SUG office/role configured!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-indigo-500" /> Add SUG Executive Office
            </h2>
            <div className="flex gap-2">
              <input
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. SUG President, Welfare Director"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white cursor-pointer">
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {roles.map((r: any) => (
                <StatusBadge key={r.id} status={r.title} variant="indigo" />
              ))}
            </div>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!electionRoleId && roles[0]?.id) setElectionRoleId(roles[0].id);
              try {
                await webApiClient.post("/sug/elections", {
                  schoolId,
                  roleId: electionRoleId || roles[0]?.id,
                  title: electionTitle.trim() || "SUG General Election",
                  status: "LIVE",
                });
                setElectionTitle("");
                toast.success("SUG Election launched!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Vote className="h-4 w-4 text-emerald-500" /> Launch Live Election
            </h2>
            <select
              value={electionRoleId || roles[0]?.id || ""}
              onChange={(e) => setElectionRoleId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Select Office / Role *</option>
              {roles.map((r: any) => (
                <option key={r.id} value={r.id}>{r.title}</option>
              ))}
            </select>
            <input
              required
              value={electionTitle}
              onChange={(e) => setElectionTitle(e.target.value)}
              placeholder="Election Title (e.g. 2026 SUG Executive Polls)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <button type="submit" disabled={!roles.length} className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer disabled:opacity-50">
              Launch Election
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await campusApi.createSugPost({
                  schoolId,
                  title: postTitle.trim(),
                  body: postBody.trim(),
                });
                setPostTitle("");
                setPostBody("");
                toast.success("SUG Bulletin posted!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Megaphone className="h-4 w-4 text-amber-500" /> Post SUG Bulletin
            </h2>
            <input required value={postTitle} onChange={(e) => setPostTitle(e.target.value)} placeholder="Bulletin Headline" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <textarea required rows={3} value={postBody} onChange={(e) => setPostBody(e.target.value)} placeholder="Notice details..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
            <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
              Publish Bulletin
            </button>
          </form>
        </div>

        {/* Live Elections, Executives & Tickets */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-500" /> Active Elections ({elections.length})
            </h2>
            {elections.length === 0 ? (
              <p className="text-slate-400">No elections created yet.</p>
            ) : (
              elections.map((el: any) => (
                <div key={el.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold">{el.title}</p>
                    <StatusBadge status={el.status} variant={el.status === "LIVE" ? "emerald" : "amber"} />
                  </div>
                  <p className="text-slate-500">{el.candidates?.length ?? 0} candidates</p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-extrabold">Executives ({execs.length}) & Welfare Tickets ({tickets.length})</h2>
            {posts.slice(0, 4).map((p: any) => (
              <div key={p.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <p className="font-bold">{p.title}</p>
                <p className="text-slate-500">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
