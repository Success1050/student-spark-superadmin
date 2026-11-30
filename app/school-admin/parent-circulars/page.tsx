"use client";

/* eslint-disable @next/next/no-img-element */
import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  Eye,
  ExternalLink,
  GraduationCap,
  KeyRound,
  Loader2,
  Megaphone,
  MessageCircle,
  MousePointerClick,
  Pin,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { UserAvatar } from "@/components/ui/Avatars";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";

type AdminHubTab = "PARENTS" | "CIRCULARS" | "ADS" | "ADMISSIONS";

interface ProvisionedCredential {
  parentName: string;
  email: string;
  loginId: string;
  temporaryPassword: string | null;
  schoolCode?: string | null;
}

function escapeHtml(raw?: string | null): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected image file."));
    reader.readAsDataURL(file);
  });
}

export default function SchoolAdminParentCircularsPage() {
  const searchParams = useSearchParams();
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const paramTab = (searchParams.get("tab") || "").toUpperCase();
  const initialTab: AdminHubTab =
    paramTab === "CIRCULARS" || paramTab === "ADS" || paramTab === "ADMISSIONS"
      ? paramTab
      : "PARENTS";

  const [tab, setTab] = useState<AdminHubTab>(initialTab);

  // 1. PARENTS STATE
  const [parentSearch, setParentSearch] = useState("");
  const [defaultParentPassword, setDefaultParentPassword] = useState("Parent@2026");
  const [autoProvisioning, setAutoProvisioning] = useState(false);
  const [provisioningManual, setProvisioningManual] = useState(false);
  const [resettingParentId, setResettingParentId] = useState<string | null>(null);
  const [provisionedCredsList, setProvisionedCredsList] = useState<ProvisionedCredential[]>([]);

  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [pName, setPName] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pPhone, setPPhone] = useState("");
  const [pPassword, setPPassword] = useState("Parent@2026");
  const [pRel, setPRel] = useState("Parent / Guardian");
  const [pStudentId, setPStudentId] = useState("");

  // 2. CIRCULARS STATE
  const [circularModalOpen, setCircularModalOpen] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cBody, setCBody] = useState("");
  const [cCategory, setCCategory] = useState("GENERAL");
  const [cAudience, setCAudience] = useState<
    "ALL_PARENTS_AND_STUDENTS" | "PARENTS_ONLY" | "STUDENTS_ONLY" | "STAFF_ONLY"
  >("ALL_PARENTS_AND_STUDENTS");
  const [cPinned, setCPinned] = useState(false);
  const [publishingCircular, setPublishingCircular] = useState(false);
  const [offlineQueueModal, setOfflineQueueModal] = useState<any[] | null>(null);

  // 3. SCHOOL ADS STATE
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adHeadline, setAdHeadline] = useState("");
  const [adSubheadline, setAdSubheadline] = useState("");
  const [adDesc, setAdDesc] = useState("");
  const [adBanner, setAdBanner] = useState("");
  const [adBannerBase64, setAdBannerBase64] = useState("");
  const [adBannerPreviewUri, setAdBannerPreviewUri] = useState("");
  const [adBannerSourceLabel, setAdBannerSourceLabel] = useState("");
  const [adTags, setAdTags] = useState("Admissions Open, STEM Labs, Scholarship");
  const [generatingAdBanner, setGeneratingAdBanner] = useState(false);
  const [creatingAd, setCreatingAd] = useState(false);

  // 4. ADMISSIONS & DIRECTORY PROFILE STATE
  const [admissionsOpenFlag, setAdmissionsOpenFlag] = useState(false);
  const [dirTagline, setDirTagline] = useState("");
  const [dirAbout, setDirAbout] = useState("");
  const [dirBanner, setDirBanner] = useState("");
  const [dirGallery, setDirGallery] = useState("");
  const [dirTuition, setDirTuition] = useState("");
  const [dirSessionLabel, setDirSessionLabel] = useState("");
  const [dirRequirements, setDirRequirements] = useState("");
  const [savingDirProfile, setSavingDirProfile] = useState(false);
  const [appStatusFilter, setAppStatusFilter] = useState("ALL");

  // QUERIES
  const { data: parentsRes, isLoading: parentsLoading, refetch: refetchParents } = useQuery({
    queryKey: ["web", "school-admin", "parents", parentSearch],
    queryFn: () => schoolAdminPortalApi.schoolParents(parentSearch.trim() || undefined),
    enabled: Boolean(schoolId) && tab === "PARENTS",
  });

  const { data: circularsRes, isLoading: circularsLoading, refetch: refetchCirculars } = useQuery({
    queryKey: ["web", "school-admin", "circulars"],
    queryFn: () => schoolAdminPortalApi.circulars(),
    enabled: Boolean(schoolId) && tab === "CIRCULARS",
  });

  const { data: adsRes, isLoading: adsLoading, refetch: refetchAds } = useQuery({
    queryKey: ["web", "school-admin", "my-ads"],
    queryFn: () => schoolAdminPortalApi.myAds(),
    enabled: Boolean(schoolId) && tab === "ADS",
  });

  const { data: dirProfileRes, refetch: refetchDirProfile } = useQuery({
    queryKey: ["web", "school-admin", "directory-profile", schoolId],
    queryFn: () => schoolAdminPortalApi.schoolDirectoryProfile(schoolId),
    enabled: Boolean(schoolId) && tab === "ADMISSIONS",
  });

  const { data: appsRes, isLoading: appsLoading, refetch: refetchApps } = useQuery({
    queryKey: ["web", "school-admin", "applications", appStatusFilter],
    queryFn: () => schoolAdminPortalApi.schoolApplications(appStatusFilter),
    enabled: Boolean(schoolId) && tab === "ADMISSIONS",
  });

  useEffect(() => {
    const s = dirProfileRes?.school;
    if (s) {
      setAdmissionsOpenFlag(Boolean(s.admissionsOpen));
      setDirTagline(s.tagline || "");
      setDirAbout(s.aboutDescription || "");
      setDirBanner(s.bannerUrl || "");
      setDirGallery((s.galleryImages || []).join(", "));
      setDirTuition(s.tuitionRangeLabel || "");
      setDirSessionLabel(s.admissionsSessionLabel || "");
      setDirRequirements(s.admissionsRequirements || "");
    }
  }, [dirProfileRes?.school]);

  const links: any[] = parentsRes?.links || [];
  const unlinkedGuardians: any[] = parentsRes?.unlinkedRosterGuardians || [];
  const circulars: any[] = circularsRes?.circulars || circularsRes?.items || [];
  const ads: any[] = adsRes?.ads || [];
  const applications: any[] = appsRes?.applications || [];

  // HANDLERS
  const handleAutoProvisionFromRoster = async () => {
    if (autoProvisioning) return;
    const chosenPwd = defaultParentPassword.trim() || "Parent@2026";
    setAutoProvisioning(true);
    try {
      const res = await schoolAdminPortalApi.autoProvisionParents({
        defaultPassword: chosenPwd,
      });
      if (res.credentials?.length) {
        setProvisionedCredsList(
          res.credentials.map((c: any) => ({
            parentName: c.parentName,
            email: c.email,
            loginId: c.loginId,
            temporaryPassword: c.temporaryPassword || chosenPwd,
            schoolCode: c.schoolCode,
          })),
        );
      }
      toast.success(res.message || "Roster sync complete!");
      await refetchParents();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setAutoProvisioning(false);
    }
  };

  const handleProvisionParent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !pEmail.trim() || !pStudentId.trim()) {
      toast.error("Parent name, email, and student ID are required.");
      return;
    }
    const chosenPwd = pPassword.trim() || defaultParentPassword.trim() || "Parent@2026";
    setProvisioningManual(true);
    try {
      const res = await schoolAdminPortalApi.provisionParent({
        parentFullName: pName.trim(),
        parentEmail: pEmail.trim(),
        parentPhone: pPhone.trim() || undefined,
        relationship: pRel.trim() || "Parent / Guardian",
        studentIds: [pStudentId.trim()],
        password: chosenPwd,
        resetExistingPassword: true,
      });
      setProvisionModalOpen(false);
      setProvisionedCredsList([
        {
          parentName: res.parent?.fullName || pName.trim(),
          email: res.parent?.email || pEmail.trim(),
          loginId: res.parent?.loginId || "",
          temporaryPassword: res.parent?.temporaryPassword || chosenPwd,
          schoolCode: res.parent?.schoolCode,
        },
      ]);
      toast.success("Parent portal account provisioned & linked!");
      await refetchParents();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setProvisioningManual(false);
    }
  };

  const handleResetParentPassword = async (parentId: string, parentName?: string, parentEmail?: string) => {
    const chosenPwd = defaultParentPassword.trim() || "Parent@2026";
    setResettingParentId(parentId);
    try {
      const res = await schoolAdminPortalApi.resetParentPassword(parentId, { password: chosenPwd });
      setProvisionedCredsList([
        {
          parentName: res.parent?.fullName || parentName || parentEmail || "Parent",
          email: res.parent?.email || parentEmail || "",
          loginId: res.parent?.loginId || "",
          temporaryPassword: res.parent?.temporaryPassword || chosenPwd,
          schoolCode: res.parent?.schoolCode,
        },
      ]);
      toast.success(`Password set to ${res.parent?.temporaryPassword || chosenPwd}`);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setResettingParentId(null);
    }
  };

  const handlePublishCircular = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim() || !cBody.trim() || publishingCircular) return;
    setPublishingCircular(true);
    try {
      const res = await schoolAdminPortalApi.createCircular({
        title: cTitle.trim(),
        body: cBody.trim(),
        category: cCategory,
        targetAudience: cAudience,
        isPinned: cPinned,
        channels: ["IN_APP", "PUSH", "EMAIL", "WHATSAPP_SMS", "PRINTABLE"],
      });
      setCircularModalOpen(false);
      setCTitle("");
      setCBody("");
      setCPinned(false);
      toast.success(res.message || "Official circular dispatched!");
      if (Array.isArray(res.smsWhatsappQueue) && res.smsWhatsappQueue.length > 0) {
        setOfflineQueueModal(res.smsWhatsappQueue);
      }
      await refetchCirculars();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setPublishingCircular(false);
    }
  };

  const handlePrintCircular = (c: any) => {
    const win = window.open("", "_blank", "width=820,height=920");
    if (!win) {
      toast.error("Please allow popups to print the official circular.");
      return;
    }
    const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(c.referenceNo || "Official Circular")}</title>
    <style>
      @page { size: A4 portrait; margin: 16mm; }
      body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 24px; }
      .header { text-align: center; border-bottom: 2px solid #1e293b; padding-bottom: 14px; margin-bottom: 20px; }
      .header h1 { margin: 0; font-size: 21px; text-transform: uppercase; letter-spacing: 0.4px; }
      .meta { margin: 5px 0; font-size: 12px; color: #475569; }
      .ref { margin: 6px 0 0 0; font-family: monospace; font-size: 12px; font-weight: bold; color: #4f46e5; }
      h2 { font-size: 17px; text-decoration: underline; margin-bottom: 14px; }
      .body { font-size: 14px; line-height: 1.7; white-space: pre-line; color: #1e293b; }
      .footer { margin-top: 48px; border-top: 1px dashed #94a3b8; padding-top: 14px; display: flex; justify-content: space-between; font-size: 12px; color: #475569; }
    </style>
  </head>
  <body>
    <div class="header">
      <h1>${escapeHtml(c.school?.name || user?.schoolName || "Official Institution Circular")}</h1>
      <p class="meta">${escapeHtml(c.school?.address || "")}${c.school?.contactPhone ? ` · ${escapeHtml(c.school.contactPhone)}` : ""}${c.school?.contactEmail ? ` · ${escapeHtml(c.school.contactEmail)}` : ""}</p>
      <p class="ref">REF: ${escapeHtml(c.referenceNo || "CIRCULAR")} · DATE: ${escapeHtml(formatDate(c.publishedAt || c.createdAt))}</p>
    </div>
    <h2>${escapeHtml(c.title)}</h2>
    <div class="body">${escapeHtml(c.body)}</div>
    <div class="footer">
      <div><strong>Signed:</strong> ${escapeHtml(c.author?.fullName || "School Administration")}</div>
      <div><strong>Audience:</strong> ${escapeHtml(c.targetAudience || "ALL")}</div>
    </div>
    <script>window.onload = () => { window.print(); };</script>
  </body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleUploadAdImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUri = await fileToDataUrl(file);
      setAdBannerBase64(dataUri);
      setAdBanner("");
      setAdBannerPreviewUri(dataUri);
      setAdBannerSourceLabel("Uploaded from Device");
    } catch (err: any) {
      toast.error(err?.message || "Could not read selected image.");
    }
  };

  const handleGenerateAdBannerWithAi = async () => {
    if (!adHeadline.trim() && !adDesc.trim()) {
      toast.error("Enter an Ad Headline or Description first so AI can design your banner.");
      return;
    }
    setGeneratingAdBanner(true);
    try {
      const res = await schoolAdminPortalApi.generateAdBanner({
        headline: adHeadline.trim(),
        subheadline: adSubheadline.trim(),
        description: adDesc.trim(),
      });
      setAdBanner(res.bannerImageUrl || "");
      setAdBannerBase64("");
      setAdBannerPreviewUri(res.bannerImageUrl || "");
      setAdBannerSourceLabel("AI Generated Banner");
      if (!adHeadline.trim() && res.suggestedHeadline) setAdHeadline(res.suggestedHeadline);
      if (!adSubheadline.trim() && res.suggestedSubheadline) setAdSubheadline(res.suggestedSubheadline);
      if (!adDesc.trim() && res.suggestedDescription) setAdDesc(res.suggestedDescription);
      toast.success("AI promotional banner ready!");
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setGeneratingAdBanner(false);
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adHeadline.trim() || !adDesc.trim() || creatingAd) return;
    setCreatingAd(true);
    try {
      const res = await schoolAdminPortalApi.createAd({
        headline: adHeadline.trim(),
        subheadline: adSubheadline.trim() || undefined,
        description: adDesc.trim(),
        bannerImageUrl: adBanner.trim() || undefined,
        bannerImageBase64: adBannerBase64 || undefined,
        highlightTags: adTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setAdModalOpen(false);
      setAdHeadline("");
      setAdSubheadline("");
      setAdDesc("");
      setAdBanner("");
      setAdBannerBase64("");
      setAdBannerPreviewUri("");
      setAdBannerSourceLabel("");
      toast.success(res.message || "Ad campaign published!");
      await refetchAds();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setCreatingAd(false);
    }
  };

  const handleUploadDirectoryBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUri = await fileToDataUrl(file);
      setDirBanner(dataUri);
    } catch (err: any) {
      toast.error(err?.message || "Could not read selected image.");
    }
  };

  const handleSaveDirectoryProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDirProfile) return;
    setSavingDirProfile(true);
    try {
      const res = await schoolAdminPortalApi.updateDirectoryProfile({
        admissionsOpen: admissionsOpenFlag,
        tagline: dirTagline.trim(),
        aboutDescription: dirAbout.trim(),
        bannerUrl: dirBanner.trim() || null,
        galleryImages: dirGallery
          .split(",")
          .map((u) => u.trim())
          .filter(Boolean),
        tuitionRangeLabel: dirTuition.trim(),
        admissionsSessionLabel: dirSessionLabel.trim(),
        admissionsRequirements: dirRequirements.trim(),
      });
      toast.success(res.message || "Public directory profile saved!");
      await refetchDirProfile();
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSavingDirProfile(false);
    }
  };

  const handleReviewApplication = async (
    appId: string,
    status: "ACCEPTED" | "REJECTED" | "UNDER_REVIEW",
    applicantName: string,
  ) => {
    const defaultNote =
      status === "ACCEPTED"
        ? "Congratulations! You have been offered provisional admission. Please check your email for registration instructions."
        : status === "REJECTED"
          ? "Thank you for applying. Unfortunately we are unable to offer admission for this session."
          : "Your application is currently being reviewed by the Admissions Committee.";

    try {
      const res = await schoolAdminPortalApi.reviewApplication(appId, {
        status,
        adminDecisionNotes: defaultNote,
      });
      toast.success(res.message || `${applicantName} marked as ${status}.`);
      await refetchApps();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Guardian Portal Linking, Offline Circulars & Admissions"
        title="Parents, Circulars, Ads & Admissions"
        subtitle="Manage parent accounts & temporary passwords, dispatch multi-channel printable circulars, promote admissions to independent learners, and review applications."
      />

      {/* 4-Tab Bar */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs">
        {(
          [
            { key: "PARENTS", label: `Parents (${links.length})`, icon: Users },
            { key: "CIRCULARS", label: `Circulars (${circulars.length})`, icon: Megaphone },
            { key: "ADS", label: `School Ads (${ads.length})`, icon: Sparkles },
            { key: "ADMISSIONS", label: `Admissions (${applications.length})`, icon: GraduationCap },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PARENTS & GUARDIAN LINKING */}
      {tab === "PARENTS" && (
        <div className="space-y-5 text-xs">
          {/* Auto-Provision & Parent Password Settings */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-extrabold">Auto-Provision & Parent Password Settings</h2>
            <p className="text-slate-500">
              Set the default temporary password assigned when provisioning or resetting parent accounts (parents can sign in under the &ldquo;Parent&rdquo; tab on the login screen):
            </p>
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                value={defaultParentPassword}
                onChange={(e) => setDefaultParentPassword(e.target.value)}
                placeholder="Default Temp Password (e.g. Parent@2026)"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 font-mono font-bold"
              />
              <button
                type="button"
                disabled={autoProvisioning}
                onClick={handleAutoProvisionFromRoster}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {autoProvisioning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                {autoProvisioning ? "Provisioning..." : "1-Tap Auto-Provision from Roster"}
              </button>
            </div>
          </div>

          {/* Issued Credentials Notification Card */}
          {provisionedCredsList.length > 0 && (
            <div className="rounded-2xl border border-emerald-400/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Issued Parent Portal Credentials ({provisionedCredsList.length})
                </p>
                <button
                  type="button"
                  onClick={() => setProvisionedCredsList([])}
                  className="text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="divide-y divide-emerald-200 dark:divide-emerald-800/60">
                {provisionedCredsList.map((cred, idx) => {
                  const pwd = cred.temporaryPassword || defaultParentPassword || "Parent@2026";
                  return (
                    <div key={`${cred.email}-${idx}`} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {cred.parentName} · {cred.email}
                        </p>
                        <p className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                          ID: {cred.loginId || "—"} · Password: {pwd}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(
                            `Parent Portal Login (Select "Parent" tab on Sign In)\nEmail: ${cred.email}\nParent ID: ${cred.loginId}\nPassword: ${pwd}`,
                          );
                          toast.success(`Copied login credentials for ${cred.email}!`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white cursor-pointer self-start sm:self-center"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Login Slip
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search */}
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={parentSearch}
              onChange={(e) => setParentSearch(e.target.value)}
              placeholder="Search parent name, email, phone, or ward..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Unlinked Roster Guardians */}
            {unlinkedGuardians.length > 0 && (
              <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 self-start">
                <h3 className="text-sm font-extrabold">
                  Unlinked Roster Guardians ({unlinkedGuardians.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unlinkedGuardians.slice(0, 20).map((ug: any) => (
                    <div key={ug.studentId} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          name={ug.guardianName || `Guardian of ${ug.studentName}`}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-bold truncate">
                            {ug.guardianName || `Guardian of ${ug.studentName}`}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            Child: {ug.studentName} ({ug.classOrLevel}) ·{" "}
                            {ug.guardianEmail || ug.guardianPhone || "No contact"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPName(ug.guardianName || `Parent of ${ug.studentName || ""}`);
                          setPEmail(ug.guardianEmail || "");
                          setPPhone(ug.guardianPhone || "");
                          setPPassword(defaultParentPassword || "Parent@2026");
                          setPRel(ug.guardianRelationship || "Parent / Guardian");
                          setPStudentId(ug.studentId);
                          setProvisionModalOpen(true);
                        }}
                        className="shrink-0 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                      >
                        Link Account
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Linked Parent Accounts */}
            <div
              className={`${
                unlinkedGuardians.length > 0 ? "lg:col-span-7" : "lg:col-span-12"
              } rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3`}
            >
              <h3 className="text-sm font-extrabold">
                Linked Parent / Guardian Accounts ({links.length})
              </h3>
              {parentsLoading ? (
                <p className="text-slate-500 py-4">Loading parent accounts...</p>
              ) : links.length === 0 ? (
                <p className="text-slate-500 py-4">
                  No parent accounts linked yet. Click &ldquo;1-Tap Auto-Provision from Roster&rdquo; above or link from Unlinked Roster Guardians.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {links.map((lk: any) => (
                    <div key={lk.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          avatarUrl={lk.parent?.avatarUrl}
                          name={lk.parent?.fullName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">
                            {lk.parent?.fullName} ({lk.relationship})
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {lk.parent?.email} · ID:{" "}
                            <span className="font-mono">{lk.parent?.loginId || "—"}</span>
                          </p>
                          <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                            Child: {lk.student?.fullName} (
                            {lk.student?.studentProfile?.matricOrAdmissionNo || "—"})
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {lk.parent?.id && (
                          <button
                            type="button"
                            disabled={resettingParentId === lk.parent.id}
                            onClick={() =>
                              handleResetParentPassword(
                                lk.parent.id,
                                lk.parent.fullName,
                                lk.parent.email,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-300 cursor-pointer disabled:opacity-60"
                          >
                            {resettingParentId === lk.parent.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <KeyRound className="h-3.5 w-3.5" />
                            )}
                            Set Pwd
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await schoolAdminPortalApi.unlinkParentChild(lk.id);
                              toast.success("Parent link removed.");
                              await refetchParents();
                            } catch (err) {
                              toast.error(extractWebApiError(err));
                            }
                          }}
                          className="rounded-lg p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Unlink parent"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-CHANNEL CIRCULARS & OFFLINE PARENTS */}
      {tab === "CIRCULARS" && (
        <div className="space-y-4 text-xs">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setCircularModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Compose Multi-Channel Parent Circular
            </button>
          </div>

          {circularsLoading ? (
            <p className="text-slate-500">Loading circulars...</p>
          ) : circulars.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-slate-500">
              No school circulars published yet. Click above to dispatch an official multi-channel notice.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {circulars.map((c: any) => (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                        {c.referenceNo || "CIRCULAR"} · {c.category || "GENERAL"}
                      </span>
                      {c.isPinned && (
                        <StatusBadge status="Pinned" variant="amber" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await schoolAdminPortalApi.deleteCircular(c.id);
                          toast.success("Circular deleted");
                          await refetchCirculars();
                        } catch (err) {
                          toast.error(extractWebApiError(err));
                        }
                      }}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Delete circular"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <h3 className="text-sm font-extrabold">{c.title}</h3>
                  <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {c.body}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Reach: {c.recipientCount ?? 0} recipients · {c.emailSentCount ?? 0} emails ·{" "}
                    {formatDate(c.publishedAt || c.createdAt)}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePrintCircular(c)}
                      className="inline-flex flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print Official Circular
                    </button>

                    {Array.isArray(c.smsWhatsappQueueJson) &&
                      c.smsWhatsappQueueJson.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOfflineQueueModal(c.smsWhatsappQueueJson)}
                          className="inline-flex flex-1 min-w-[160px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp/SMS Parents ({c.smsWhatsappQueueJson.length})
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INDEPENDENT-ONLY SCHOOL ADS */}
      {tab === "ADS" && (
        <div className="space-y-5 text-xs">
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                Independent-Portal Exclusive Ad Targeting
              </h2>
              <p className="text-slate-600 dark:text-slate-300 max-w-2xl">
                Your school&rsquo;s promotional banners are displayed strictly to Independent learners and prospective applicants—never inside other institutions&rsquo; campus portals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAdModalOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Launch School Ad Campaign
            </button>
          </div>

          {adsLoading ? (
            <p className="text-slate-500">Loading campaigns...</p>
          ) : ads.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-slate-500">
              No school ad campaigns launched yet. Click &ldquo;Launch School Ad Campaign&rdquo; to promote admissions.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {ads.map((ad: any) => (
                <div
                  key={ad.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3"
                >
                  {ad.bannerImageUrl && (
                    <img
                      src={ad.bannerImageUrl}
                      alt={ad.headline}
                      className="h-40 w-full rounded-xl object-cover bg-slate-100 dark:bg-slate-800"
                    />
                  )}
                  <div className="flex items-center justify-between">
                    <StatusBadge
                      status={ad.status}
                      variant={ad.status === "ACTIVE" ? "emerald" : "amber"}
                    />
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await schoolAdminPortalApi.updateAd(ad.id, {
                              status: ad.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                            });
                            await refetchAds();
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          }
                        }}
                        className="font-bold text-indigo-600 hover:underline cursor-pointer"
                      >
                        {ad.status === "ACTIVE" ? "Pause" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await schoolAdminPortalApi.deleteAd(ad.id);
                            toast.success("Ad campaign deleted");
                            await refetchAds();
                          } catch (err) {
                            toast.error(extractWebApiError(err));
                          }
                        }}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <h3 className="text-sm font-extrabold">{ad.headline}</h3>
                  {ad.subheadline && (
                    <p className="font-semibold text-slate-500">{ad.subheadline}</p>
                  )}
                  <p className="text-slate-600 dark:text-slate-300">{ad.description}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" /> {ad.impressionsCount ?? 0} views
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MousePointerClick className="h-3.5 w-3.5" /> {ad.clicksCount ?? 0} clicks
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <GraduationCap className="h-3.5 w-3.5" /> {ad.applicationsCount ?? 0} conversions
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ADMISSIONS DIRECTORY PROFILE & APPLICATIONS */}
      {tab === "ADMISSIONS" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          {/* Public Directory Profile Config */}
          <form
            onSubmit={handleSaveDirectoryProfile}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 self-start"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">Public Directory & Admissions Status</h2>
              <button
                type="button"
                onClick={() => setAdmissionsOpenFlag((v) => !v)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                  admissionsOpenFlag
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {admissionsOpenFlag ? "OPEN" : "CLOSED"}
              </button>
            </div>

            <input
              value={dirTagline}
              onChange={(e) => setDirTagline(e.target.value)}
              placeholder="School Tagline (e.g. Excellence in Technology & Character)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <textarea
              rows={3}
              value={dirAbout}
              onChange={(e) => setDirAbout(e.target.value)}
              placeholder="About Institution & Campus Overview"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold">Campus Banner Photo</span>
                <label className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 font-bold text-indigo-600 cursor-pointer">
                  <Upload className="h-3 w-3" /> Upload Banner
                  <input type="file" accept="image/*" onChange={handleUploadDirectoryBanner} className="hidden" />
                </label>
              </div>
              {dirBanner ? (
                <img src={dirBanner} alt="Campus Banner" className="h-28 w-full rounded-lg object-cover" />
              ) : (
                <p className="text-[11px] text-slate-400">No campus banner uploaded yet.</p>
              )}
            </div>

            <input
              value={dirGallery}
              onChange={(e) => setDirGallery(e.target.value)}
              placeholder="Gallery Image URLs (comma-separated https://...)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={dirTuition}
                onChange={(e) => setDirTuition(e.target.value)}
                placeholder="Tuition Range (e.g. ₦150k - ₦300k)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <input
                value={dirSessionLabel}
                onChange={(e) => setDirSessionLabel(e.target.value)}
                placeholder="Session Label (e.g. 2026/2027)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <input
              value={dirRequirements}
              onChange={(e) => setDirRequirements(e.target.value)}
              placeholder="Admission Requirements (e.g. 5 O-Level Credits, Entrance Exam)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />

            <button
              type="submit"
              disabled={savingDirProfile}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
            >
              {savingDirProfile ? "Saving..." : "Save Public Directory Profile"}
            </button>
          </form>

          {/* Incoming Admission Applications */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">
                Incoming Admission Applications ({applications.length})
              </h2>
              <select
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 font-semibold"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>

            {appsLoading ? (
              <p className="text-slate-500">Loading applications...</p>
            ) : applications.length === 0 ? (
              <p className="text-slate-500 py-4">No admission applications received yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {applications.map((app: any) => (
                  <div key={app.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {app.applicationNumber}
                      </span>
                      <StatusBadge
                        status={app.status}
                        variant={
                          app.status === "ACCEPTED"
                            ? "emerald"
                            : app.status === "REJECTED"
                              ? "rose"
                              : "amber"
                        }
                      />
                    </div>
                    <div className="flex items-center gap-2.5">
                      <UserAvatar avatarUrl={app.applicantAvatarUrl} name={app.applicantFullName} size="sm" />
                      <div>
                        <p className="font-extrabold text-sm">
                          {app.applicantFullName} · {app.applyingForClassOrLevel}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {app.applicantEmail} · {app.applicantPhone || "No phone"}
                        </p>
                      </div>
                    </div>
                    {app.academicSummaryOrGrades && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        <strong>Grades:</strong> {app.academicSummaryOrGrades}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(app.id, "ACCEPTED", app.applicantFullName)}
                        className="rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(app.id, "UNDER_REVIEW", app.applicantFullName)}
                        className="rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 px-3 py-1.5 font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                      >
                        Under Review
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewApplication(app.id, "REJECTED", app.applicantFullName)}
                        className="rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 px-3 py-1.5 font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Provision & Link Parent */}
      <ModalDialog
        open={provisionModalOpen}
        onClose={() => setProvisionModalOpen(false)}
        title="Provision & Link Parent Account"
      >
        <form onSubmit={handleProvisionParent} className="space-y-3 text-xs">
          <input
            required
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            placeholder="Parent Full Name *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <input
            required
            type="email"
            value={pEmail}
            onChange={(e) => setPEmail(e.target.value)}
            placeholder="Parent Email *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={pPhone}
              onChange={(e) => setPPhone(e.target.value)}
              placeholder="Parent Phone"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <input
              value={pRel}
              onChange={(e) => setPRel(e.target.value)}
              placeholder="Relationship"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
          <input
            required
            value={pPassword}
            onChange={(e) => setPPassword(e.target.value)}
            placeholder="Temporary Password (e.g. Parent@2026) *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-bold"
          />
          <button
            type="submit"
            disabled={provisioningManual}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {provisioningManual ? "Provisioning..." : "Issue Credentials & Link"}
          </button>
        </form>
      </ModalDialog>

      {/* MODAL: New Multi-Channel Circular */}
      <ModalDialog
        open={circularModalOpen}
        onClose={() => setCircularModalOpen(false)}
        title="New Multi-Channel Circular"
      >
        <form onSubmit={handlePublishCircular} className="space-y-3 text-xs">
          <input
            required
            value={cTitle}
            onChange={(e) => setCTitle(e.target.value)}
            placeholder="Circular Title (e.g. PTA Meeting & Mid-Term Notice) *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">Category</label>
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="GENERAL">General Notice</option>
                <option value="PTA">PTA Meeting</option>
                <option value="FEES">Fees & Billing</option>
                <option value="EXAM">Examinations</option>
                <option value="HOLIDAY">Holiday / Closure</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">Target Audience</label>
              <select
                value={cAudience}
                onChange={(e) => setCAudience(e.target.value as any)}
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="ALL_PARENTS_AND_STUDENTS">All Parents & Students</option>
                <option value="PARENTS_ONLY">Parents Only</option>
                <option value="STUDENTS_ONLY">Students Only</option>
                <option value="STAFF_ONLY">Staff Only</option>
              </select>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={cPinned}
              onChange={(e) => setCPinned(e.target.checked)}
              className="rounded"
            />
            <Pin className="h-3.5 w-3.5 text-amber-500" /> Pin circular to top of feed
          </label>
          <textarea
            required
            rows={5}
            value={cBody}
            onChange={(e) => setCBody(e.target.value)}
            placeholder="Full circular content... *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <button
            type="submit"
            disabled={publishingCircular}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {publishingCircular
              ? "Dispatching..."
              : "Dispatch (In-App + Email + WhatsApp + Printable)"}
          </button>
        </form>
      </ModalDialog>

      {/* MODAL: Offline Parents WhatsApp / SMS Dispatch */}
      <ModalDialog
        open={Boolean(offlineQueueModal)}
        onClose={() => setOfflineQueueModal(null)}
        title="Offline Parents WhatsApp / SMS Dispatch"
      >
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {(offlineQueueModal || []).map((item: any, idx: number) => (
            <div key={idx} className="py-3 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold">
                  {item.guardianName} ({item.phone})
                </p>
                <p className="text-slate-500">Child: {item.studentName}</p>
              </div>
              <a
                href={item.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-3 py-1.5 font-bold text-emerald-700 hover:bg-emerald-200"
              >
                WhatsApp <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </div>
      </ModalDialog>

      {/* MODAL: Launch Independent School Ad */}
      <ModalDialog
        open={adModalOpen}
        onClose={() => setAdModalOpen(false)}
        title="Launch Independent School Ad"
      >
        <form onSubmit={handleCreateAd} className="space-y-3 text-xs">
          <input
            required
            value={adHeadline}
            onChange={(e) => setAdHeadline(e.target.value)}
            placeholder="Ad Headline (e.g. 2026/2027 Admissions Now Open!) *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <input
            value={adSubheadline}
            onChange={(e) => setAdSubheadline(e.target.value)}
            placeholder="Subheadline (Optional)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
          <textarea
            required
            rows={3}
            value={adDesc}
            onChange={(e) => setAdDesc(e.target.value)}
            placeholder="Why should prospective students apply? *"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
          />
          <input
            value={adTags}
            onChange={(e) => setAdTags(e.target.value)}
            placeholder="Highlight Tags (comma separated)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold">Campaign Banner Image</span>
              {adBannerSourceLabel && (
                <span className="font-bold text-indigo-600">{adBannerSourceLabel}</span>
              )}
            </div>
            {(adBannerPreviewUri || adBanner) ? (
              <div className="relative">
                <img
                  src={adBannerPreviewUri || adBanner}
                  alt="Ad Banner Preview"
                  className="h-32 w-full rounded-lg object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setAdBanner("");
                    setAdBannerBase64("");
                    setAdBannerPreviewUri("");
                    setAdBannerSourceLabel("");
                  }}
                  className="absolute top-2 right-2 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  ✕ Remove
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                Upload a photo from your device or let AI generate a promotional banner from your headline & description above.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 font-bold text-indigo-600 cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
                <input type="file" accept="image/*" onChange={handleUploadAdImage} className="hidden" />
              </label>
              <button
                type="button"
                disabled={generatingAdBanner}
                onClick={handleGenerateAdBannerWithAi}
                className="flex-1 min-w-[145px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-2 font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {generatingAdBanner ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generatingAdBanner ? "AI Creating..." : "AI Generate Banner"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingAd}
            className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {creatingAd ? "Publishing..." : "Publish Ad Campaign"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
