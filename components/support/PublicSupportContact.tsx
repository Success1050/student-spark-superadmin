"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { fetchPublicSupportContact, type PlatformSupportContact } from "@/lib/api/support.api";

/** StudentSpark support contact, read from the API (editable by the super admin). */
export function PublicSupportContact() {
  const [contact, setContact] = useState<PlatformSupportContact | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchPublicSupportContact().then((res) => {
      if (alive) setContact(res?.platform ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="rounded-2xl border border-indigo-100 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/10 p-4 space-y-2">
      <h2 className="text-sm font-bold">Contact us</h2>
      <p className="text-xs text-slate-600 dark:text-slate-300">
        Signed in? Open <b>Help &amp; Support</b> in your menu to send a ticket with screenshots. If you belong to a
        school, your school handles your help requests.{" "}
        <Link href="/login" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
          Sign in
        </Link>
      </p>
      {contact ? (
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
          <a href={`mailto:${contact.email}`} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:underline">
            <Mail className="h-4 w-4 text-indigo-500" />
            {contact.email}
          </a>
          <a href={`tel:${contact.phone}`} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:underline">
            <Phone className="h-4 w-4 text-indigo-500" />
            {contact.phone}
          </a>
          {contact.whatsappUrl && (
            <a
              href={contact.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:underline"
            >
              <MessageCircle className="h-4 w-4 text-emerald-500" />
              WhatsApp
            </a>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-400">Loading contact...</p>
      )}
    </div>
  );
}
