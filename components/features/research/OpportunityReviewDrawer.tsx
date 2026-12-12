"use client";

import { PostAttachmentPicker } from "@/components/features/research/PostAttachmentPicker";
import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  Pin,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { commsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useInstitutionsList } from "@/hooks/useSuperAdminQueries";
import type { CuratedOpportunityRow } from "@/lib/types/super-admin";
import { formatDate, decodeHtmlEntities } from "@/lib/utils/format";
import { SlideOverDrawer } from "@/components/ui/SlideOverDrawer";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo } from "@/components/ui/Avatars";

export function OpportunityReviewDrawer({
  item,
  onClose,
}: {
  item: CuratedOpportunityRow | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: schoolsData } = useInstitutionsList(
    { page: 1, limit: 100 },
    Boolean(item),
  );
  const schools = schoolsData?.data || [];

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [fullContent, setFullContent] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [benefitOrSalary, setBenefitOrSalary] = useState("");
  const [eligibilitySummary, setEligibilitySummary] = useState("");
  const [applyUrl, setApplyUrl] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [attachment, setAttachment] = useState<{ url: string; name: string }>({ url: "", name: "" });
  const [deadlineAt, setDeadlineAt] = useState("");
  const [targetScope, setTargetScope] =
    useState<CuratedOpportunityRow["targetScope"]>("ALL");
  const [targetSchoolIds, setTargetSchoolIds] = useState<string[]>([]);
  const [schoolSearch, setSchoolSearch] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [notifyUsers, setNotifyUsers] = useState(true);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    setTitle(decodeHtmlEntities(item.title));
    setSummary(decodeHtmlEntities(item.summary));
    setFullContent(decodeHtmlEntities(item.fullContent || ""));
    setOrganizationName(decodeHtmlEntities(item.organizationName || ""));
    setBenefitOrSalary(decodeHtmlEntities(item.benefitOrSalary || ""));
    setEligibilitySummary(decodeHtmlEntities(item.eligibilitySummary || ""));
    setApplyUrl(item.applyUrl || "");
    setImageUrl(decodeHtmlEntities(item.imageUrl || ""));
    setAttachment({ url: item.attachmentUrl || "", name: item.attachmentName || "" });
    setDeadlineAt(
      item.deadlineAt ? new Date(item.deadlineAt).toISOString().slice(0, 10) : "",
    );
    setTargetScope(item.targetScope || "ALL");
    setTargetSchoolIds(item.targetSchoolIds || []);
    setIsPinned(Boolean(item.isPinned));
    setNotifyUsers(true);
    setRejectReason("");
  }, [item]);

  if (!item) return null;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sa", "comms"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
  };

  const handleSaveAndApprove = async () => {
    const isNews = String(item?.category || "").toUpperCase() === "NEWS";
    if (!title.trim() || !summary.trim() || (!isNews && !applyUrl.trim())) {
      toast.error(isNews ? "Title and summary are required." : "Title, summary, and apply URL are required.");
      return;
    }
    if (targetScope === "SPECIFIC_SCHOOLS" && targetSchoolIds.length === 0) {
      toast.error("Select at least one specific institution.");
      return;
    }

    setBusy(true);
    try {
      await commsApi.updateOpportunity(item.id, {
        title: title.trim(),
        summary: summary.trim(),
        fullContent: fullContent.trim(),
        organizationName: organizationName.trim() || null,
        benefitOrSalary: benefitOrSalary.trim() || null,
        eligibilitySummary: eligibilitySummary.trim() || null,
        applyUrl: applyUrl.trim(),
        imageUrl: imageUrl.trim() || null,
        attachmentUrl: attachment.url || null,
        attachmentName: attachment.name || null,
        deadlineAt: deadlineAt || null,
        targetScope,
        targetSchoolIds,
        isPinned,
      });

      const res = await commsApi.approveOpportunity(item.id, {
        targetScope,
        targetSchoolIds,
        isPinned,
        notifyUsers,
      });

      toast.success(res.message);
      invalidate();
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await commsApi.rejectOpportunity(
        item.id,
        rejectReason.trim() || "Declined during SuperAdmin moderation.",
      );
      toast.success("Opportunity rejected.");
      invalidate();
      onClose();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const filteredSchools = schools.filter((s: any) =>
    `${s.name} ${s.schoolCode}`
      .toLowerCase()
      .includes(schoolSearch.toLowerCase()),
  );

  return (
    <SlideOverDrawer
      open={Boolean(item)}
      onClose={onClose}
      title="Review & Target Opportunity"
      subtitle={`Source: ${item.sourceDomain || item.sourceName || "Manual"} · AI Score: ${item.aiConfidenceScore}/100`}
      widthClass="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3">
          <div className="flex items-center gap-2">
            <StatusBadge label={item.category} />
            <StatusBadge label={item.status} />
            {item.isAiResearched && (
              <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400">
                <Sparkles className="h-3.5 w-3.5" /> AI Researched
              </span>
            )}
          </div>
          <a
            href={applyUrl || item.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-indigo-600 hover:underline"
          >
            Verify Source Link <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {item.aiVerificationNotes && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-3 text-slate-700 dark:text-slate-200">
            <strong>AI Verification Notes:</strong> {item.aiVerificationNotes}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block font-semibold mb-1">Headline Title *</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-semibold"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Card Summary (shown in mobile feed) *
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Full Article / Details
            </label>
            <textarea
              rows={4}
              value={fullContent}
              onChange={(e) => setFullContent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">
                Sponsor / Organization
              </label>
              <input
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Funding / Salary / Prize
              </label>
              <input
                value={benefitOrSalary}
                onChange={(e) => setBenefitOrSalary(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Eligibility</label>
              <input
                value={eligibilitySummary}
                onChange={(e) => setEligibilitySummary(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Application / Deadline Date
              </label>
              <input
                type="date"
                value={deadlineAt}
                onChange={(e) => setDeadlineAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Verified Official URL / Apply Link *
            </label>
            <input
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Cover Image URL
            </label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
            />
            {imageUrl.trim() && /^https?:\/\//i.test(imageUrl.trim()) && (
              <img
                key={imageUrl}
                src={imageUrl}
                alt="Opportunity cover"
                className="mt-2 h-36 w-full rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
            )}
            <div className="mt-2">
              <PostAttachmentPicker
                value={{ imageUrl, attachmentUrl: attachment.url, attachmentName: attachment.name }}
                onChange={(f) => {
                  setImageUrl(f.imageUrl || "");
                  setAttachment({ url: f.attachmentUrl || "", name: f.attachmentName || "" });
                }}
              />
            </div>
          </div>
        </div>

        {/* Audience Targeting */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
          <p className="font-bold text-slate-900 dark:text-white">
            Target Audience & Display Visibility
          </p>
          <select
            value={targetScope}
            onChange={(e) => setTargetScope(e.target.value as any)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-semibold"
          >
            <option value="ALL">All Users & All Institutions (Nationwide)</option>
            <option value="TERTIARY_ONLY">
              Tertiary Institutions Only (Universities & Polytechnics)
            </option>
            <option value="NON_TERTIARY_ONLY">
              Non-Tertiary Schools Only (Secondary & K-12)
            </option>
            <option value="INDEPENDENT_ONLY">Independent Learners Only</option>
            <option value="SPECIFIC_SCHOOLS">
              Select Specific Institutions Only
            </option>
          </select>

          {targetScope === "SPECIFIC_SCHOOLS" && (
            <div className="space-y-2 pt-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                  placeholder="Filter institutions..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-1.5 pl-8 pr-3"
                />
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                {filteredSchools.map((s: any) => {
                  const checked = targetSchoolIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center gap-2.5 px-3 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setTargetSchoolIds((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((id) => id !== s.id)
                              : [...prev, s.id],
                          )
                        }
                      />
                      <SchoolLogo logoUrl={s.logoUrl} name={s.name} size="xs" />
                      <span className="font-semibold min-w-0 truncate">{s.name}</span>
                      <span className="shrink-0 text-[10px] text-slate-400">
                        ({s.institutionType})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
              <Pin className="h-3.5 w-3.5 text-amber-500" /> Pin to Top of Client Feed
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={notifyUsers}
                onChange={(e) => setNotifyUsers(e.target.checked)}
              />
              <Bell className="h-3.5 w-3.5 text-indigo-500" /> Push Notification Alert
            </label>
          </div>
        </div>

        {/* Reject Reason & Final Actions */}
        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          {item.publishedAt && (
            <p className="text-[11px] text-slate-400">
              Published: {formatDate(item.publishedAt)} · Views: {item.viewsCount}{" "}
              · Apply clicks: {item.applyClicksCount}
            </p>
          )}
          <input
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Optional reason if rejecting..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
          />

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleReject}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              <XCircle className="h-4 w-4" /> Reject
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAndApprove}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? "Publishing..." : "Approve & Publish Live"}
            </button>
          </div>
        </div>
      </div>
    </SlideOverDrawer>
  );
}
