"use client";

import { openAttachment } from "@/lib/utils/open-attachment";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  ListChecks,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { webApiClient } from "@/lib/api/web-client";
import { useWebAuthStore } from "@/store/web-auth.store";
import { opportunitiesApi } from "@/lib/api/student-social-campus.api";
import { featureGatesApi, gateHint } from "@/lib/api/feature-gates.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { isHandledLimitError } from "@/lib/api/enforcement-events";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SchoolLogo } from "@/components/ui/Avatars";

const CATEGORY_META: Record<
  string,
  { label: string; shortLabel: string; screenTitle: string; ctaLabel: string; orgLabel: string }
> = {
  SCHOLARSHIP: {
    label: "Scholarships",
    shortLabel: "Scholarship",
    screenTitle: "Scholarship",
    ctaLabel: "Apply for this Scholarship",
    orgLabel: "Sponsor",
  },
  NEWS: {
    label: "Education News",
    shortLabel: "News",
    screenTitle: "Education News",
    ctaLabel: "Read Full Article",
    orgLabel: "Publisher",
  },
  JOB_VACANCY: {
    label: "Online Jobs",
    shortLabel: "Online Job",
    screenTitle: "Job Opening",
    ctaLabel: "Apply for this Job",
    orgLabel: "Employer",
  },
  ACADEMIC_EVENT: {
    label: "Events",
    shortLabel: "Event",
    screenTitle: "Academic Event",
    ctaLabel: "View Event & Register",
    orgLabel: "Organizer",
  },
  GRANT_HACKATHON: {
    label: "Grants & Hackathons",
    shortLabel: "Grant / Hackathon",
    screenTitle: "Grant / Hackathon",
    ctaLabel: "Apply / Register",
    orgLabel: "Organizer",
  },
};

function decodeHtmlEntities(raw?: string | null): string {
  if (!raw) return "";
  return String(raw)
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "…")
    .replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => {
      try {
        const code = parseInt(hex, 16);
        return !Number.isNaN(code) && code > 0 ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/gi, (_, dec) => {
      try {
        const code = parseInt(dec, 10);
        return !Number.isNaN(code) && code > 0 ? String.fromCodePoint(code) : "";
      } catch {
        return "";
      }
    });
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\r/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .trim();
}

type ResolvedApplyTarget =
  | { kind: "email"; email: string; href: string }
  | { kind: "url"; href: string }
  | { kind: "none" };

function resolveApplyTarget(item: any): ResolvedApplyTarget {
  if (!item) return { kind: "none" };
  // Locked by the access rule: the server sends only the kind; the link comes back from Apply.
  if (item.applyLocked) {
    if (item.applyKind === "email") return { kind: "email", email: "", href: "" };
    if (item.applyKind === "url") return { kind: "url", href: "" };
    return { kind: "none" };
  }
  const raw = decodeHtmlEntities(item.applyUrl || "").trim();
  const title = decodeHtmlEntities(item.title || "").trim();
  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

  const makeMailto = (email: string, existingQuery = ""): ResolvedApplyTarget => {
    const cleanEmail = email.trim();
    const subjectParam = title ? `subject=${encodeURIComponent(title)}` : "";
    const href = existingQuery
      ? `mailto:${cleanEmail}?${existingQuery}`
      : subjectParam
        ? `mailto:${cleanEmail}?${subjectParam}`
        : `mailto:${cleanEmail}`;
    return { kind: "email", email: cleanEmail, href };
  };

  if (/^mailto:/i.test(raw)) {
    const withoutScheme = raw.replace(/^mailto:/i, "");
    const [addrPart, queryPart = ""] = withoutScheme.split("?");
    const emailMatch = addrPart.match(emailRegex);
    if (emailMatch) {
      return makeMailto(emailMatch[0], queryPart);
    }
  }

  if (raw && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    return makeMailto(raw);
  }

  if (raw && !/studentspark\.ng/i.test(raw)) {
    if (/^https?:\/\/\S+/i.test(raw)) {
      return { kind: "url", href: raw };
    }
    if (/^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(raw)) {
      return { kind: "url", href: `https://${raw}` };
    }
    const emailInRaw = raw.match(emailRegex)?.[0];
    if (emailInRaw) {
      return makeMailto(emailInRaw);
    }
  }

  // Fallback: inspect fullContent / summary for an email or external application URL
  const fallbackText = decodeHtmlEntities(`${item.fullContent || ""}\n${item.summary || ""}`);
  const fallbackEmail = fallbackText.match(emailRegex)?.[0];
  if (fallbackEmail) {
    return makeMailto(fallbackEmail);
  }
  const urlMatches = fallbackText.match(/https?:\/\/[^\s)"'<>]+/gi) || [];
  const externalUrl = urlMatches.find((u) => !/studentspark\.ng/i.test(u));
  if (externalUrl) {
    return { kind: "url", href: externalUrl };
  }

  return { kind: "none" };
}

function getDisplaySource(item: any): string {
  const target = resolveApplyTarget(item);
  if (target.kind === "email") {
    const emailDomain = target.email.split("@")[1]?.trim().toLowerCase();
    if (
      !item?.sourceDomain ||
      item.sourceDomain === "studentspark.ng" ||
      item.sourceDomain === "Official Portal"
    ) {
      return emailDomain || item?.sourceName || "Direct Email Application";
    }
  }
  return decodeHtmlEntities(item?.sourceDomain || item?.sourceName || "Official Portal");
}

function deadlineBadge(deadline?: string | null): { label: string; cls: string } | null {
  if (!deadline) return null;
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return null;
  const diffDays = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Closed", cls: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400" };
  if (diffDays === 0) return { label: "Deadline: Today", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" };
  return {
    label: `${diffDays}d left`,
    cls: diffDays <= 7
      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  };
}

interface ParsedSection {
  id: string;
  title: string;
  content?: string;
  bullets?: string[];
}

function extractBulletsFromSection(content: string): {
  intro?: string;
  bullets?: string[];
} {
  const lines = content
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const bulletLineRe = /^(?:[-•*●▪◦]|\d+[.)])\s+(.+)$/;
  const bulletItems: string[] = [];
  const introLines: string[] = [];
  let sawBullet = false;

  for (const line of lines) {
    const m = line.match(bulletLineRe);
    if (m && m[1]?.trim()) {
      sawBullet = true;
      bulletItems.push(m[1].trim());
    } else if (!sawBullet) {
      introLines.push(line);
    } else {
      bulletItems.push(line);
    }
  }

  if (bulletItems.length >= 1) {
    return {
      intro: introLines.length > 0 ? introLines.join("\n") : undefined,
      bullets: bulletItems,
    };
  }

  if (content.includes("•")) {
    const split = content
      .split("•")
      .map((b) => b.trim())
      .filter(Boolean);
    if (split.length > 1) {
      return { bullets: split };
    }
  }

  return {};
}

function parseOpportunityOverview(
  content?: string | null,
  summary?: string | null,
): { sections: ParsedSection[]; paragraphs: string[] } {
  const raw = stripInlineMarkdown(decodeHtmlEntities(content || summary || ""));
  if (!raw) return { sections: [], paragraphs: [] };

  const sectionKeywords = [
    { label: "About the Role", title: "About the Role" },
    { label: "About This Role", title: "About the Role" },
    { label: "About This Opportunity", title: "About This Opportunity" },
    { label: "Role Overview", title: "Role Overview" },
    { label: "Job Description", title: "Job Description" },
    { label: "Brief description", title: "About This Opportunity" },
    { label: "Overview", title: "Overview" },
    { label: "Description", title: "Description" },
    { label: "Job Type", title: "Job Type" },
    { label: "Employment Type", title: "Employment Type" },
    { label: "Work Mode", title: "Work Mode" },
    { label: "Key Responsibilities", title: "Key Responsibilities" },
    { label: "Responsibilities", title: "Responsibilities" },
    { label: "Duties & Responsibilities", title: "Duties & Responsibilities" },
    { label: "What You Will Do", title: "What You Will Do" },
    { label: "Key Requirements", title: "Requirements" },
    { label: "Requirements", title: "Requirements" },
    { label: "Qualifications & Requirements", title: "Qualifications & Requirements" },
    { label: "Qualifications", title: "Qualifications" },
    { label: "Who Can Apply", title: "Who Can Apply" },
    { label: "Host Institution\\(s\\)", title: "Host Institution" },
    { label: "Host Institution", title: "Host Institution" },
    { label: "Study in", title: "Study Location" },
    { label: "Location", title: "Location" },
    { label: "Course starts", title: "Course Starts" },
    { label: "Level/Field of study", title: "Level & Field of Study" },
    { label: "Field of study", title: "Field of Study" },
    { label: "Level of study", title: "Level of Study" },
    { label: "Number of Awards", title: "Number of Awards" },
    { label: "Number of scholarships", title: "Number of Scholarships" },
    { label: "Target group", title: "Target Group & Eligibility" },
    { label: "Eligibility", title: "Eligibility Requirements" },
    { label: "Scholarship value/inclusions", title: "Scholarship Value & Benefits" },
    { label: "Scholarship value", title: "Scholarship Value & Benefits" },
    { label: "Value/inclusions", title: "Benefits & Inclusions" },
    { label: "Benefits", title: "Benefits & Package" },
    { label: "Compensation", title: "Compensation & Benefits" },
    { label: "Salary", title: "Salary & Remuneration" },
    { label: "Application instructions", title: "Application Instructions" },
    { label: "How to apply", title: "How to Apply" },
    { label: "Official website", title: "Official Portal" },
    { label: "Website", title: "Official Website" },
  ];

  const labelPattern = sectionKeywords.map((k) => k.label).join("|");
  const labelRegex = new RegExp(
    `(?:^|\\n)[ \\t]*(${labelPattern})(?::[ \\t]*|[ \\t]*(?=\\n))`,
    "gi",
  );
  const matches = [...raw.matchAll(labelRegex)];

  if (matches.length === 0) {
    const paras = raw
      .split(/\n\s*\n|\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    return { sections: [], paragraphs: paras };
  }

  const sections: ParsedSection[] = [];

  const firstIdx = matches[0].index ?? 0;
  const preamble = raw.slice(0, firstIdx).trim();
  if (preamble) {
    const { intro, bullets } = extractBulletsFromSection(preamble);
    sections.push({
      id: "preamble-0",
      title: "About This Opportunity",
      bullets,
      content: bullets ? intro : preamble,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const rawMatch = matches[i];
    const matchedLabel = rawMatch[1];
    const startIndex = (rawMatch.index || 0) + rawMatch[0].length;
    const nextMatch = i + 1 < matches.length ? matches[i + 1] : null;
    const endIndex = nextMatch && typeof nextMatch.index === "number" ? nextMatch.index : raw.length;
    const secContent = raw.substring(startIndex, endIndex).trim();
    if (!secContent) continue;

    const config = sectionKeywords.find(
      (k) =>
        k.label.replace("\\(", "(").replace("\\)", ")").toLowerCase() ===
        matchedLabel.toLowerCase(),
    );
    const { intro, bullets } = extractBulletsFromSection(secContent);
    sections.push({
      id: `${matchedLabel}-${i}`,
      title: config?.title || matchedLabel,
      bullets,
      content: bullets ? intro : secContent,
    });
  }

  if (sections.length === 0) {
    const paras = raw
      .split(/\n\s*\n|\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    return { sections: [], paragraphs: paras };
  }

  return { sections, paragraphs: [] };
}

function OpportunitiesContent() {
  const user = useWebAuthStore((s) => s.user);
  const isIndependent = !user?.schoolId && String(user?.role || "").toUpperCase() === "STUDENT";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: applyGates } = useQuery({
    queryKey: ["web", "gates", "opportunity_apply"],
    queryFn: () => featureGatesApi.status(["opportunity_apply"]),
    staleTime: 30_000,
  });
  const applyHint = gateHint(applyGates?.opportunity_apply, "apply");
  /** Out of free applies and credits: locked posts can't be opened (already-unlocked ones still can). */
  const applyBlocked = applyGates?.opportunity_apply?.allowed === false;
  const isApplyDisabled = (item: any) => Boolean(applyBlocked && item?.applyLocked);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramId = searchParams.get("id") || searchParams.get("opportunityId");
  const paramTab = searchParams.get("tab");
  const paramCategory = searchParams.get("category");

  const [tab, setTab] = useState<"OPPORTUNITIES" | "VACANCIES">(
    paramTab === "vacancies" && !isIndependent ? "VACANCIES" : "OPPORTUNITIES",
  );
  const [category, setCategory] = useState(
    paramCategory && paramCategory in CATEGORY_META ? paramCategory : "ALL",
  );
  const [vacancyTypeFilter, setVacancyTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedOppId, setSelectedOppId] = useState<string | null>(paramId || null);
  const [selectedOppSnapshot, setSelectedOppSnapshot] = useState<any | null>(null);

  useEffect(() => {
    if (isIndependent) {
      setTab("OPPORTUNITIES");
      return;
    }
    if (paramTab === "vacancies") {
      setTab("VACANCIES");
    } else if (paramTab === "opportunities") {
      setTab("OPPORTUNITIES");
    }
  }, [paramTab, isIndependent]);

  useEffect(() => {
    if (paramCategory && paramCategory in CATEGORY_META) {
      setTab("OPPORTUNITIES");
      setCategory(paramCategory);
    }
  }, [paramCategory]);

  useEffect(() => {
    if (paramId) {
      setTab("OPPORTUNITIES");
      setSelectedOppId(paramId);
    }
  }, [paramId]);

  const { data: oppData, isLoading: oppLoading } = useQuery({
    queryKey: ["web", "opportunities", category],
    queryFn: () =>
      webApiClient.get<any>(
        `/portals/feed?limit=50${category !== "ALL" ? `&category=${category}` : ""}`,
      ),
    enabled: tab === "OPPORTUNITIES",
  });

  const { data: vacData, isLoading: vacLoading } = useQuery({
    queryKey: ["web", "vacancies"],
    queryFn: () => webApiClient.get<any>("/portals/school-vacancies"),
    enabled: tab === "VACANCIES",
  });

  const detailQuery = useQuery({
    queryKey: ["web", "opportunities", "detail", selectedOppId],
    queryFn: () => opportunitiesApi.getDetail(selectedOppId!),
    enabled: Boolean(selectedOppId),
    retry: 1,
  });

  const rawOpps = Array.isArray(oppData) ? oppData : oppData?.data || oppData?.items || [];
  const rawVacs = Array.isArray(vacData) ? vacData : vacData?.vacancies || vacData?.data || [];

  const activeOpp = useMemo(() => {
    if (!selectedOppId) return null;
    return (
      detailQuery.data?.item ||
      selectedOppSnapshot ||
      rawOpps.find((item: any) => item.id === selectedOppId) ||
      null
    );
  }, [selectedOppId, detailQuery.data?.item, selectedOppSnapshot, rawOpps]);

  const parsedOverview = useMemo(
    () => parseOpportunityOverview(activeOpp?.fullContent, activeOpp?.summary),
    [activeOpp?.fullContent, activeOpp?.summary],
  );

  const opps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawOpps;
    return rawOpps.filter(
      (item: any) =>
        (item.title || "").toLowerCase().includes(q) ||
        (item.summary || "").toLowerCase().includes(q) ||
        (item.fullContent || "").toLowerCase().includes(q) ||
        (item.organizationName || item.organization || "").toLowerCase().includes(q) ||
        (item.locationOrCountry || "").toLowerCase().includes(q),
    );
  }, [rawOpps, search]);

  const vacs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawVacs.filter((v: any) => {
      if (vacancyTypeFilter !== "ALL") {
        const vt = String(v.vacancyType || v.employmentType || "").toUpperCase();
        if (!vt.includes(vacancyTypeFilter)) return false;
      }
      if (!q) return true;
      return (
        (v.title || "").toLowerCase().includes(q) ||
        (v.description || "").toLowerCase().includes(q) ||
        (v.school?.name || "").toLowerCase().includes(q)
      );
    });
  }, [rawVacs, search, vacancyTypeFilter]);

  const openDetailModal = (item: any) => {
    setSelectedOppSnapshot(item);
    setSelectedOppId(item.id);
  };

  const closeDetailModal = () => {
    setSelectedOppId(null);
    setSelectedOppSnapshot(null);
    if (paramId && pathname) {
      router.replace(pathname, { scroll: false });
    }
  };

  /**
   * Apply / Email counts against the super admin's rule (e.g. 3 free a day, then 1 credit or a plan).
   * An opportunity you've already opened stays free. Returns false when blocked (the upgrade /
   * credits prompt is shown automatically).
   */
  /** Returns the opportunity with its real apply link, or null when blocked / failed. */
  const unlockApply = async (item: any): Promise<any | null> => {
    if (!item?.id) return item;
    try {
      const res = await opportunitiesApi.apply(item.id);
      if (res?.creditsSpent) toast.success(`${res.creditsSpent} Spark Credit${res.creditsSpent === 1 ? "" : "s"} used.`);
      void queryClient.invalidateQueries({ queryKey: ["web", "gates", "opportunity_apply"] });
      if (item.applyLocked) void queryClient.invalidateQueries({ queryKey: ["web", "opportunities"] });
      return { ...item, applyLocked: false, applyUrl: res?.applyUrl || item.applyUrl || "" };
    } catch (err) {
      if (!isHandledLimitError(err)) toast.error(extractWebApiError(err));
      return null;
    }
  };

  const handleOpenLink = async (item: any) => {
    const pre = resolveApplyTarget(item);
    if (pre.kind === "none") {
      openDetailModal(item);
      toast.info("See the How to Apply instructions inside the details.");
      return;
    }

    // Open the tab now (browsers block pop-ups opened after a wait), then point it at the link once allowed.
    const tab = pre.kind === "url" ? window.open("", "_blank") : null;
    const unlockedItem = await unlockApply(item);
    const target = unlockedItem ? resolveApplyTarget(unlockedItem) : ({ kind: "none" } as const);
    if (!unlockedItem || target.kind === "none") {
      tab?.close();
      if (unlockedItem) toast.info("See the How to Apply instructions inside the details.");
      return;
    }

    if (target.kind === "email") {
      void navigator.clipboard?.writeText(target.email).catch(() => undefined);
      toast.success(`Opening email app for ${target.email} (email copied!)`);
      window.location.href = target.href;
      return;
    }

    if (tab) {
      tab.opener = null;
      tab.location.href = target.href;
    } else {
      window.open(target.href, "_blank", "noopener,noreferrer");
    }
  };

  const handleCopyTarget = async (item: any) => {
    if (resolveApplyTarget(item).kind === "none") return void toast.info("No link or email to copy.");
    const unlockedItem = await unlockApply(item);
    if (!unlockedItem) return;
    const target = resolveApplyTarget(unlockedItem);
    if (target.kind === "email") {
      void navigator.clipboard.writeText(target.email);
      toast.success(`Email copied: ${target.email}`);
      return;
    }
    if (target.kind === "url") {
      void navigator.clipboard.writeText(target.href);
      toast.success("Application link copied!");
      return;
    }
    toast.info("No link or email to copy.");
  };

  const handleVacancyAction = (v: any) => {
    const rawTarget = String(
      v.applicationEmailOrLink || v.applyUrl || v.contactEmail || "",
    ).trim();
    if (!rawTarget) {
      toast.info(
        `Submit your application directly to the ${v.departmentOrUnit || "School"} office at ${v.school?.name || "the school"}.`,
      );
      return;
    }
    if (/^mailto:/i.test(rawTarget)) {
      const email = rawTarget.replace(/^mailto:/i, "").split("?")[0];
      void navigator.clipboard?.writeText(email).catch(() => undefined);
      toast.success(`Opening email app for ${email} (copied!)`);
      // Keep a subject the link already has; otherwise add one.
      window.location.href = /[?&]subject=/i.test(rawTarget)
        ? rawTarget
        : `${rawTarget}${rawTarget.includes("?") ? "&" : "?"}subject=${encodeURIComponent(`Application: ${v.title}`)}`;
      return;
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawTarget)) {
      void navigator.clipboard?.writeText(rawTarget).catch(() => undefined);
      toast.success(`Opening email app for ${rawTarget} (copied!)`);
      window.location.href = `mailto:${rawTarget}?subject=${encodeURIComponent(`Application: ${v.title}`)}`;
      return;
    }
    if (/^(https?:\/\/|www\.)/i.test(rawTarget) || /^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(rawTarget)) {
      const href = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    void navigator.clipboard?.writeText(rawTarget).catch(() => undefined);
    toast.success(`Copied application details: ${rawTarget}`);
  };

  const detailMeta = activeOpp
    ? CATEGORY_META[activeOpp.category] || CATEGORY_META.SCHOLARSHIP
    : CATEGORY_META.SCHOLARSHIP;
  const detailApplyTarget = activeOpp ? resolveApplyTarget(activeOpp) : { kind: "none" as const };
  const detailOrg = activeOpp?.organizationName || activeOpp?.organization;
  const detailEligibility = activeOpp?.eligibilitySummary || activeOpp?.eligibility;
  const detailBenefits = activeOpp?.benefitOrSalary || activeOpp?.benefits;
  const detailDeadline = activeOpp?.deadlineAt || activeOpp?.deadline || activeOpp?.expiresAt;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {isIndependent
              ? "Opportunities, Jobs & News"
              : "Opportunities, Jobs & School Vacancies"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isIndependent
              ? "AI-verified scholarships, online jobs, grants, hackathons & education news."
              : "AI-verified scholarships, hackathons, online jobs, education news & campus positions."}
          </p>
        </div>

        {!isIndependent && (
          <div className="flex gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start">
            <button
              type="button"
              onClick={() => setTab("OPPORTUNITIES")}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === "OPPORTUNITIES" ? "bg-indigo-600 text-white" : ""
              }`}
            >
              Opportunities &amp; News
            </button>
            <button
              type="button"
              onClick={() => setTab("VACANCIES")}
              className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === "VACANCIES" ? "bg-indigo-600 text-white" : ""
              }`}
            >
              School Vacancies
            </button>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div data-tour="opps-search" className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            isIndependent
              ? "Search scholarships, jobs, grants, news..."
              : "Search scholarships, organizations, vacancies..."
          }
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
        />
      </div>

      {tab === "OPPORTUNITIES" ? (
        <div className="space-y-4">
          <div data-tour="opps-categories" className="flex gap-2 overflow-x-auto pb-1">
            {["ALL", "SCHOLARSHIP", "GRANT_HACKATHON", "ACADEMIC_EVENT", "NEWS", "JOB_VACANCY"].map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                    category === cat
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  {cat === "ALL" ? "ALL" : CATEGORY_META[cat]?.label || cat.replace("_", " ")}
                </button>
              ),
            )}
          </div>
          {applyHint ? (
            <p className="text-[11px] font-semibold text-slate-500">Apply &amp; Email: {applyHint}</p>
          ) : null}

          {oppLoading ? (
            <p className="py-12 text-center text-xs text-slate-400">Loading opportunities...</p>
          ) : opps.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              No matching opportunities found.
            </div>
          ) : (
            <div data-tour="opps-list" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
              {opps.map((item: any) => {
                const badge = deadlineBadge(item.deadlineAt || item.deadline || item.expiresAt);
                const org = item.organizationName || item.organization;
                const catMeta = CATEGORY_META[item.category];
                const applyTarget = resolveApplyTarget(item);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      {item.imageUrl && /^https?:\/\//i.test(item.imageUrl) && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="h-36 w-full rounded-xl object-cover border border-slate-100 dark:border-slate-800"
                        />
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                          <Sparkles className="h-3 w-3" />
                          {catMeta?.shortLabel || item.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {badge && (
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          )}
                          {item.aiConfidenceScore && (
                            <span className="font-mono font-bold text-emerald-600">
                              {item.aiConfidenceScore}% fit
                            </span>
                          )}
                        </div>
                      </div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        {decodeHtmlEntities(item.title)}
                      </h2>
                      {(org || item.locationOrCountry) && (
                        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {[decodeHtmlEntities(org), decodeHtmlEntities(item.locationOrCountry)]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                      <p className="line-clamp-3 text-slate-500 dark:text-slate-400 leading-relaxed">
                        {decodeHtmlEntities(item.summary)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => openDetailModal(item)}
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Full Details
                      </button>
                      {applyTarget.kind !== "none" && (
                        <button
                          type="button"
                          onClick={() => handleOpenLink(item)}
                          disabled={isApplyDisabled(item)}
                          title={isApplyDisabled(item) ? applyGates?.opportunity_apply?.message || "Daily limit reached" : undefined}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-300"
                        >
                          {isApplyDisabled(item) ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Limit reached
                            </>
                          ) : applyTarget.kind === "email" ? (
                            <>
                              Email
                              <Mail className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Apply
                              <ExternalLink className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {["ALL", "TEACHING", "NON_TEACHING", "INTERNSHIP", "CAMPUS_JOB", "FELLOWSHIP"].map((vt) => (
              <button
                key={vt}
                type="button"
                onClick={() => setVacancyTypeFilter(vt)}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  vacancyTypeFilter === vt
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                }`}
              >
                {vt.replace("_", " ")}
              </button>
            ))}
          </div>

          {vacLoading ? (
            <p className="py-12 text-center text-xs text-slate-400">Loading vacancies...</p>
          ) : vacs.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              <Globe2 className="mx-auto h-9 w-9 text-indigo-400 mb-2" />
              No school job vacancies posted yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              {vacs.map((v: any) => {
                const salaryText = v.salaryOrStipend || v.salaryRange;
                const deadlineVal = v.deadlineAt || v.deadline;
                const contactTarget = v.applicationEmailOrLink || v.applyUrl || v.contactEmail;
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <SchoolLogo logoUrl={v.school?.logoUrl} name={v.school?.name || "School"} size="sm" />
                        <div>
                          <p className="font-bold text-sm">{v.title}</p>
                          <p className="text-slate-500">
                            {v.school?.name || "Partner School"} · {v.employmentType || v.vacancyType}
                            {v.departmentOrUnit ? ` · ${v.departmentOrUnit}` : ""}
                          </p>
                        </div>
                      </div>
                      {salaryText && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {salaryText}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">{v.description}</p>
                    {v.requirements && (
                      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                        <p className="font-bold text-[11px] text-slate-700 dark:text-slate-200 mb-1">
                          Requirements
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line">
                          {v.requirements}
                        </p>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {deadlineVal ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <CalendarClock className="h-3.5 w-3.5" /> Closes{" "}
                          {new Date(deadlineVal).toLocaleDateString()}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => handleVacancyAction(v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        <Briefcase className="h-3.5 w-3.5" />
                        {contactTarget ? "Apply / Contact" : "How to Apply"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Opportunity Detail Modal matching mobile 1:1 */}
      <ModalDialog
        open={Boolean(selectedOppId)}
        onClose={closeDetailModal}
        title={activeOpp ? decodeHtmlEntities(activeOpp.title) : detailMeta.screenTitle}
        subtitle={activeOpp ? decodeHtmlEntities(detailOrg || detailMeta.label) : undefined}
        maxWidthClass="max-w-2xl"
      >
        {!activeOpp && detailQuery.isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            <span>Loading full opportunity details...</span>
          </div>
        ) : !activeOpp ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Opportunity details could not be loaded. It may have expired or been removed.
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {activeOpp.imageUrl && /^https?:\/\//i.test(activeOpp.imageUrl) && (
              <img
                src={activeOpp.imageUrl}
                alt={activeOpp.title}
                className="max-h-96 w-full rounded-2xl object-contain bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              />
            )}

            {/* Top Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2.5 py-1 font-bold text-indigo-600 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                {detailMeta.label}
              </span>
              {activeOpp.isAiResearched && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  AI Verified ({activeOpp.aiConfidenceScore}%)
                </span>
              )}
              {detailDeadline && (
                <span className="rounded-md bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700 dark:text-amber-300">
                  Deadline: {new Date(detailDeadline).toLocaleDateString()}
                </span>
              )}
            </div>

            {/* Metadata Grid */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
              {detailOrg && (
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 text-indigo-500" />
                  <span className="text-slate-500 dark:text-slate-400">{detailMeta.orgLabel}:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {decodeHtmlEntities(detailOrg)}
                  </span>
                </div>
              )}
              {activeOpp.locationOrCountry && (
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-sky-500" />
                  <span className="text-slate-500 dark:text-slate-400">Location:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {decodeHtmlEntities(activeOpp.locationOrCountry)}
                  </span>
                </div>
              )}
              {detailBenefits && (
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 shrink-0 text-emerald-500" />
                  <span className="text-slate-500 dark:text-slate-400">Benefit / Value:</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    {decodeHtmlEntities(detailBenefits)}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">Source:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {getDisplaySource(activeOpp)}
                </span>
              </div>
            </div>

            {/* Eligibility & Key Requirements */}
            {detailEligibility && (
              <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/80 dark:bg-indigo-950/35 p-3.5 space-y-1">
                <p className="font-bold text-indigo-950 dark:text-indigo-200">
                  Eligibility &amp; Key Requirements
                </p>
                <p className="text-indigo-900/90 dark:text-indigo-100 leading-relaxed whitespace-pre-line">
                  {decodeHtmlEntities(detailEligibility)}
                </p>
              </div>
            )}

            {/* Overview & Key Details (Full structured content) */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <FileText className="h-4 w-4 text-indigo-500" />
                <span>Overview &amp; Key Details</span>
              </div>

              {parsedOverview.sections.length > 0 ? (
                <div className="space-y-2.5">
                  {parsedOverview.sections.map((sec) => (
                    <div
                      key={sec.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <ListChecks className="h-4 w-4 text-indigo-500 shrink-0" />
                        <span>{sec.title}</span>
                      </div>
                      {sec.content && (
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {sec.content}
                        </p>
                      )}
                      {sec.bullets && sec.bullets.length > 0 && (
                        <ul className="space-y-1.5">
                          {sec.bullets.map((b, idx) => (
                            <li
                              key={`${sec.id}-b-${idx}`}
                              className="flex items-start gap-2 text-slate-700 dark:text-slate-200 leading-relaxed"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-indigo-500" />
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5 space-y-2">
                  {parsedOverview.paragraphs.map((para, idx) => (
                    <p
                      key={`p-${idx}`}
                      className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line"
                    >
                      {para}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Attached document */}
            {activeOpp.attachmentName && (
              activeOpp.attachmentUrl && /^https?:\/\//i.test(activeOpp.attachmentUrl) ? (
                <button
                  type="button"
                  onClick={() => void openAttachment(activeOpp.attachmentUrl, activeOpp.attachmentName)}
                  className="flex w-full text-left cursor-pointer items-center gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 p-3 hover:bg-indigo-100 dark:hover:bg-indigo-500/20"
                >
                  <FileText className="h-5 w-5 shrink-0 text-indigo-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-slate-800 dark:text-slate-100">{activeOpp.attachmentName}</span>
                    <span className="text-[11px] text-slate-500">Attached document · tap to open or download</span>
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-indigo-600" />
                </button>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3">
                  <Lock className="h-5 w-5 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-slate-700 dark:text-slate-200">{activeOpp.attachmentName}</span>
                    <span className="text-[11px] text-slate-500">Attached document · opens after you tap Apply</span>
                  </span>
                </div>
              )
            )}

            {/* Tags */}
            {Array.isArray(activeOpp.tags) && activeOpp.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeOpp.tags.map((tag: string, idx: number) => (
                  <span
                    key={`${tag}-${idx}`}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {detailApplyTarget.kind !== "none" && isApplyDisabled(activeOpp) && (
                <div className="w-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <p className="flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    {applyGates?.opportunity_apply?.message || "You've used today's free applies."}
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push("/app/profile?tab=CREDITS")}
                    className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-500 cursor-pointer"
                  >
                    Get credits or upgrade
                  </button>
                </div>
              )}
              {detailApplyTarget.kind === "none" && (
                <div className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-500">
                  {activeOpp?.category === "NEWS"
                    ? "This is a news update. Everything is in the post above."
                    : "No application link was given. Read the details above for how to apply."}
                </div>
              )}
              {detailApplyTarget.kind !== "none" && !isApplyDisabled(activeOpp) && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenLink(activeOpp)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    {detailApplyTarget.kind === "email" ? (
                      <>
                        <Mail className="h-3.5 w-3.5" />
                        {detailApplyTarget.email ? `Email Application (${detailApplyTarget.email})` : "Email Application"}
                      </>
                    ) : (
                      <>
                        {detailMeta.ctaLabel}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyTarget(activeOpp)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {detailApplyTarget.kind === "email" ? "Copy Email" : "Copy Link"}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  const shareUrl =
                    detailApplyTarget.kind === "url" && detailApplyTarget.href
                      ? detailApplyTarget.href
                      : window.location.href;
                  if (navigator.share) {
                    void navigator
                      .share({
                        title: activeOpp.title,
                        text: activeOpp.summary,
                        url: shareUrl,
                      })
                      .catch(() => undefined);
                  } else {
                    void navigator.clipboard.writeText(shareUrl);
                    toast.success("Opportunity link copied!");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export default function OpportunitiesAndVacanciesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-xs text-slate-400">
          Loading opportunities &amp; vacancies...
        </div>
      }
    >
      <OpportunitiesContent />
    </Suspense>
  );
}
