"use client";

import React from "react";
import { LifeBuoy } from "lucide-react";
import { superAdminSupportApi } from "@/lib/api/support.api";
import { extractApiError } from "@/lib/api/client";
import { StaffTicketInbox, type StaffInboxApi } from "@/components/support/StaffTicketInbox";
import { SupportContactCard } from "@/components/support/SupportContactCard";

/** Axios errors -> plain Error with the server's message. */
function withMessage<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (err) {
      throw new Error(extractApiError(err));
    }
  };
}

const inboxApi: StaffInboxApi = {
  list: withMessage(superAdminSupportApi.list),
  get: withMessage(superAdminSupportApi.get),
  reply: withMessage(superAdminSupportApi.reply),
  setStatus: withMessage(superAdminSupportApi.setStatus),
  upload: withMessage(async (file: File) => (await superAdminSupportApi.uploadImage(file)).url),
};

export default function SuperAdminSupportPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <LifeBuoy className="h-7 w-7 text-indigo-500" />
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Support</h1>
          <p className="text-xs text-slate-500">
            Tickets from independent users, parents without a school and school admins. School users go to their school.
          </p>
        </div>
      </div>
      <SupportContactCard />
      <StaffTicketInbox api={inboxApi} queryKey="superadmin-support" showSchool emptyText="No tickets with this status." />
    </div>
  );
}
