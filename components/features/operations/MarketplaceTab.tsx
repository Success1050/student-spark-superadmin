"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { commerceApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useMarketplaceAdminList } from "@/hooks/useSuperAdminQueries";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { InstitutionType, MarketplaceBookRow } from "@/lib/types/super-admin";
import { formatNairaFromKobo } from "@/lib/utils/format";
import { confirmDialog } from "@/lib/utils/confirm";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  ErrorState,
  DataTableSkeleton,
  EmptyState,
  PaginationBar,
} from "@/components/ui/DataState";

type BookSubView = "ALL" | "PENDING_USER" | "PENDING_AI" | "REMOVED";

export function MarketplaceTab() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<BookSubView>("ALL");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);

  const [publishOpen, setPublishOpen] = useState(false);
  const [aiFetchOpen, setAiFetchOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<MarketplaceBookRow | null>(
    null,
  );
  const [removeReason, setRemoveReason] = useState("");
  const [notifyUploader, setNotifyUploader] = useState(true);

  const [reviewTarget, setReviewTarget] = useState<MarketplaceBookRow | null>(
    null,
  );
  const [reviewIsFree, setReviewIsFree] = useState(true);
  const [reviewPriceNaira, setReviewPriceNaira] = useState(0);

  const [busy, setBusy] = useState(false);

  // Publish Platform Book state
  const [bookTitle, setBookTitle] = useState("");
  const [bookDesc, setBookDesc] = useState("");
  const [bookAuthor, setBookAuthor] = useState("StudentSpark Official Press");
  const [bookCourseCode, setBookCourseCode] = useState("GENERAL");
  const [bookInstType, setBookInstType] =
    useState<InstitutionType>("UNIVERSITY");
  const [bookIsFree, setBookIsFree] = useState(false);
  const [bookPriceNaira, setBookPriceNaira] = useState(1000);
  const [bookFileUrl, setBookFileUrl] = useState("");
  const [bookCoverUrl, setBookCoverUrl] = useState("");
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // AI Fetch Books state
  const [aiTopic, setAiTopic] = useState("");
  const [aiInstType, setAiInstType] = useState<InstitutionType>("UNIVERSITY");
  const [aiMaxBooks, setAiMaxBooks] = useState(6);
  const [aiProviders, setAiProviders] = useState<string[]>([
    "DOAB",
    "OAPEN",
    "GUTENDEX",
    "OPEN_LIBRARY",
  ]);

  const queryParams: Record<string, any> = {
    search: debouncedSearch || undefined,
    page,
    limit: 20,
  };
  if (view === "PENDING_USER") {
    queryParams.status = "PENDING";
    queryParams.source = "USER";
  } else if (view === "PENDING_AI") {
    queryParams.status = "PENDING";
    queryParams.source = "AI";
  } else if (view === "REMOVED") {
    queryParams.status = "REMOVED";
  }

  const { data, isLoading, isError, error, refetch } = useMarketplaceAdminList(queryParams);
  const badges = data?.badges || {
    pendingUser: 0,
    pendingAi: 0,
    approved: 0,
    removed: 0,
  };

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sa", "commerce"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
  };

  const handleAssetUpload = async (
    file: File | undefined,
    kind: "book" | "cover",
  ) => {
    if (!file) return;
    setUploadingAsset(true);
    try {
      const res = await commerceApi.uploadMarketplaceAsset(file, kind);
      if (kind === "book") {
        setBookFileUrl(res.url);
        toast.success("Book PDF/EPUB uploaded to Cloudinary.");
      } else {
        setBookCoverUrl(res.url);
        toast.success("Cover image uploaded.");
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setUploadingAsset(false);
    }
  };

  const handlePublishPlatformBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim() || !bookDesc.trim() || !bookFileUrl.trim()) {
      toast.error("Title, description, and uploaded/linked PDF URL are required.");
      return;
    }
    setBusy(true);
    try {
      const res = await commerceApi.createPlatformBook({
        title: bookTitle.trim(),
        description: bookDesc.trim(),
        authorName: bookAuthor.trim(),
        courseCode: bookCourseCode.trim(),
        institutionType: bookInstType,
        visibilityScope: "PUBLIC_MARKETPLACE",
        isFree: bookIsFree,
        priceNaira: bookIsFree ? 0 : Number(bookPriceNaira),
        fileUrl: bookFileUrl.trim(),
        coverUrl: bookCoverUrl.trim() || undefined,
      });
      toast.success(res.message);
      setPublishOpen(false);
      setBookTitle("");
      setBookDesc("");
      setBookFileUrl("");
      setBookCoverUrl("");
      invalidate();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerAiFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiTopic.trim()) {
      toast.error("Enter a subject or academic topic for AI Book Discovery.");
      return;
    }
    setBusy(true);
    try {
      const res = await commerceApi.triggerAiBookFetch({
        topic: aiTopic.trim(),
        institutionType: aiInstType,
        providers: aiProviders,
        maxBooks: aiMaxBooks,
      });
      toast.success(res.message);
      setAiFetchOpen(false);
      setAiTopic("");
      setView("PENDING_AI");
      invalidate();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReviewAction = async (action: "APPROVE" | "REJECT") => {
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const res = await commerceApi.reviewMarketplaceItem(reviewTarget.id, {
        action,
        isFree: reviewIsFree,
        priceNaira: reviewIsFree ? 0 : Number(reviewPriceNaira),
      });
      toast.success(res.message);
      setReviewTarget(null);
      invalidate();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBadBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeTarget || !removeReason.trim()) return;
    setBusy(true);
    try {
      const res = await commerceApi.removeMarketplaceItem(removeTarget.id, {
        reason: removeReason.trim(),
        notifyUploader,
      });
      toast.success(res.message);
      setRemoveTarget(null);
      setRemoveReason("");
      invalidate();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleHardDelete = async (book: MarketplaceBookRow) => {
    const confirmed = await confirmDialog({
      title: "Permanently Delete Item?",
      message: `Permanently delete "${book.title}"? (Allowed only with 0 sales)`,
      confirmLabel: "Delete Permanently",
      variant: "danger",
    });
    if (!confirmed) {
      return;
    }
    setBusy(true);
    try {
      const res = await commerceApi.hardDeleteMarketplaceItem(book.id);
      toast.success(res.message);
      invalidate();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "ALL", label: `All Books (${badges.approved} live)` },
            {
              key: "PENDING_USER",
              label: `Pending User Uploads (${badges.pendingUser})`,
            },
            {
              key: "PENDING_AI",
              label: `AI Book Review Queue (${badges.pendingAi})`,
            },
            { key: "REMOVED", label: `Removed (${badges.removed})` },
          ].map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => {
                setView(b.key as BookSubView);
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer ${
                view === b.key
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search books, authors, code..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 pl-8 pr-3"
            />
          </div>

          <button
            type="button"
            onClick={() => setAiFetchOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 px-3.5 py-2 font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Fetch Books with AI
          </button>

          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add / Sell Book
          </button>
        </div>
      </div>

      {/* Catalog Table */}
      {isError && !data ? (
            <ErrorState
              title="Couldn't load marketplace items"
              error={error}
              onRetry={() => void refetch()}
            />
          ) : isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : !data?.data?.length ? (
        <EmptyState
          icon={BookOpen}
          title="No books match this filter"
          description="Use Fetch Books with AI to discover open-access academic books or click Add / Sell Book to publish directly."
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Title & Author</th>
                  <th className="px-4 py-3">Source / License</th>
                  <th className="px-4 py-3">Scope / Tier</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Sales / DL</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.data.map((book: MarketplaceBookRow) => (
                  <tr key={book.id}>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="font-bold text-slate-900 dark:text-white line-clamp-1">
                        {book.title}
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-400 min-w-0">
                        {book.seller && !book.isPlatformOwned && (
                          <UserAvatar
                            avatarUrl={book.seller.avatarUrl}
                            name={book.seller.fullName}
                            email={book.seller.email}
                            size="xs"
                            className="!h-4 !w-4 !text-[7px]"
                          />
                        )}
                        <span className="truncate">
                          {book.authorName || book.seller?.fullName || "Author"} ·{" "}
                          <span className="font-mono">{book.courseCode}</span>
                        </span>
                      </p>
                      {book.moderationReason && (
                        <p className="mt-0.5 text-[10px] text-rose-500 truncate">
                          Reason: {book.moderationReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {book.isAiFetched ? (
                          <StatusBadge
                            label={`AI · ${book.sourceProvider || "OPEN"}`}
                            tone="violet"
                          />
                        ) : book.isPlatformOwned ? (
                          <StatusBadge label="OFFICIAL PRESS" tone="indigo" />
                        ) : (
                          <StatusBadge label="USER UPLOAD" tone="cyan" />
                        )}
                        {book.licenseType && (
                          <span className="text-[10px] text-slate-400">
                            {book.licenseType}
                            {book.aiQualityScore
                              ? ` · Score ${book.aiQualityScore}/100`
                              : ""}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{book.institutionType}</p>
                      <p className="text-[10px] text-slate-400">
                        {book.visibilityScope.replace(/_/g, " ")}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      {book.isFree ? (
                        <span className="text-emerald-600">FREE</span>
                      ) : (
                        formatNairaFromKobo(book.priceKobo)
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {book.salesCount} / {book.downloadCount}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={book.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={book.encryptedFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:text-indigo-600"
                          title="Preview Source / PDF"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>

                        {book.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewTarget(book);
                              setReviewIsFree(book.isFree);
                              setReviewPriceNaira(
                                Math.round((book.priceKobo || 0) / 100),
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Review
                          </button>
                        )}

                        {book.status !== "REMOVED" && (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(book)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-500 cursor-pointer"
                            title="Remove Bad or Misleading Book"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Takedown
                          </button>
                        )}

                        {book.salesCount === 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleHardDelete(book)}
                            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Permanent Delete (0 sales)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.pagination && (
            <PaginationBar
              page={data.pagination.page}
              totalPages={data.pagination.totalPages}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          )}
        </div>
      )}

      {/* Modal 1: Add / Sell Official Book */}
      <ModalDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title="Add or Sell Book on Public Marketplace"
        subtitle="Publishes immediately under StudentSpark Official Press. 100% of paid sales go to Platform Revenue."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handlePublishPlatformBook} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Book Title *</label>
              <input
                required
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder="e.g. Complete Engineering Mathematics Companion"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Description *</label>
              <textarea
                required
                rows={3}
                value={bookDesc}
                onChange={(e) => setBookDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Author Name</label>
              <input
                value={bookAuthor}
                onChange={(e) => setBookAuthor(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Course / Subject Code</label>
              <input
                value={bookCourseCode}
                onChange={(e) => setBookCourseCode(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Institution Type</label>
              <select
                value={bookInstType}
                onChange={(e) =>
                  setBookInstType(e.target.value as InstitutionType)
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                <option value="UNIVERSITY">University</option>
                <option value="POLYTECHNIC">Polytechnic</option>
                <option value="SECONDARY">Secondary School</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="flex items-end gap-3 pb-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookIsFree}
                  onChange={(e) => setBookIsFree(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Free Book
              </label>
              {!bookIsFree && (
                <div className="flex-1">
                  <label className="block font-semibold mb-1">Price (₦)</label>
                  <input
                    type="number"
                    min={100}
                    value={bookPriceNaira}
                    onChange={(e) => setBookPriceNaira(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-semibold">
                Book File (Upload PDF/EPUB or Paste URL) *
              </label>
              <div className="flex gap-2">
                <input
                  required
                  value={bookFileUrl}
                  onChange={(e) => setBookFileUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingAsset ? "Uploading..." : "Upload PDF"}
                  <input
                    type="file"
                    accept=".pdf,.epub"
                    className="hidden"
                    onChange={(e) =>
                      handleAssetUpload(e.target.files?.[0], "book")
                    }
                  />
                </label>
              </div>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label className="block font-semibold">
                Cover Image (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  value={bookCoverUrl}
                  onChange={(e) => setBookCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0">
                  <Upload className="h-3.5 w-3.5" />
                  Cover Img
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleAssetUpload(e.target.files?.[0], "cover")
                    }
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPublishOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploadingAsset}
              className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Publishing..." : "Publish to Public Marketplace"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal 2: Fetch Books with AI */}
      <ModalDialog
        open={aiFetchOpen}
        onClose={() => setAiFetchOpen(false)}
        title="AI Open-Access Book Discovery"
        subtitle="Fetches verified open-access textbooks from DOAB, OAPEN, Gutendex & Open Library, then queues them in PENDING for SuperAdmin review."
      >
        <form onSubmit={handleTriggerAiFetch} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">
              Academic Subject / Search Topic *
            </label>
            <input
              required
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="e.g. Data Structures Algorithms, Macroeconomics, Physics"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Target Level</label>
              <select
                value={aiInstType}
                onChange={(e) =>
                  setAiInstType(e.target.value as InstitutionType)
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              >
                <option value="UNIVERSITY">University</option>
                <option value="POLYTECHNIC">Polytechnic</option>
                <option value="SECONDARY">Secondary</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Max Books</label>
              <input
                type="number"
                min={2}
                max={12}
                value={aiMaxBooks}
                onChange={(e) => setAiMaxBooks(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1.5">
              Open-Access Sources
            </label>
            <div className="flex flex-wrap gap-2">
              {["DOAB", "OAPEN", "GUTENDEX", "OPEN_LIBRARY"].map((p) => {
                const on = aiProviders.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setAiProviders((prev) =>
                        prev.includes(p)
                          ? prev.filter((x) => x !== p)
                          : [...prev, p],
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 font-bold cursor-pointer ${
                      on
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAiFetchOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {busy ? "Scanning & Verifying..." : "Start AI Book Discovery"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal 3: Review & Approve Pending Book */}
      <ModalDialog
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review Submission · ${reviewTarget?.title || ""}`}
        subtitle={`Source: ${reviewTarget?.sourceProvider || "User Upload"} · License: ${reviewTarget?.licenseType || "Standard"}`}
      >
        {reviewTarget && (
          <div className="space-y-4 text-xs">
            <p className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-300 leading-relaxed">
              {reviewTarget.description}
            </p>
            {reviewTarget.aiReviewNotes && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-3">
                <strong>AI Curator Note (Score {reviewTarget.aiQualityScore ?? "—"}):</strong>{" "}
                {reviewTarget.aiReviewNotes}
              </div>
            )}
            <a
              href={reviewTarget.encryptedFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-indigo-600 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Original Book File to Inspect
            </a>

            <div className="flex items-center gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={reviewIsFree}
                  onChange={(e) => setReviewIsFree(e.target.checked)}
                />
                Publish as Free
              </label>
              {!reviewIsFree && (
                <div className="flex items-center gap-2">
                  <span>Price (₦):</span>
                  <input
                    type="number"
                    min={100}
                    value={reviewPriceNaira}
                    onChange={(e) => setReviewPriceNaira(Number(e.target.value))}
                    className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewAction("REJECT")}
                className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewAction("APPROVE")}
                className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                Approve & Publish Live
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Modal 4: Bad / Misleading Book Takedown */}
      <ModalDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={`Takedown "${removeTarget?.title || ""}"`}
        subtitle="Immediately hides this book from the public marketplace and school shelves while preserving existing buyer receipts."
      >
        <form onSubmit={handleRemoveBadBook} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">
              Takedown Reason (Misleading, Copyright, Corrupt PDF, Spam) *
            </label>
            <textarea
              required
              rows={3}
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              placeholder="Explain why this material violates marketplace standards..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={notifyUploader}
              onChange={(e) => setNotifyUploader(e.target.checked)}
            />
            Notify the uploader why this book was removed
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRemoveTarget(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              {busy ? "Removing..." : "Confirm Takedown"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
