"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Compass,
  CreditCard,
  Landmark,
  Megaphone,
  QrCode,
  Receipt,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolFinanceApi } from "@/lib/api/finance-parent.api";
import { WEB_WS_BASE_URL } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StaffSignInCard } from "@/components/staff-attendance/StaffSignInCard";

export default function SchoolFinanceOverviewPage() {
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const schoolId = user?.schoolId || "";

  const { data: analytics } = useQuery({
    queryKey: ["web", "finance", "analytics"],
    queryFn: () => schoolFinanceApi.analytics(),
  });

  const { data: broadcastsRes } = useQuery({
    queryKey: ["web", "finance", "admin-broadcasts"],
    queryFn: () => schoolFinanceApi.adminBroadcasts(),
  });

  useEffect(() => {
    if (!schoolId || !accessToken) return;
    const sock = io(`${WEB_WS_BASE_URL}/finance-live`, {
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });
    sock.emit("watch_school", { schoolId });
    sock.on("finance:live_update", () => {
      queryClient.invalidateQueries({ queryKey: ["web", "finance"] });
    });
    return () => {
      sock.disconnect();
    };
  }, [schoolId, accessToken, queryClient]);

  const collected = Number(
    analytics?.totalCollectedNaira ?? (analytics?.totalCollectedKobo ?? 0) / 100,
  );
  const invoiced = Number(
    analytics?.totalInvoicedNaira ?? (analytics?.totalInvoicedKobo ?? 0) / 100,
  );
  const outstanding = Number(
    analytics?.totalOutstandingNaira ?? (analytics?.totalOutstandingKobo ?? 0) / 100,
  );
  const rate = Math.min(100, Math.max(0, Number(analytics?.collectionRatePercent ?? 0)));
  const paidInvoicesCount = Number(analytics?.paidInvoicesCount ?? 0);
  const invoicesCount = Number(analytics?.invoicesCount ?? 0);
  const broadcastsCount = broadcastsRes?.broadcasts?.length ?? 0;

  const workspaces = [
    {
      href: "/school-finance/transfers",
      title: "Transfer Proofs & CSV Reconciliation",
      desc: "Inspect uploaded bank transfer receipts, approve/reject proofs & reconcile bank CSV statements.",
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
    },
    {
      href: "/school-finance/invoices",
      title: "Invoices, Walk-In Cash & Receipts",
      desc: "Filter student invoices, export class Paid/Half-Paid/Unpaid PDFs, log Cash/POS & audit receipts.",
      icon: Receipt,
      accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
    },
    {
      href: "/school-finance/structures",
      title: "Fee Structures & Billing Rules",
      desc: "Build itemized multi-class fee schedules, approve pending fee sets & track lock status.",
      icon: CreditCard,
      accent: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
    },
    {
      href: "/school-finance/accounts",
      title: "Bank Accounts & QR Verifier",
      desc: "Verify Paystack NUBAN accounts, manage collection scopes & scan receipt/clearance QR codes.",
      icon: QrCode,
      accent: "bg-cyan-50 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300",
    },
  ];

  const channels = analytics?.channelBreakdown || {};

  return (
    <div className="space-y-6">
      <PortalPageHeader
        eyebrow="Bursar Treasury & Revenue Desk"
        title={user?.schoolName ? `${user.schoolName} Finance` : "Enterprise School Finance"}
        subtitle="Real-time fee collection telemetry, transfer reconciliation, walk-in counter payments & NUBAN management."
        schoolName={user?.schoolName}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/school-finance/transfers"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Review Proofs ({analytics?.pendingProofsCount ?? 0})
            </Link>
            <Link
              href="/school-finance/invoices"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50"
            >
              <Banknote className="h-3.5 w-3.5 text-indigo-500" /> Walk-In Counter
            </Link>
            <Link
              href="/school-finance/broadcasts"
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-300"
            >
              <Megaphone className="h-3.5 w-3.5" /> HQ Broadcasts
              {broadcastsCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {broadcastsCount}
                </span>
              )}
            </Link>
            <Link
              href="/school-finance/opportunities"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold hover:bg-slate-50"
            >
              <Compass className="h-3.5 w-3.5 text-emerald-500" /> Opportunities & Events
            </Link>
          </div>
        }
      />

      {/* Bursars sign in like teachers; school admins viewing finance don't. */}
      {schoolId && ["SCHOOL_FINANCE", "BURSAR"].includes(String(user?.role || "").toUpperCase()) ? (
        <StaffSignInCard />
      ) : null}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard
          title="Total Collected"
          value={`₦${collected.toLocaleString()}`}
          subtitle={`${rate}% collection rate`}
          icon={Landmark}
          accent="emerald"
        />
        <KpiCard
          title="Total Invoiced"
          value={`₦${invoiced.toLocaleString()}`}
          subtitle={`${invoicesCount} total invoices`}
          icon={Receipt}
          accent="indigo"
        />
        <KpiCard
          title="Outstanding"
          value={`₦${outstanding.toLocaleString()}`}
          icon={Banknote}
          accent="amber"
        />
        <KpiCard
          title="Pending Proofs"
          value={analytics?.pendingProofsCount ?? 0}
          subtitle="Awaiting bursar approval"
          icon={CheckCircle2}
          accent="rose"
        />
      </div>

      {/* Collection Rate Progress Bar (matches mobile executive summary) */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-2.5 text-xs">
        <div className="flex items-center justify-between font-bold">
          <span>
            Collection Rate: <strong className="text-emerald-600">{rate}%</strong>
          </span>
          <span className="text-slate-500">
            {paidInvoicesCount} / {invoicesCount} Cleared
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all"
            style={{ width: `${rate}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {workspaces.map((w) => {
          const Icon = w.icon;
          return (
            <Link
              key={w.href}
              href={w.href}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
            >
              <div>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${w.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-sm font-bold group-hover:text-emerald-600">{w.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{w.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                <span>Open Desk</span> <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 text-xs">
        <h3 className="text-sm font-extrabold">Revenue Channel Breakdown</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {["PAYSTACK", "BANK_TRANSFER", "CASH", "POS"].map((ch) => (
            <div
              key={ch}
              className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5"
            >
              <p className="text-[11px] font-bold text-slate-400">{ch.replace(/_/g, " ")}</p>
              <p className="mt-1 text-base font-extrabold">
                ₦{Number((channels[ch] ?? 0) / 100).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
