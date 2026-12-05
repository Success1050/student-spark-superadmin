"use client";

import Link from "next/link";
import { supportApi } from "@/lib/api/support.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StaffTicketInbox, type StaffInboxApi } from "@/components/support/StaffTicketInbox";

const inboxApi: StaffInboxApi = {
  list: supportApi.schoolList,
  get: supportApi.schoolGet,
  reply: supportApi.schoolReply,
  setStatus: supportApi.schoolStatus,
  upload: async (file: File) => (await supportApi.uploadImage(file)).url,
};

/** Help requests from students, teachers, staff and parents of this school. */
export default function SchoolAdminSupportTicketsPage() {
  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Help desk"
        title="Support Tickets"
        subtitle="Help requests from students, teachers, staff and parents in your school."
        actions={
          <Link
            href="/school-admin/help"
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400"
          >
            Contact StudentSpark
          </Link>
        }
      />
      <StaffTicketInbox api={inboxApi} queryKey="school-admin-support" emptyText="No tickets with this status." />
    </div>
  );
}
