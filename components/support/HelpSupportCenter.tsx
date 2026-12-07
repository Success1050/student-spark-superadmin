"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Inbox, Loader2, Mail, MessageCircle, Phone, Plus } from "lucide-react";
import { supportApi, type SupportTicket } from "@/lib/api/support.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { TicketForm, TicketListItem, TicketThread } from "./SupportUi";
import { openHelp } from "@/components/help/HelpCenter";

const uploadImage = async (file: File) => (await supportApi.uploadImage(file)).url;

/**
 * Help & Support for any signed-in web user. Tickets go to StudentSpark (independents, school
 * admins) or to the user's school (everyone in a school) — the server decides.
 */
export function HelpSupportCenter({
  backHref,
  title = "Help & Support",
  extraLinks,
}: {
  backHref: string;
  title?: string;
  extraLinks?: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const contactQ = useQuery({ queryKey: ["web", "support", "contact"], queryFn: () => supportApi.contact() });
  const listQ = useQuery({ queryKey: ["web", "support", "mine"], queryFn: () => supportApi.listMine() });
  const detailQ = useQuery({
    queryKey: ["web", "support", "ticket", selectedId],
    queryFn: () => supportApi.getMine(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const contact = contactQ.data;
  const isSchool = contact?.channel === "SCHOOL";
  const tickets = listQ.data?.tickets || [];

  const refresh = async (ticket?: SupportTicket) => {
    if (ticket) queryClient.setQueryData(["web", "support", "ticket", ticket.id], { success: true, ticket });
    await queryClient.invalidateQueries({ queryKey: ["web", "support", "mine"] });
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref={backHref}
        eyebrow="Help"
        title={title}
        subtitle={
          isSchool
            ? `Your school (${contact?.school?.name || "school"}) handles your help requests.`
            : "Send a ticket to the StudentSpark team. We usually reply within a day."
        }
        actions={
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New ticket
          </button>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-1 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            {contactQ.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
            ) : isSchool ? (
              <>
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-indigo-500" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{contact?.school?.name || "Your school"}</p>
                </div>
                <p className="text-xs text-slate-500">
                  Your school handles help for your account. Send a ticket and your school admin will reply here.
                </p>
                {contact?.school?.email && (
                  <a href={`mailto:${contact.school.email}`} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:underline">
                    <Mail className="h-4 w-4 text-indigo-500" /> {contact.school.email}
                  </a>
                )}
                {contact?.school?.phone && (
                  <a href={`tel:${contact.school.phone}`} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:underline">
                    <Phone className="h-4 w-4 text-indigo-500" /> {contact.school.phone}
                  </a>
                )}
              </>
            ) : contact?.platform ? (
              <>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Contact StudentSpark</p>
                <a href={`mailto:${contact.platform.email}`} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:underline">
                  <Mail className="h-4 w-4 text-indigo-500" /> {contact.platform.email}
                </a>
                <a href={`tel:${contact.platform.phone}`} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:underline">
                  <Phone className="h-4 w-4 text-indigo-500" /> {contact.platform.phone}
                </a>
                {contact.platform.whatsappUrl && (
                  <a
                    href={contact.platform.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    <MessageCircle className="h-4 w-4 text-emerald-500" /> WhatsApp {contact.platform.whatsapp}
                  </a>
                )}
              </>
            ) : null}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-[11px] text-slate-400 flex flex-wrap gap-2">
              <Link href="/support" className="hover:underline">FAQs</Link>
              <span>·</span>
              <button type="button" onClick={() => openHelp("all")} className="font-bold text-indigo-600 hover:underline cursor-pointer">
                Step-by-step guides
              </button>
              {extraLinks}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">My tickets</p>
            {listQ.isLoading && <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />}
            {!listQ.isLoading && tickets.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
                <Inbox className="mx-auto mb-1 h-5 w-5" />
                No tickets yet.
              </div>
            )}
            {tickets.map((t) => (
              <TicketListItem key={t.id} ticket={t} active={t.id === selectedId} onClick={() => setSelectedId(t.id)} />
            ))}
          </div>
        </div>

        <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 min-h-[240px]">
          {!selectedId && (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-slate-500">
              <p>Pick a ticket to see replies, or send a new one.</p>
            </div>
          )}
          {selectedId && detailQ.isLoading && <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />}
          {selectedId && detailQ.data?.ticket && (
            <TicketThread
              ticket={detailQ.data.ticket}
              upload={uploadImage}
              onReply={async (body, imageUrls) => {
                const res = await supportApi.reply(selectedId, body, imageUrls);
                await refresh(res.ticket);
              }}
              onClose={async () => {
                const res = await supportApi.close(selectedId);
                await refresh(res.ticket);
                toast.success("Ticket closed.");
              }}
            />
          )}
        </div>
      </div>

      <ModalDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="New ticket"
        subtitle={isSchool ? `This goes to ${contact?.school?.name || "your school"}.` : "This goes to the StudentSpark team."}
      >
        <TicketForm
          upload={uploadImage}
          onSubmit={async (payload) => {
            const res = await supportApi.create(payload);
            toast.success(res.message || "Ticket sent.");
            setFormOpen(false);
            await refresh(res.ticket);
            setSelectedId(res.ticket.id);
          }}
        />
      </ModalDialog>
    </div>
  );
}
