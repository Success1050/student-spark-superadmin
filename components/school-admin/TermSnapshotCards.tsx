"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Lock, Trophy, UserPlus, Wallet } from "lucide-react";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { formatNairaFromKobo } from "@/lib/utils/format";

const cardClass =
  "rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs";

function NoAccess({ title }: { title: string }) {
  return (
    <div className={cardClass}>
      <h2 className="text-sm font-extrabold">{title}</h2>
      <p className="flex items-center gap-2 text-slate-500">
        <Lock className="h-4 w-4" /> Ask the main admin for access.
      </p>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className={`${cardClass} animate-pulse`}>
      <div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-6 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800" />
      <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800" />
    </div>
  );
}

/** Fees + new intake cards for the selected session (termId empty = Full Session) or term. */
export function TermSnapshotCards({
  schoolId,
  sessionId,
  termId,
}: {
  schoolId: string;
  sessionId?: string;
  termId?: string;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["web", "school-admin", "term-snapshot", schoolId, sessionId || "", termId || ""],
    queryFn: () => schoolAdminPortalApi.termSnapshot(schoolId, { sessionId, termId }),
    enabled: Boolean(schoolId),
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className={cardClass}>
        <p className="text-slate-500">Could not load fees and intake. Try again later.</p>
      </div>
    );
  }

  const periodLabel = data.scope.term ? "this term" : "this session";
  const fees = data.fees;
  const intake = data.intake;
  const intakeQs = new URLSearchParams();
  intakeQs.set("sessionId", data.scope.session.id);
  if (data.scope.term) intakeQs.set("termId", data.scope.term.id);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Fees */}
      {data.hidden.fees ? (
        <NoAccess title="Fees" />
      ) : fees ? (
        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
              <Wallet className="h-4 w-4 text-emerald-600" /> Fees
            </h2>
            <Link
              href="/school-finance/structures"
              className="flex items-center gap-1 font-bold text-indigo-600 hover:underline"
            >
              View details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {fees.categories.length === 0 ? (
            <p className="text-slate-400">No fees set up for {periodLabel} yet.</p>
          ) : (
            <>
              <div>
                <p className="text-lg font-extrabold">
                  {formatNairaFromKobo(fees.totalCollectedKobo)}
                  <span className="text-sm font-semibold text-slate-400">
                    {" "}
                    of {formatNairaFromKobo(fees.totalExpectedKobo)}
                  </span>
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, fees.collectionRatePercent)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-slate-500">
                  <span className="font-bold text-emerald-600">{fees.collectionRatePercent}% collected</span>
                  <span>Outstanding {formatNairaFromKobo(fees.totalOutstandingKobo)}</span>
                </div>
                <p className="mt-1 text-slate-400">
                  {fees.invoicesCount} invoices · {fees.paidCount} paid · {fees.partPaidCount} part-paid ·{" "}
                  {fees.unpaidCount} unpaid
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {fees.categories.map((c) => (
                  <div key={c.key} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{c.title}</p>
                      <p className="text-slate-400">Outstanding {formatNairaFromKobo(c.outstandingKobo)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono font-bold">
                        {formatNairaFromKobo(c.collectedKobo)}{" "}
                        <span className="text-slate-400">/ {formatNairaFromKobo(c.expectedKobo)}</span>
                      </p>
                      <p className="text-slate-400">{c.collectionRatePercent}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : null}

      {/* New intake */}
      {data.hidden.intake ? (
        <NoAccess title="New intake" />
      ) : intake ? (
        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold">
              <UserPlus className="h-4 w-4 text-indigo-600" /> New intake
            </h2>
            <Link
              href={`/school-admin/session-stats/intake?${intakeQs.toString()}`}
              className="flex items-center gap-1 font-bold text-indigo-600 hover:underline"
            >
              View details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {intake.total === 0 ? (
            <p className="text-slate-400">No new students or teachers {periodLabel}.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Students", value: intake.newStudents, color: "text-indigo-600" },
                  { label: "Teachers", value: intake.newTeachers, color: "text-cyan-600" },
                  { label: "Total", value: intake.total, color: "text-slate-900 dark:text-white" },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                    <p className={`text-xl font-extrabold ${k.color}`}>{k.value}</p>
                    <p className="font-semibold text-slate-500">{k.label}</p>
                  </div>
                ))}
              </div>
              {intake.byClass.length > 0 && (
                <div className="space-y-1.5">
                  <p className="font-bold text-slate-500">New students by class</p>
                  {intake.byClass.slice(0, 6).map((c) => (
                    <div
                      key={c.classId || "none"}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                        c.isTop
                          ? "border border-amber-300/70 bg-amber-50 dark:border-amber-600/40 dark:bg-amber-950/30"
                          : "border border-slate-100 dark:border-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-bold">
                        {c.isTop && <Trophy className="h-3.5 w-3.5 text-amber-500" />}
                        {c.className}
                        {c.isTop && <span className="font-semibold text-amber-700 dark:text-amber-300">· Highest</span>}
                      </span>
                      <span className="font-mono font-bold">{c.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
