"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Save, Settings } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";

export default function SchoolAdminSettingsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const { data: dash, refetch } = useQuery({
    queryKey: ["web", "school-admin", "dashboard", schoolId],
    queryFn: () => schoolAdminPortalApi.dashboard(schoolId),
    enabled: Boolean(schoolId),
  });

  const [schoolName, setSchoolName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [requireLoginCode, setRequireLoginCode] = useState(false);
  const [savingLoginCode, setSavingLoginCode] = useState(false);

  useEffect(() => {
    if (!dash) return;
    setSchoolName(dash.schoolName || "");
    setRequireLoginCode(Boolean(dash.requireLoginCode));
  }, [dash]);

  /** Email code for students/teachers/parents on new devices (admins and bursars always). */
  const toggleLoginCode = async (next: boolean) => {
    setRequireLoginCode(next);
    setSavingLoginCode(true);
    try {
      await schoolAdminPortalApi.updateSettings(schoolId, { requireLoginCode: next });
      toast.success(next ? "Email codes on for new devices." : "Students and staff now sign in with ID and password.");
    } catch (err) {
      setRequireLoginCode(!next);
      toast.error(extractWebApiError(err));
    } finally {
      setSavingLoginCode(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Institution Profile & Security"
        title="School Settings & Master Secret"
        subtitle="Update official institution contact details, inspect custom terminology, or reveal your encrypted Master Secret key."
        schoolLogoUrl={dash?.schoolLogoUrl || dash?.logoUrl}
        schoolName={dash?.schoolName || user?.schoolName}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await schoolAdminPortalApi.updateSettings(schoolId, {
                name: schoolName.trim() || undefined,
                contactEmail: contactEmail.trim() || undefined,
                contactPhone: contactPhone.trim() || undefined,
              });
              toast.success("Institution profile updated!");
              await refetch();
            } catch (err) {
              toast.error(extractWebApiError(err));
            } finally {
              setSaving(false);
            }
          }}
          className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <Settings className="h-4 w-4 text-indigo-500" /> Institution Profile
          </h2>
          <div>
            <label className="font-bold">Official Institution Name</label>
            <input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">Contact Email</label>
            <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="admin@school.edu.ng" className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">Contact Phone</label>
            <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+234..." className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white cursor-pointer">
            <Save className="h-4 w-4" /> Save Changes
          </button>

          <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
            <h3 className="font-extrabold">Sign-in security</h3>
            <label className="mt-2 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-indigo-600"
                checked={requireLoginCode}
                disabled={savingLoginCode}
                onChange={(e) => void toggleLoginCode(e.target.checked)}
              />
              <span>
                <span className="font-bold">Email code for students, teachers &amp; parents</span>
                <span className="block text-slate-500 mt-0.5">
                  Off: they sign in with their login ID and password. On: they also enter an email code the first
                  time on a new device. Admins and bursars always confirm new devices with a code.
                </span>
              </span>
            </label>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-extrabold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-rose-500" /> Reveal Institutional Master Secret
          </h2>
          <p className="text-slate-500">
            Re-authenticate with your School Admin password to inspect your school&apos;s onboarding Master Secret Key.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Enter School Admin password"
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await schoolAdminPortalApi.revealSecret(schoolId, adminPassword);
                  setRevealedSecret(res.masterSecret || res.secret || res.schoolCode);
                  toast.success("Master secret unlocked");
                } catch (err) {
                  toast.error(extractWebApiError(err));
                }
              }}
              className="rounded-xl bg-slate-900 dark:bg-slate-800 px-4 py-2 font-bold text-white cursor-pointer"
            >
              Unlock
            </button>
          </div>
          {revealedSecret && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 font-mono font-bold text-emerald-700 dark:text-emerald-300">
              {revealedSecret}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
