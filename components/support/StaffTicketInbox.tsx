"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Inbox, Loader2, Search, X } from "lucide-react";
import type {
  StaffTicketList,
  SupportTicket,
  SupportTicketStatus,
  TicketListParams,
} from "@/lib/api/support.api";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { cn } from "@/lib/utils/format";
import { STATUS_OPTIONS, TicketListItem, TicketThread, inputClass } from "./SupportUi";

export interface StaffInboxApi {
  list: (params: TicketListParams) => Promise<StaffTicketList>;
  get: (id: string) => Promise<{ ticket: SupportTicket }>;
  reply: (id: string, body: string, imageUrls: string[]) => Promise<{ ticket: SupportTicket }>;
  setStatus: (id: string, status: SupportTicketStatus) => Promise<{ ticket: SupportTicket }>;
  upload?: (file: File) => Promise<string>;
}

/** Ticket inbox for whoever handles tickets (school admins or the super admin). */
export function StaffTicketInbox({
  api,
  queryKey,
  showSchool = false,
  emptyText = "No tickets here.",
}: {
  api: StaffInboxApi;
  queryKey: string;
  showSchool?: boolean;
  emptyText?: string;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<SupportTicketStatus | "">("OPEN");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 350);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const listQ = useQuery({
    queryKey: [queryKey, "list", status, debounced],
    queryFn: () => api.list({ status: status || undefined, search: debounced || undefined }),
  });
  const detailQ = useQuery({
    queryKey: [queryKey, "ticket", selectedId],
    queryFn: () => api.get(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const counts = listQ.data?.counts;
  const tickets = listQ.data?.tickets || [];

  const applyTicket = async (ticket: SupportTicket) => {
    queryClient.setQueryData([queryKey, "ticket", ticket.id], { success: true, ticket });
    await queryClient.invalidateQueries({ queryKey: [queryKey, "list"] });
  };

  const tabs: Array<{ value: SupportTicketStatus | ""; label: string }> = [
    ...STATUS_OPTIONS,
    { value: "", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.value || "ALL"}
              type="button"
              onClick={() => setStatus(t.value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold border",
                status === t.value
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-400",
              )}
            >
              {t.label}
              {t.value && counts ? ` (${counts[t.value]})` : ""}
            </button>
          ))}
        </div>
        <div className="relative md:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            className={cn(inputClass, "pl-9")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, title, name..."
          />
        </div>
      </div>

      <div className="space-y-2">
        {listQ.isLoading && <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />}
        {listQ.isError && (
          <p className="rounded-xl bg-rose-50 dark:bg-rose-500/10 p-3 text-xs text-rose-600">
            {listQ.error instanceof Error ? listQ.error.message : "Could not load tickets."}
          </p>
        )}
        {!listQ.isLoading && !listQ.isError && tickets.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
            <Inbox className="mx-auto mb-2 h-6 w-6" />
            {emptyText}
          </div>
        )}
        {tickets.map((t) => (
          <TicketListItem key={t.id} ticket={t} showCreator onClick={() => setSelectedId(t.id)} active={t.id === selectedId} />
        ))}
        {listQ.data && listQ.data.total > tickets.length && (
          <p className="text-center text-[11px] text-slate-400">
            Showing {tickets.length} of {listQ.data.total}. Use search to find older tickets.
          </p>
        )}
      </div>

      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-950/50" onClick={() => setSelectedId(null)} />
          <div className="relative h-full w-full max-w-2xl overflow-y-auto bg-white dark:bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Ticket{showSchool ? "" : " from your school"}
              </p>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {detailQ.isLoading && <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />}
            {detailQ.isError && (
              <p className="text-xs text-rose-600">
                {detailQ.error instanceof Error ? detailQ.error.message : "Could not load the ticket."}
              </p>
            )}
            {detailQ.data?.ticket && (
              <TicketThread
                ticket={detailQ.data.ticket}
                staffView
                upload={api.upload}
                onReply={async (body, imageUrls) => {
                  const res = await api.reply(selectedId, body, imageUrls);
                  await applyTicket(res.ticket);
                  toast.success("Reply sent.");
                }}
                onStatusChange={async (s) => {
                  const res = await api.setStatus(selectedId, s);
                  await applyTicket(res.ticket);
                  toast.success("Status updated.");
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
