"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { superAdminSupportApi, type PlatformSupportContact } from "@/lib/api/support.api";
import { extractApiError } from "@/lib/api/client";
import { inputClass } from "./SupportUi";

const KEY = ["superadmin", "support", "contact"];

/** Super admin: the email / phone / WhatsApp shown in the apps and where tickets are emailed. */
export function SupportContactCard() {
  const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => superAdminSupportApi.getContact() });
  if (isLoading || !data?.contact) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
      </div>
    );
  }
  const c = data.contact;
  return <ContactForm key={`${c.email}|${c.phone}|${c.whatsapp}`} initial={c} />;
}

function ContactForm({ initial }: { initial: PlatformSupportContact }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(initial.email);
  const [phone, setPhone] = useState(initial.phone);
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await superAdminSupportApi.saveContact({ email: email.trim(), phone: phone.trim(), whatsapp: whatsapp.trim() });
      queryClient.setQueryData(KEY, { success: true, contact: res.contact });
      toast.success(res.message || "Saved.");
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={save}
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
    >
      <div>
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">Support contact</h2>
        <p className="text-xs text-slate-500">
          Shown in the apps to independent users and school admins. New tickets are emailed to this address.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Email</span>
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Phone</span>
            <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234..." />
          </label>
        <label className="space-y-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">WhatsApp</span>
            <input className={inputClass} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+234..." />
          </label>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save contact
        </button>
        <span className="text-[11px] text-slate-400">Leave a field empty to use the default.</span>
      </div>
    </form>
  );
}
