"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Compass, Megaphone, Sparkles, XCircle } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";

const OPEN_ROLE_OPTIONS = [
  { key: "STUDENT", label: "Students (Admissions)" },
  { key: "TEACHER", label: "Teachers / Educators" },
  { key: "CLEANER", label: "Cleaners / Sanitation" },
  { key: "NON_TEACHING", label: "Non-Teaching / Support Staff" },
] as const;

export default function SchoolAdminBroadcastsPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [tab, setTab] = useState<"BROADCASTS" | "APPLICATIONS" | "ADS" | "DIRECTORY">("BROADCASTS");

  const [adHeadline, setAdHeadline] = useState("");
  const [adSubheadline, setAdSubheadline] = useState("");
  const [adDesc, setAdDesc] = useState("");

  const [tagline, setTagline] = useState("");
  const [aboutDesc, setAboutDesc] = useState("");
  const [admissionsOpen, setAdmissionsOpen] = useState(false);
  const [admissionsOpenRoles, setAdmissionsOpenRoles] = useState<string[]>(["STUDENT"]);
  const [admissionsHiringNote, setAdmissionsHiringNote] = useState("");
  const [admissionsSessionLabel, setAdmissionsSessionLabel] = useState("");
  const [admissionsRequirements, setAdmissionsRequirements] = useState("");
  const [tuitionLabel, setTuitionLabel] = useState("");
  const [savingDir, setSavingDir] = useState(false);

  const { data: broadcastsRes } = useQuery({
    queryKey: ["web", "school-admin", "broadcasts"],
    queryFn: () => schoolAdminPortalApi.adminBroadcasts(),
    enabled: Boolean(schoolId),
  });

  const { data: appsRes, refetch: refetchApps } = useQuery({
    queryKey: ["web", "school-admin", "applications"],
    queryFn: () => schoolAdminPortalApi.schoolApplications(),
    enabled: Boolean(schoolId) && tab === "APPLICATIONS",
  });

  const { data: adsRes, refetch: refetchAds } = useQuery({
    queryKey: ["web", "school-admin", "ads"],
    queryFn: () => schoolAdminPortalApi.myAds(),
    enabled: Boolean(schoolId) && tab === "ADS",
  });

  const { data: dirProfileRes, refetch: refetchDirProfile } = useQuery({
    queryKey: ["web", "school-admin", "dir-profile", schoolId],
    queryFn: () => schoolAdminPortalApi.schoolDirectoryProfile(schoolId),
    enabled: Boolean(schoolId) && tab === "DIRECTORY",
  });

  useEffect(() => {
    const sch = dirProfileRes?.school;
    if (!sch) return;
    setAdmissionsOpen(Boolean(sch.admissionsOpen));
    setAdmissionsOpenRoles(
      Array.isArray(sch.admissionsOpenRoles) && sch.admissionsOpenRoles.length > 0
        ? sch.admissionsOpenRoles
        : ["STUDENT"],
    );
    setAdmissionsHiringNote(sch.admissionsHiringNote || "");
    setAdmissionsSessionLabel(sch.admissionsSessionLabel || "");
    setAdmissionsRequirements(sch.admissionsRequirements || "");
    setTagline(sch.tagline || "");
    setAboutDesc(sch.aboutDescription || "");
    setTuitionLabel(sch.tuitionRangeLabel || "");
  }, [dirProfileRes?.school]);

  const toggleOpenRole = (roleKey: string) => {
    setAdmissionsOpenRoles((prev) => {
      if (prev.includes(roleKey)) {
        const next = prev.filter((r) => r !== roleKey);
        return next.length > 0 ? next : prev;
      }
      return [...prev, roleKey];
    });
  };

  const broadcasts = broadcastsRes?.broadcasts || [];
  const applications = appsRes?.applications || appsRes?.items || [];
  const ads = adsRes?.ads || adsRes?.items || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Communications, Admissions & Growth"
        title="HQ Broadcasts, Admissions & Directory"
        subtitle="Inspect platform broadcasts, review incoming student/staff applications, publish your directory admissions toggle, and launch enrollment ads."
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: "BROADCASTS" as const, label: "HQ Broadcasts", icon: Megaphone },
          { id: "APPLICATIONS" as const, label: "Admissions Review", icon: CheckCircle2 },
          { id: "ADS" as const, label: "Enrollment Ads", icon: Sparkles },
          { id: "DIRECTORY" as const, label: "Public Directory & Admissions Toggle", icon: Compass },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id ? "bg-indigo-600 text-white" : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === "BROADCASTS" && (
        <div className="space-y-3 text-xs">
          {broadcasts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-slate-400">
              No platform advisories sent yet.
            </div>
          ) : (
            broadcasts.map((b: any) => (
              <div key={b.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-2 shadow-xs">
                <div className="flex items-center justify-between">
                  <StatusBadge status={b.priority || "NORMAL"} variant={b.priority === "URGENT" ? "rose" : "indigo"} />
                  <span className="text-[11px] text-slate-400">{b.createdAt ? new Date(b.createdAt).toLocaleString() : ""}</span>
                </div>
                <h3 className="text-sm font-extrabold">{b.title || b.subject}</h3>
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{b.body || b.message}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "APPLICATIONS" && (
        <div className="space-y-3 text-xs">
          {applications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-slate-400">
              No incoming admission or intake applications right now.
            </div>
          ) : (
            applications.map((app: any) => (
              <div key={app.id} className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                      {app.applicationNumber}
                    </span>
                    <StatusBadge status={app.applicantRole || "STUDENT"} variant="indigo" />
                    <StatusBadge
                      status={app.status || "SUBMITTED"}
                      variant={app.status === "ACCEPTED" ? "emerald" : app.status === "REJECTED" ? "rose" : "amber"}
                    />
                  </div>
                  <p className="font-bold text-sm">
                    {app.applicantFullName || app.applicantName || app.studentName}
                  </p>
                  <p className="text-slate-500">
                    Target: <strong>{app.applyingForClassOrLevel || app.desiredClass || app.programName}</strong> ·{" "}
                    {app.applicantEmail || app.guardianEmail || app.email} · {app.applicantPhone || "—"}
                  </p>
                  {app.subjectsOrSpecialty && (
                    <p className="text-slate-600 dark:text-slate-300">
                      Subjects / Specialty: <strong>{app.subjectsOrSpecialty}</strong>
                      {app.qualificationOrExperience ? ` · Qual: ${app.qualificationOrExperience}` : ""}
                      {app.yearsOfExperience ? ` · Exp: ${app.yearsOfExperience}` : ""}
                    </p>
                  )}
                  {app.homeAddress && (
                    <p className="text-slate-600 dark:text-slate-300">
                      Address: {app.homeAddress}
                      {app.guarantorName ? ` · Guarantor: ${app.guarantorName} (${app.guarantorPhone || ""})` : ""}
                    </p>
                  )}
                  {app.statementOfInterest && (
                    <p className="text-slate-500 italic">&ldquo;{app.statementOfInterest}&rdquo;</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await schoolAdminPortalApi.reviewApplication(app.id, { status: "ACCEPTED" });
                      toast.success("Application accepted!");
                      await refetchApps();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await schoolAdminPortalApi.reviewApplication(app.id, { status: "REJECTED" });
                      toast.info("Application declined");
                      await refetchApps();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "ADS" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await schoolAdminPortalApi.createAd({
                  headline: adHeadline.trim(),
                  subheadline: adSubheadline.trim() || undefined,
                  description: adDesc.trim(),
                });
                setAdHeadline("");
                setAdSubheadline("");
                setAdDesc("");
                toast.success("Enrollment ad launched!");
                await refetchAds();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 self-start"
          >
            <h2 className="text-sm font-extrabold">Launch School Ad Campaign</h2>
            <input required value={adHeadline} onChange={(e) => setAdHeadline(e.target.value)} placeholder="Headline (e.g. Admissions Open 2026/2027)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input value={adSubheadline} onChange={(e) => setAdSubheadline(e.target.value)} placeholder="Subheadline (e.g. STEM Excellence)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <textarea required rows={3} value={adDesc} onChange={(e) => setAdDesc(e.target.value)} placeholder="Describe why families should enroll..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
            <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">Launch Campaign</button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {ads.map((ad: any) => (
              <div key={ad.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm">{ad.headline}</p>
                  <p className="text-slate-500">{ad.impressions ?? ad.impressionsCount ?? 0} views · {ad.clicks ?? ad.clicksCount ?? 0} clicks</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await schoolAdminPortalApi.deleteAd(ad.id);
                    await refetchAds();
                  }}
                  className="text-rose-500 font-bold cursor-pointer"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "DIRECTORY" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSavingDir(true);
            try {
              await schoolAdminPortalApi.updateDirectoryProfile({
                admissionsOpen,
                admissionsOpenRoles,
                admissionsHiringNote: admissionsHiringNote.trim() || undefined,
                admissionsSessionLabel: admissionsSessionLabel.trim() || undefined,
                admissionsRequirements: admissionsRequirements.trim() || undefined,
                tagline: tagline.trim() || undefined,
                aboutDescription: aboutDesc.trim() || undefined,
                tuitionRangeLabel: tuitionLabel.trim() || undefined,
              });
              toast.success("Public directory & admissions settings saved!");
              await refetchDirProfile();
            } catch (err) {
              toast.error(extractWebApiError(err));
            } finally {
              setSavingDir(false);
            }
          }}
          className="max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold">Public School Directory &amp; Intake Toggle</h2>
              <p className="text-[11px] text-slate-500">
                Separate from the Job Vacancies board. Toggle this on to appear in the independent Schools Directory and choose which applicant roles your school is accepting.
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                admissionsOpen
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-200 dark:bg-slate-800 text-slate-500"
              }`}
            >
              {admissionsOpen ? "OPEN FOR APPLICATIONS" : "CLOSED"}
            </span>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={admissionsOpen}
              onChange={(e) => setAdmissionsOpen(e.target.checked)}
            />
            Publish School on Directory &amp; Accept Applications Online
          </label>

          <div className="space-y-2">
            <label className="block font-bold text-slate-600 dark:text-slate-300">
              Categories / Roles Accepting Applications *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {OPEN_ROLE_OPTIONS.map((opt) => {
                const checked = admissionsOpenRoles.includes(opt.key);
                return (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-semibold cursor-pointer transition ${
                      checked
                        ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOpenRole(opt.key)}
                    />
                    {opt.label}
                  </label>
                );
              })}
            </div>
          </div>

          <input
            value={admissionsHiringNote}
            onChange={(e) => setAdmissionsHiringNote(e.target.value)}
            placeholder="Open roles & intake details (e.g. Accepting JSS 1–SS 2 students, Math/English teachers & 2 cleaners)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={admissionsSessionLabel}
              onChange={(e) => setAdmissionsSessionLabel(e.target.value)}
              placeholder="Session Label (e.g. 2026/2027 Intake)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={tuitionLabel}
              onChange={(e) => setTuitionLabel(e.target.value)}
              placeholder="Tuition range (e.g. ₦120,000 - ₦250,000 / term)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>

          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Short school tagline"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <input
            value={admissionsRequirements}
            onChange={(e) => setAdmissionsRequirements(e.target.value)}
            placeholder="Requirements (e.g. Birth certificate, TRCN/B.Sc Ed for teachers, valid guarantor for support staff)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <textarea
            rows={3}
            value={aboutDesc}
            onChange={(e) => setAboutDesc(e.target.value)}
            placeholder="About your school..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />

          <button
            type="submit"
            disabled={savingDir}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {savingDir ? "Saving..." : "Save Directory & Admissions Settings"}
          </button>
        </form>
      )}
    </div>
  );
}
