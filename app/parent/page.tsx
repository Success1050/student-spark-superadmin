"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Bell, CreditCard, GraduationCap, Link2, Plus, Users } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { parentPortalApi } from "@/lib/api/finance-parent.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { EmptyState } from "@/components/ui/DataState";
import { ParentStudyFocusPanel } from "@/components/study-hub/ParentStudyFocusPanel";

export default function ParentOverviewPage() {
  const user = useWebAuthStore((s) => s.user);
  const [linkOpen, setLinkOpen] = useState(false);
  const [schoolCode, setSchoolCode] = useState("");
  const [matricNo, setMatricNo] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkMethod, setLinkMethod] = useState<"CODE" | "ADMISSION">("CODE");
  const [parentCode, setParentCode] = useState("");

  const { data, refetch } = useQuery({
    queryKey: ["web", "parent", "dashboard"],
    queryFn: () => parentPortalApi.dashboard(),
  });

  const childrenList = Array.isArray(data?.children) ? data.children : [];
  const totalOutstanding = childrenList.reduce(
    (sum: number, c: any) => sum + Number(c.outstandingBalanceNaira ?? 0),
    0,
  );

  const handleLinkByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentCode.trim()) return;
    setLinking(true);
    try {
      const res = await parentPortalApi.linkChildByCode(parentCode.trim().toUpperCase());
      toast.success(res?.message || "Child linked!");
      setLinkOpen(false);
      setParentCode("");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setLinking(false);
    }
  };

  const handleLinkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolCode.trim() || !matricNo.trim()) return;
    setLinking(true);
    try {
      const res = await parentPortalApi.linkChild({
        schoolCode: schoolCode.trim().toUpperCase(),
        matricOrAdmissionNo: matricNo.trim(),
      });
      toast.success(res.message || "Child linked!");
      setLinkOpen(false);
      setSchoolCode("");
      setMatricNo("");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        eyebrow="Family & Guardian Portal"
        title={`Welcome, ${user?.fullName || "Parent"}`}
        subtitle="Monitor linked wards' attendance, academic report cards, Paystack fee clearance & school circulars."
        actions={
          <div className="flex gap-2">
            <Link href="/parent/circulars" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-bold">
              <Bell className="h-3.5 w-3.5 text-amber-500" /> Circulars & Notices
            </Link>
            <button type="button" onClick={() => setLinkOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer">
              <Plus className="h-4 w-4" /> {childrenList.length > 0 ? "Link another child" : "Link Child / Ward"}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
        <KpiCard title="Linked Wards" value={childrenList.length} icon={Users} accent="indigo" />
        <KpiCard title="Total Fees Due" value={`₦${totalOutstanding.toLocaleString()}`} icon={CreditCard} accent="rose" />
        <KpiCard title="Active Schools" value={new Set(childrenList.map((c: any) => c.schoolName)).size} icon={GraduationCap} accent="emerald" />
      </div>

      {childrenList.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No wards linked yet"
          description="Click Link Child / Ward and enter the parent code printed on your child's login slip."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {childrenList.map((c: any) => {
            const sid = c.studentId || c.id;
            return (
              <Link
                key={sid}
                href={`/parent/wards/${sid}`}
                className="group rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar avatarUrl={c.avatarUrl} name={c.fullName || c.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-extrabold text-sm group-hover:text-indigo-600">{c.fullName || c.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{c.schoolName} · {c.className}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5">
                    <p className="text-[10px] text-slate-400">Attendance</p>
                    <p className="font-extrabold text-sm">{c.attendancePercent ?? 0}%</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5">
                    <p className="text-[10px] text-slate-400">Fee Balance</p>
                    <p className="font-extrabold text-sm text-rose-600">
                      ₦{Number(c.outstandingBalanceNaira ?? 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <StatusBadge status={c.matricOrAdmissionNo || "WARD"} variant="indigo" />
                  <span className="inline-flex items-center gap-1 font-bold text-indigo-600">
                    Open Report & Fees <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {childrenList.length > 0 && <ParentStudyFocusPanel />}

      <ModalDialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title={childrenList.length > 0 ? "Link another child" : "Link a Child / Ward"}
        subtitle={
          linkMethod === "CODE"
            ? "Enter the parent code printed on your child's login slip."
            : "Enter your child's school code and admission number."
        }
      >
        {linkMethod === "CODE" ? (
          <form onSubmit={handleLinkByCode} className="space-y-3 text-xs">
            <input
              required
              autoFocus
              value={parentCode}
              onChange={(e) => setParentCode(e.target.value.toUpperCase())}
              placeholder="Parent code (e.g. AB12-CD34)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 font-mono text-sm uppercase tracking-widest"
            />
            <button type="submit" disabled={linking} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60">
              {linking ? "Linking..." : "Link child"}
            </button>
            <button
              type="button"
              onClick={() => setLinkMethod("ADMISSION")}
              className="w-full text-center font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              No code? Use school code + admission number
            </button>
          </form>
        ) : (
        <form onSubmit={handleLinkChild} className="space-y-3 text-xs">
          <input required value={schoolCode} onChange={(e) => setSchoolCode(e.target.value.toUpperCase())} placeholder="School Code (e.g. UNILAG-01)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono uppercase" />
          <input required value={matricNo} onChange={(e) => setMatricNo(e.target.value)} placeholder="Student Matric / Admission No" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <button type="submit" disabled={linking} className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
            {linking ? "Linking..." : "Link Child Account"}
          </button>
          <button
            type="button"
            onClick={() => setLinkMethod("CODE")}
            className="w-full text-center font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Have a parent code? Use it instead
          </button>
        </form>
        )}
      </ModalDialog>
    </div>
  );
}
