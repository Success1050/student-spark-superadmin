"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Shield } from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { saKeys } from "@/hooks/useSuperAdminQueries";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { AuditLogRow } from "@/lib/types/super-admin";
import { formatDateTime, formatNairaFromKobo } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import {
  ErrorState,
  DataTableSkeleton,
  EmptyState,
  PaginationBar,
} from "@/components/ui/DataState";

export function AuditLogsTab() {
  const [logType, setLogType] = useState<"GENERAL" | "FINANCIAL">("GENERAL");
  const [actorRole, setActorRole] = useState("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: saKeys.auditLogs({
      type: logType,
      actorRole,
      search: debouncedSearch,
      page,
    }),
    queryFn: () =>
      commerceApi.listAuditLogs({
        type: logType,
        actorRole: actorRole !== "ALL" ? actorRole : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 30,
      }),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(["GENERAL", "FINANCIAL"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setLogType(t);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                  logType === t
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {t === "GENERAL" ? "Platform & Auth Logs" : "Financial Ledger Audit"}
              </button>
            ))}
          </div>

          {logType === "GENERAL" && (
            <select
              value={actorRole}
              onChange={(e) => {
                setActorRole(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="ALL">All Actor Roles</option>
              <option value="SUPER_ADMIN">SuperAdmin</option>
              <option value="SCHOOL_ADMIN">School Admin</option>
              <option value="SCHOOL_FINANCE">School Finance</option>
              <option value="TEACHER">Teacher</option>
              <option value="STUDENT">Student</option>
            </select>
          )}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by action, email, or entity..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-9 pr-3"
          />
        </div>
      </div>

      {isError && !data ? (
            <ErrorState
              title="Couldn't load audit logs"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
        <DataTableSkeleton rows={8} />
      ) : !data?.data?.length ? (
        <EmptyState
          icon={Shield}
          title="No audit events match"
          description="Security, authentication, mutation, and finance audit entries appear here."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Tenant / School</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3 text-right">Payload</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((log: AuditLogRow) => {
                  const payload = log.metadata || log.diffJson;
                  const isOpen = expandedId === log.id;
                  return (
                    <React.Fragment key={log.id}>
                      <tr>
                        <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-white">
                          {log.action}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5 min-w-[180px]">
                            <UserAvatar
                              avatarUrl={log.user?.avatarUrl || log.actor?.avatarUrl}
                              name={log.user?.fullName || log.actor?.fullName || log.actorName}
                              email={
                                log.user?.email ||
                                log.actor?.email ||
                                log.actorEmail ||
                                "System"
                              }
                              size="xs"
                            />
                            {log.actorRole && <StatusBadge label={log.actorRole} />}
                            <span className="truncate max-w-[160px]">
                              {log.actorEmail ||
                                log.actor?.email ||
                                log.actorName ||
                                "System"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                          {log.school ? (
                            <div className="flex items-center gap-1.5 min-w-[140px]">
                              <SchoolLogo
                                logoUrl={log.school.logoUrl}
                                name={log.school.name}
                                size="xs"
                              />
                              <span className="truncate max-w-[180px]">{log.school.name}</span>
                            </div>
                          ) : (
                            "Global Platform"
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <span>{log.entityType}</span>
                          {log.amountKobo ? (
                            <span className="ml-1.5 font-bold text-emerald-600">
                              ({formatNairaFromKobo(log.amountKobo)})
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {payload ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isOpen ? null : log.id)
                              }
                              className="font-semibold text-indigo-600 hover:underline cursor-pointer"
                            >
                              {isOpen ? "Hide JSON" : "Inspect"}
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                      {isOpen && payload && (
                        <tr>
                          <td
                            colSpan={6}
                            className="bg-slate-950 px-5 py-3 font-mono text-[11px] text-emerald-300"
                          >
                            <pre className="whitespace-pre-wrap break-all">
                              {JSON.stringify(payload, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.pagination && (
            <PaginationBar
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          )}
        </div>
      )}
    </div>
  );
}
