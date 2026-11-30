"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Briefcase,
  CalendarClock,
  Copy,
  ExternalLink,
  Globe2,
  Mail,
  Search,
  Share2,
  Sparkles,
} from "lucide-react";
import { webApiClient } from "@/lib/api/web-client";
import { opportunitiesApi } from "@/lib/api/student-social-campus.api";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SchoolLogo } from "@/components/ui/Avatars";

function deadlineBadge(deadline?: string | null): { label: string; cls: string } | null {
  if (!deadline) return null;
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return null;
  const diffDays = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Closed", cls: "bg-slate-200 text-slate-600" };
  if (diffDays === 0) return { label: "Deadline: Today", cls: "bg-rose-500/15 text-rose-600" };
  return {
    label: `${diffDays}d left`,
    cls: diffDays <= 7 ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/15 text-emerald-700",
  };
}

export default function OpportunitiesAndVacanciesPage() {
  const [tab, setTab] = useState<"OPPORTUNITIES" | "VACANCIES">("OPPORTUNITIES");
  const [category, setCategory] = useState("ALL");
  const [vacancyTypeFilter, setVacancyTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedOpp, setSelectedOpp] = useState<any | null>(null);

  const { data: oppData, isLoading: oppLoading } = useQuery({
    queryKey: ["web", "opportunities", category],
    queryFn: () =>
      webApiClient.get<any>(
        `/portals/feed?limit=30${category !== "ALL" ? `&category=${category}` : ""}`,
      ),
    enabled: tab === "OPPORTUNITIES",
  });

  const { data: vacData, isLoading: vacLoading } = useQuery({
    queryKey: ["web", "vacancies"],
    queryFn: () => webApiClient.get<any>("/portals/school-vacancies"),
    enabled: tab === "VACANCIES",
  });

  const rawOpps = Array.isArray(oppData) ? oppData : oppData?.data || oppData?.items || [];
  const rawVacs = Array.isArray(vacData) ? vacData : vacData?.vacancies || vacData?.data || [];

  const opps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rawOpps;
    return rawOpps.filter(
      (item: any) =>
        (item.title || "").toLowerCase().includes(q) ||
        (item.summary || "").toLowerCase().includes(q) ||
        (item.organization || "").toLowerCase().includes(q),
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

  const handleOpenLink = (item: any) => {
    if (item?.id) void opportunitiesApi.trackApplyClick(item.id);
    if (item?.applyUrl) window.open(item.applyUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Scholarships, News &amp; School Vacancies
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            AI-verified scholarships, hackathons, education news &amp; open campus positions.
          </p>
        </div>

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
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search scholarships, organizations, vacancies..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
        />
      </div>

      {tab === "OPPORTUNITIES" ? (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto pb-1">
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
                  {cat.replace("_", " ")}
                </button>
              ),
            )}
          </div>

          {oppLoading ? (
            <p className="py-12 text-center text-xs text-slate-400">Loading opportunities...</p>
          ) : opps.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              No matching opportunities found.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
              {opps.map((item: any) => {
                const badge = deadlineBadge(item.deadline || item.expiresAt);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                          <Sparkles className="h-3 w-3" />
                          {item.category}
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
                      <h2 className="text-sm font-bold">{item.title}</h2>
                      {item.organization && (
                        <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          {item.organization}
                        </p>
                      )}
                      <p className="line-clamp-3 text-slate-500 leading-relaxed">
                        {item.summary}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedOpp(item)}
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Full Details
                      </button>
                      {item.applyUrl && (
                        <button
                          type="button"
                          onClick={() => handleOpenLink(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                        >
                          Apply
                          <ExternalLink className="h-3.5 w-3.5" />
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
            {["ALL", "TEACHING", "NON_TEACHING", "INTERNSHIP", "FELLOWSHIP"].map((vt) => (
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
              {vacs.map((v: any) => (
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
                        </p>
                      </div>
                    </div>
                    {v.salaryRange && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                        {v.salaryRange}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{v.description}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {v.deadline ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <CalendarClock className="h-3.5 w-3.5" /> Closes{" "}
                        {new Date(v.deadline).toLocaleDateString()}
                      </span>
                    ) : (
                      <span />
                    )}
                    <div className="flex gap-2">
                      {v.contactEmail && (
                        <a
                          href={`mailto:${v.contactEmail}?subject=${encodeURIComponent(`Application: ${v.title}`)}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-bold hover:bg-slate-50"
                        >
                          <Mail className="h-3.5 w-3.5" /> Email School
                        </a>
                      )}
                      {v.applyUrl && (
                        <a
                          href={v.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 font-bold text-white"
                        >
                          <Briefcase className="h-3.5 w-3.5" /> Apply Now
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Opportunity Detail Modal matching mobile */}
      <ModalDialog
        open={Boolean(selectedOpp)}
        onClose={() => setSelectedOpp(null)}
        title={selectedOpp?.title || "Opportunity Details"}
        subtitle={selectedOpp?.organization || selectedOpp?.category}
        maxWidthClass="max-w-lg"
      >
        {selectedOpp && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-md bg-indigo-500/15 px-2.5 py-1 font-bold text-indigo-600">
                {selectedOpp.category}
              </span>
              {selectedOpp.deadline && (
                <span className="rounded-md bg-amber-500/15 px-2.5 py-1 font-bold text-amber-700">
                  Deadline: {new Date(selectedOpp.deadline).toLocaleDateString()}
                </span>
              )}
            </div>

            {selectedOpp.summary && (
              <div className="space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">Overview</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {selectedOpp.summary}
                </p>
              </div>
            )}

            {selectedOpp.eligibility && (
              <div className="space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">Eligibility</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedOpp.eligibility}
                </p>
              </div>
            )}

            {selectedOpp.benefits && (
              <div className="space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">Benefits &amp; Award</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedOpp.benefits}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {selectedOpp.applyUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenLink(selectedOpp)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white cursor-pointer"
                  >
                    Open Official Application
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(selectedOpp.applyUrl);
                      toast.success("Link copied!");
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  if (navigator.share) {
                    void navigator.share({
                      title: selectedOpp.title,
                      text: selectedOpp.summary,
                      url: selectedOpp.applyUrl || window.location.href,
                    }).catch(() => undefined);
                  } else {
                    void navigator.clipboard.writeText(selectedOpp.applyUrl || window.location.href);
                    toast.success("Opportunity link copied!");
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 font-bold cursor-pointer"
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
