"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { featureGatesApi, gateHint, type GatedFeature } from "@/lib/api/feature-gates.api";
import { isHandledLimitError } from "@/lib/api/enforcement-events";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  GraduationCap,
  Lock,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { elibraryApi } from "@/lib/api/student-social-campus.api";
import { studentNotesApi } from "@/lib/api/student-core.api";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError, WEB_API_BASE_URL, webApiClient } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { launchPaystackCheckout } from "@/lib/utils/paystack-web";
import { StudyAudioPlayer } from "@/components/study/StudyAudioPlayer";
import { SimpleMarkdown, stripMarkdown } from "@/components/study/SimpleMarkdown";
import { ProtectedPdfViewer } from "@/components/elibrary/ProtectedPdfViewer";
import { ModalDialog } from "@/components/ui/ModalDialog";

function ELibraryContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const accessToken = useWebAuthStore((s) => s.accessToken);
  const userId = user?.id;
  const isIndependent = !user?.schoolId;
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [shelf, setShelf] = useState<
    "PUBLIC_MARKETPLACE" | "INSTITUTION_SCOPED" | "COURSE_OR_CLASS" | "DOWNLOADED" | "MY_UPLOADS"
  >("PUBLIC_MARKETPLACE");

  useEffect(() => {
    if (
      isIndependent &&
      (shelf === "INSTITUTION_SCOPED" || shelf === "COURSE_OR_CLASS")
    ) {
      setShelf("PUBLIC_MARKETPLACE");
    }
  }, [isIndependent, shelf]);
  const [search, setSearch] = useState("");
  const [instFilter, setInstFilter] = useState<"ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY">("ALL");
  const [matFilter, setMatFilter] = useState<string>("ALL");
  const [freeOnly, setFreeOnly] = useState(false);
  const [confirmPurchaseBook, setConfirmPurchaseBook] = useState<any | null>(null);
  const [offlineBooks, setOfflineBooks] = useState<any[]>([]);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [upTitle, setUpTitle] = useState("");
  const [upDesc, setUpDesc] = useState("");
  const [upAuthor, setUpAuthor] = useState("");
  const [upCourse, setUpCourse] = useState("");
  const [upInstType, setUpInstType] = useState<"UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "ALL">(
    () => {
      const t = String(user?.institutionType || "").toUpperCase();
      if (t === "POLYTECHNIC") return "POLYTECHNIC";
      if (t === "UNIVERSITY") return "UNIVERSITY";
      if (!user?.schoolId) return "ALL";
      return isTertiary ? "UNIVERSITY" : "SECONDARY";
    },
  );
  const [upVisibilityScope, setUpVisibilityScope] = useState<
    "COURSE_OR_CLASS" | "DEPARTMENT_OR_FACULTY" | "SCHOOL_WIDE" | "PUBLIC_MARKETPLACE"
  >("COURSE_OR_CLASS");
  const [upMaterialType, setUpMaterialType] = useState<
    "LECTURE_HANDOUT" | "BOOK" | "PRACTICAL_MANUAL" | "OTHER"
  >("LECTURE_HANDOUT");
  // "Other": the publisher's own type, e.g. Novel, Story book, Literature.
  const [upOtherType, setUpOtherType] = useState("");
  const [upIsFree, setUpIsFree] = useState(true);
  const [upPriceNaira, setUpPriceNaira] = useState("500");
  const [upPageCount, setUpPageCount] = useState("32");
  const [upClassId, setUpClassId] = useState("");
  const [upSubjectId, setUpSubjectId] = useState("");
  const [upPdfFile, setUpPdfFile] = useState<File | null>(null);
  const [uploadingBook, setUploadingBook] = useState(false);

  const upperRole = String(user?.role || "").toUpperCase();
  const isEducatorOrAdmin = upperRole === "TEACHER" || upperRole === "SCHOOL_ADMIN";

  const { data: teacherClasses = [] } = useQuery({
    queryKey: ["web", "elibrary", "teacher-classes"],
    queryFn: () => teacherPortalApi.classes(),
    enabled: uploadModalOpen && upperRole === "TEACHER",
  });
  const { data: teacherCourses = [] } = useQuery({
    queryKey: ["web", "elibrary", "teacher-courses"],
    queryFn: () => teacherPortalApi.courses(),
    enabled: uploadModalOpen && upperRole === "TEACHER",
  });
  const { data: adminHierarchy } = useQuery({
    queryKey: ["web", "elibrary", "admin-hierarchy", user?.schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(user!.schoolId!),
    enabled: uploadModalOpen && upperRole === "SCHOOL_ADMIN" && Boolean(user?.schoolId),
  });

  const selectableClasses: any[] =
    upperRole === "TEACHER"
      ? teacherClasses
      : upperRole === "SCHOOL_ADMIN"
        ? adminHierarchy?.allClasses || []
        : [];
  const selectableSubjects: any[] =
    upperRole === "TEACHER"
      ? teacherCourses
      : upperRole === "SCHOOL_ADMIN"
        ? adminHierarchy?.allSubjects || []
        : [];

  // Institution default: set once each time the dialog opens, so the user's own choice sticks.
  const instDefaultedRef = useRef(false);
  useEffect(() => {
    if (!uploadModalOpen) {
      instDefaultedRef.current = false;
      return;
    }
    if (instDefaultedRef.current) return;
    instDefaultedRef.current = true;
    const t = String(user?.institutionType || "").toUpperCase();
    if (t === "POLYTECHNIC") setUpInstType("POLYTECHNIC");
    else if (t === "UNIVERSITY") setUpInstType("UNIVERSITY");
    else if (user?.schoolId && !isTertiary) setUpInstType("SECONDARY");
  }, [uploadModalOpen, user?.institutionType, user?.schoolId, isTertiary]);

  useEffect(() => {
    if (uploadModalOpen) {
      if (!upAuthor && user?.fullName) {
        setUpAuthor(user.fullName);
      }

      if (isIndependent && upVisibilityScope !== "PUBLIC_MARKETPLACE") {
        setUpVisibilityScope("PUBLIC_MARKETPLACE");
      } else if (!isTertiary && upVisibilityScope === "DEPARTMENT_OR_FACULTY") {
        setUpVisibilityScope("COURSE_OR_CLASS");
      }
      if (!upClassId && selectableClasses.length > 0) {
        setUpClassId(selectableClasses[0].id);
      }
    }
  }, [
    uploadModalOpen,
    user?.fullName,
    isIndependent,
    isTertiary,
    upAuthor,
    upVisibilityScope,
    upClassId,
    selectableClasses,
  ]);

  // DRM Reader State
  const [readerDrm, setReaderDrm] = useState<any>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [readerTheme, setReaderTheme] = useState<"light" | "sepia" | "dark">("light");
  const [fontSize, setFontSize] = useState(15);
  const [readerViewMode, setReaderViewMode] = useState<"AUTO" | "DOCUMENT" | "NOTES">("AUTO");
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfOfflineReady, setPdfOfflineReady] = useState(false);
  const [loadingPdfBlob, setLoadingPdfBlob] = useState(false);
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorDrawerOpen, setTutorDrawerOpen] = useState(false);
  const [tutorMessages, setTutorMessages] = useState<
    Array<{ role: "user" | "assistant"; content: string }>
  >([]);
  const [bookTutorHydratedKey, setBookTutorHydratedKey] = useState("");
  const [askingTutor, setAskingTutor] = useState(false);
  const [revealedCheckpoints, setRevealedCheckpoints] = useState<Record<number, boolean>>({});

  const bookTutorStorageKey = useMemo(
    () =>
      userId && readerDrm?.bookId
        ? `studentspark_booktutor_${userId}_${readerDrm.bookId}`
        : "",
    [userId, readerDrm?.bookId],
  );

  useEffect(() => {
    if (!bookTutorStorageKey) {
      setBookTutorHydratedKey("");
      return;
    }
    try {
      const raw = localStorage.getItem(bookTutorStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        setTutorMessages(Array.isArray(parsed) ? parsed : []);
      } else {
        setTutorMessages([]);
      }
    } catch {
      setTutorMessages([]);
    } finally {
      setBookTutorHydratedKey(bookTutorStorageKey);
    }
  }, [bookTutorStorageKey]);

  useEffect(() => {
    if (!bookTutorStorageKey || bookTutorHydratedKey !== bookTutorStorageKey) return;
    try {
      localStorage.setItem(
        bookTutorStorageKey,
        JSON.stringify(tutorMessages.slice(-50)),
      );
    } catch {
      // Ignore quota errors
    }
  }, [bookTutorStorageKey, bookTutorHydratedKey, tutorMessages]);

  const closeReader = () => {
    setReaderDrm(null);
    setReaderViewMode("AUTO");
    setTutorDrawerOpen(false);
    setRevealedCheckpoints({});
  };

  useEffect(() => {
    if (!readerDrm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeReader();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [readerDrm]);

  useEffect(() => {
    let cancelled = false;

    if (!readerDrm?.attachedFileUrl || !readerDrm?.bookId) {
      setPdfBytes(null);
      setPdfOfflineReady(false);
      setLoadingPdfBlob(false);
      return;
    }

    const loadPdf = async () => {
      setLoadingPdfBlob(true);
      const cached = await elibraryApi.getOfflinePdf(userId, readerDrm.bookId).catch(() => null);
      if (cached && cached.byteLength > 0 && !cancelled) {
        setPdfBytes(cached);
        setPdfOfflineReady(true);
        setLoadingPdfBlob(false);
        return;
      }

      try {
        const res = await fetch(
          `${WEB_API_BASE_URL}/marketplace/items/${encodeURIComponent(readerDrm.bookId)}/reader-file`,
          {
            headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
          },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        await elibraryApi.saveOfflinePdf(userId, readerDrm.bookId, buf.slice(0)).catch(() => undefined);
        if (!cancelled) {
          setPdfBytes(buf);
          setPdfOfflineReady(true);
        }
      } catch {
        if (!cancelled) {
          setPdfBytes(null);
          setPdfOfflineReady(false);
        }
      } finally {
        if (!cancelled) setLoadingPdfBlob(false);
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
    };
  }, [readerDrm?.bookId, readerDrm?.attachedFileUrl, accessToken, userId]);

  useEffect(() => {
    void elibraryApi.getOfflineBooks(userId).then(setOfflineBooks);
  }, [userId]);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["web", "elibrary", shelf, search],
    queryFn: () => elibraryApi.list({ shelf, search }),
    enabled: shelf !== "DOWNLOADED",
  });

  const openBookReader = async (book: any) => {
    try {
      let drm: any = null;
      try {
        drm = await elibraryApi.readerAccess(book.id, userId);
        await elibraryApi.saveOffline(userId, book, drm);
        setOfflineBooks(await elibraryApi.getOfflineBooks(userId));
      } catch (err) {
        drm = await elibraryApi.getOfflineDrm(userId, book.id);
        if (!drm) throw err;
        // Older offline copies held generic template chapters (not the real book): drop them.
        if (drm.chaptersStatus !== "READY" && (drm.chapters?.length || 0) > 1) drm = { ...drm, chapters: [] };
      }
      setReaderDrm(drm);
      setChapterIdx(0);
      setTutorDrawerOpen(false);
      setRevealedCheckpoints({});
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  // What the chosen shelf needs (super admin rule: plan / credits / free).
  const { data: publishGates } = useQuery({
    queryKey: ["web", "gates", "publish"],
    queryFn: () => featureGatesApi.status(["publish_public", "publish_campus", "publish_class"]),
    enabled: uploadModalOpen,
    staleTime: 30_000,
  });
  const publishFeature: GatedFeature =
    upVisibilityScope === "PUBLIC_MARKETPLACE"
      ? "publish_public"
      : upVisibilityScope === "COURSE_OR_CLASS"
        ? "publish_class"
        : "publish_campus";
  const publishHint = gateHint(publishGates?.[publishFeature], "upload");

  // Notification links: /app/elibrary?bookId=… opens that book.
  const linkBookId = searchParams.get("bookId");
  const linkedBookRef = useRef("");
  useEffect(() => {
    if (!linkBookId || !userId || linkedBookRef.current === linkBookId) return;
    linkedBookRef.current = linkBookId;
    const known = (items as any[]).find((b) => b?.id === linkBookId);
    void openBookReader(known || { id: linkBookId });
    // Kept-alive page (cacheComponents): forget the link when hidden so the same link works again.
    return () => {
      linkedBookRef.current = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkBookId, userId]);

  const handleAskReaderTutor = async (questionOverride?: string) => {
    const q = (questionOverride ?? tutorQuestion).trim();
    if (!q || !readerDrm || askingTutor) return;
    if (!questionOverride) setTutorQuestion("");
    const activeCh = readerDrm?.chapters?.[chapterIdx];
    const nextHistory = [...tutorMessages, { role: "user" as const, content: q }];
    setTutorMessages(nextHistory);
    setAskingTutor(true);
    try {
      const contextSnippet = stripMarkdown(
        activeCh?.content || activeCh?.summary || readerDrm.title || "",
      ).slice(0, 6000);
      const res = await studentNotesApi.askAiTutor({
        question: q,
        contextText: contextSnippet || readerDrm.title,
        chatHistory: nextHistory.slice(-6),
      });
      setTutorMessages([
        ...nextHistory,
        { role: "assistant", content: res.answer },
      ]);
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setAskingTutor(false);
    }
  };

  const proceedBuyOrOpen = async (book: any) => {
    setConfirmPurchaseBook(null);
    if (book.isFree || book.isPurchased) {
      await openBookReader(book);
      return;
    }

    try {
      const init = await elibraryApi.initPurchase(book.id, userId);
      if (init.status === "FREE_ACCESS_GRANTED" || init.status === "ALREADY_PURCHASED") {
        await openBookReader(book);
        return;
      }

      await launchPaystackCheckout({
        key: init.paystackPublicKey,
        email: user?.email,
        amountKobo: Number(init.priceKobo || book.priceKobo || 0),
        reference: init.paystackReference,
        // Lets the server unlock the book from Paystack's webhook if the tab closes before confirming.
        metadata: { purpose: "book_purchase", itemId: book.id, buyerId: userId },
        onSuccess: async (ref) => {
          try {
            await elibraryApi.verifyPurchase(book.id, ref, userId);
          } catch (err) {
            toast.error(`${extractWebApiError(err)} If you were charged, the book will unlock shortly. Reference: ${ref}`);
            return;
          }
          toast.success("Book unlocked!");
          await queryClient.invalidateQueries({ queryKey: ["web", "elibrary"] });
          await openBookReader(book);
        },
        onCancel: () => toast.info("Checkout cancelled."),
      });
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleBuyOrOpen = async (book: any) => {
    if (!book.isFree && !book.isPurchased) {
      setConfirmPurchaseBook(book);
      return;
    }
    await proceedBuyOrOpen(book);
  };

  const offlineIdSet = useMemo(
    () => new Set(offlineBooks.map((b: any) => b.id)),
    [offlineBooks],
  );

  const displayedBooks = useMemo(() => {
    const raw = shelf === "DOWNLOADED" ? offlineBooks : items;
    return raw.filter((book: any) => {
      if (instFilter !== "ALL") {
        const bInst = String(book.institutionType || "").toUpperCase();
        if (bInst && bInst !== "ALL" && bInst !== instFilter) return false;
      }
      if (matFilter !== "ALL") {
        const bMat = String(book.materialType || book.format || "").toUpperCase();
        if (matFilter === "OTHERS") {
          if (["BOOK", "LECTURE_HANDOUT", "PRACTICAL_MANUAL"].includes(bMat) || bMat.includes("PAST")) return false;
        } else if (!bMat.includes(matFilter)) return false;
      }
      if (freeOnly && !book.isFree) return false;
      return true;
    });
  }, [shelf, offlineBooks, items, instFilter, matFilter, freeOnly]);
  const activeChapter = readerDrm?.chapters?.[chapterIdx];
  const hasAttachedFile = Boolean(readerDrm?.attachedFileUrl);
  const isAttachmentPlaceholder = Boolean(
    activeChapter?.content &&
      /^(Attached File:|Course handout material attached:)/i.test(
        String(activeChapter.content).trim(),
      ),
  );
  // Chapters are built from the book's own PDF; while that runs, re-check every 20s (PDF view works meanwhile).
  useEffect(() => {
    if (!readerDrm?.bookId || readerDrm.chaptersStatus !== "PROCESSING") return;
    const t = setTimeout(async () => {
      try {
        const fresh = await elibraryApi.readerAccess(readerDrm.bookId, userId);
        setReaderDrm((cur: any) => (cur?.bookId === fresh?.bookId ? fresh : cur));
      } catch {
        // keep showing the PDF
      }
    }, 20_000);
    return () => clearTimeout(t);
  }, [readerDrm, userId]);

  const showingDocumentView =
    hasAttachedFile &&
    (readerViewMode === "DOCUMENT" ||
      (readerViewMode === "AUTO" &&
        (isAttachmentPlaceholder ||
          !activeChapter?.content?.trim() ||
          String(activeChapter.content).trim() === String(readerDrm?.title || "").trim())));

  const readerPalette =
    readerTheme === "sepia"
      ? "bg-[#fbf0d9] text-[#3f2c1d]"
      : readerTheme === "dark"
        ? "bg-[#090d16] text-slate-100"
        : "bg-white text-slate-900";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            E-Library &amp; Bookstore
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isIndependent
              ? "Browse textbooks, revision guides & offline DRM books with TTS audio and AI Tutor."
              : isTertiary
                ? "Browse textbooks, campus handouts & offline DRM books with TTS audio and AI Tutor."
                : "Browse school textbooks, revision guides & offline DRM books with TTS audio and AI Tutor."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div data-tour="library-search" className="relative w-full sm:w-64">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isTertiary ? "Search books or course codes..." : "Search books or subject codes..."}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <button
            data-tour="library-publish"
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Publish Book
          </button>
        </div>
      </div>

      {/* Responsive Shelves & Filters */}
      <div className="space-y-3">
        <div data-tour="library-shelves" className="flex gap-2 overflow-x-auto pb-1">
          {[
            { id: "PUBLIC_MARKETPLACE" as const, label: "Public Marketplace" },
            ...(!isIndependent
              ? [
                  { id: "INSTITUTION_SCOPED" as const, label: "My School" },
                  { id: "COURSE_OR_CLASS" as const, label: isTertiary ? "My Courses" : "My Class" },
                ]
              : []),
            { id: "MY_UPLOADS" as const, label: "My Uploads" },
            { id: "DOWNLOADED" as const, label: `Offline (${offlineBooks.length})` },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setShelf(s.id)}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                shelf === s.id
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "ALL", label: isIndependent ? "All Levels" : "All Campuses" },
                { id: "UNIVERSITY", label: "University" },
                { id: "POLYTECHNIC", label: "Polytechnic" },
                { id: "SECONDARY", label: "Secondary / JAMB" },
              ] as const
            ).map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setInstFilter(it.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  instFilter === it.id
                    ? "bg-slate-900 text-white dark:bg-indigo-600"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                <GraduationCap className="h-3 w-3" />
                {it.label}
              </button>
            ))}
          </div>

          <div data-tour="library-types" className="flex flex-wrap items-center gap-1">
            {[
              { id: "ALL", label: "All Materials" },
              { id: "BOOK", label: "Textbooks" },
              { id: "LECTURE_HANDOUT", label: "Handouts" },
              { id: "PRACTICAL_MANUAL", label: "Practicals" },
              { id: "PAST", label: "Past Questions" },
              { id: "OTHERS", label: "Novels & Others" },
            ].map((mt) => (
              <button
                key={mt.id}
                type="button"
                onClick={() => setMatFilter(mt.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                  matFilter === mt.id
                    ? "bg-violet-600 text-white"
                    : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
              >
                {mt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFreeOnly((f) => !f)}
            className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
              freeOnly
                ? "bg-emerald-600 text-white"
                : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
            }`}
          >
            {freeOnly ? "✓ Free Only" : "Free Only"}
          </button>
        </div>
      </div>

      {isLoading && shelf !== "DOWNLOADED" ? (
        <p className="py-12 text-center text-xs text-slate-400">Loading books...</p>
      ) : displayedBooks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
          <BookOpen className="mx-auto h-9 w-9 text-indigo-400 mb-2" />
          No books found matching this shelf and filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayedBooks.map((book: any) => {
            const isSavedOffline = offlineIdSet.has(book.id);
            return (
              <div
                key={book.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs flex flex-col justify-between gap-4 text-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex gap-3">
                    {book.coverUrl ? (
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="h-24 w-18 shrink-0 rounded-xl object-cover bg-slate-100"
                      />
                    ) : (
                      <div className="flex h-24 w-18 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600">
                        <BookOpen className="h-7 w-7" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                          {book.courseCode || book.format || "E-BOOK"}
                        </span>
                        {book.pageCount && (
                          <span className="text-[10px] text-slate-400">
                            · {book.pageCount} pp
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1.5 text-sm font-bold line-clamp-2">{book.title}</h2>
                      <p className="mt-0.5 text-slate-500 truncate">{book.authorName}</p>
                      <p className="mt-1 font-extrabold text-emerald-600 dark:text-emerald-400">
                        {book.isFree ? "FREE" : `₦${book.priceNaira || (book.priceKobo || 0) / 100}`}
                      </p>
                    </div>
                  </div>
                  {book.description && (
                    <p className="line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {stripMarkdown(book.description)}
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBuyOrOpen(book)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                  >
                    {book.isFree || book.isPurchased ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Read Book
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Unlock via Paystack
                      </>
                    )}
                  </button>
                  {isSavedOffline ? (
                    <button
                      type="button"
                      title="Remove from Offline storage"
                      onClick={async () => {
                        await elibraryApi.removeOffline(userId, book.id);
                        setOfflineBooks(await elibraryApi.getOfflineBooks(userId));
                        toast.success("Removed from offline shelf.");
                      }}
                      className="rounded-xl border border-rose-200 dark:border-rose-800 px-3 py-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (book.isFree || book.isPurchased) ? (
                    <button
                      type="button"
                      title="Save for Offline reading"
                      onClick={async () => {
                        try {
                          const drm = await elibraryApi.readerAccess(book.id, userId);
                          await elibraryApi.saveOffline(userId, book, drm);
                          setOfflineBooks(await elibraryApi.getOfflineBooks(userId));
                          toast.success(`Saved "${book.title}" for offline reading!`);
                        } catch (err) {
                          toast.error(extractWebApiError(err));
                        }
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Purchase Confirmation Modal */}
      <ModalDialog
        open={Boolean(confirmPurchaseBook)}
        onClose={() => setConfirmPurchaseBook(null)}
        title="Unlock Book Material"
        subtitle="Proceed to Paystack to permanently unlock full offline DRM access."
        maxWidthClass="max-w-sm"
      >
        {confirmPurchaseBook && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
              <p className="font-extrabold text-sm">{confirmPurchaseBook.title}</p>
              <p className="text-slate-500">{confirmPurchaseBook.authorName}</p>
              <p className="pt-1 font-mono text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                ₦{confirmPurchaseBook.priceNaira || (confirmPurchaseBook.priceKobo || 0) / 100}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPurchaseBook(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void proceedBuyOrOpen(confirmPurchaseBook)}
                className="rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer"
              >
                Pay via Paystack
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Fullscreen Responsive DRM Reader Modal */}
      {readerDrm && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0B1120] px-4 py-3 text-white text-xs">
            <div className="min-w-0">
              <p className="truncate font-bold text-sm">{readerDrm.title}</p>
              <p className="truncate text-[10px] text-amber-300">
                Licensed to: {readerDrm.watermarkText}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTutorDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold cursor-pointer transition-colors ${
                  tutorDrawerOpen
                    ? "bg-white text-indigo-700"
                    : "bg-indigo-600 text-white hover:bg-indigo-500"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Ask AI Tutor</span>
              </button>
              <select
                value={readerTheme}
                onChange={(e) => setReaderTheme(e.target.value as any)}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold"
              >
                <option value="light">Light</option>
                <option value="sepia">Sepia</option>
                <option value="dark">Dark</option>
              </select>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.max(12, f - 1))}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 font-bold cursor-pointer"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.min(24, f + 1))}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 font-bold cursor-pointer"
              >
                A+
              </button>
              <button
                type="button"
                onClick={closeReader}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                aria-label="Close reader"
              >
                <X className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-4 sm:p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeReader();
            }}
          >
            <div
              className={`mx-auto max-w-4xl rounded-3xl p-5 sm:p-8 shadow-2xl space-y-5 select-none ${readerPalette}`}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {hasAttachedFile && readerDrm.chapters?.length > 0 && !isAttachmentPlaceholder ? (
                  <div className="flex gap-1.5 rounded-xl border border-current/15 p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setReaderViewMode("DOCUMENT")}
                      className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                        showingDocumentView ? "bg-indigo-600 text-white" : ""
                      }`}
                    >
                      PDF Document
                    </button>
                    <button
                      type="button"
                      onClick={() => setReaderViewMode("NOTES")}
                      className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                        !showingDocumentView ? "bg-indigo-600 text-white" : ""
                      }`}
                    >
                      Chapters
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">
                    <Lock className="h-3 w-3" />
                    {showingDocumentView ? "Protected PDF Viewer" : activeChapter?.title || readerDrm.title}
                  </span>
                )}

                <button
                  type="button"
                  onClick={closeReader}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-current/20 px-3.5 py-1.5 text-xs font-bold hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancel
                </button>
              </div>

              {showingDocumentView && readerDrm.chaptersStatus === "PROCESSING" ? (
                <p className="text-center text-xs opacity-70">
                  Chapters are being prepared from this book. Read the PDF meanwhile; they&apos;ll appear shortly.
                </p>
              ) : null}
              {showingDocumentView ? (
                <ProtectedPdfViewer
                  pdfData={pdfBytes}
                  loading={loadingPdfBlob}
                  offlineCached={pdfOfflineReady}
                  watermarkText={
                    readerDrm.watermarkText || user?.email || "StudentSpark DRM Protected"
                  }
                  title={readerDrm.title}
                  readerTheme={readerTheme}
                />
              ) : readerDrm.chapters?.length > 0 ? (
                <>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {readerDrm.chapters.map((ch: any, idx: number) => (
                      <button
                        key={ch.id || idx}
                        type="button"
                        onClick={() => {
                          setChapterIdx(idx);
                          setRevealedCheckpoints({});
                        }}
                        className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          idx === chapterIdx
                            ? "bg-indigo-600 text-white"
                            : "border border-current/20"
                        }`}
                      >
                        Ch {ch.chapterNumber}: {ch.title}
                      </button>
                    ))}
                  </div>

                  {activeChapter && (
                    <div className="space-y-4">
                      <StudyAudioPlayer
                        text={activeChapter.content || activeChapter.summary || ""}
                        title={`Listen · ${activeChapter.title}`}
                        readerTheme={readerTheme}
                      />
                      <h2 className="text-xl font-extrabold">{activeChapter.title}</h2>
                      {activeChapter.summary &&
                        activeChapter.summary.trim() !==
                          (activeChapter.content || "").trim() && (
                          <div className="rounded-2xl border border-current/15 bg-current/[0.03] px-4 py-3 text-xs opacity-90">
                            <SimpleMarkdown content={activeChapter.summary} inheritFontSize />
                          </div>
                        )}
                      <div style={{ fontSize }}>
                        <SimpleMarkdown
                          content={activeChapter.content || activeChapter.summary || ""}
                          inheritFontSize
                        />
                      </div>

                      {Array.isArray(activeChapter.keyPoints) &&
                        activeChapter.keyPoints.length > 0 && (
                          <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/10 p-4 space-y-2 text-xs">
                            <p className="font-extrabold flex items-center gap-1.5 text-indigo-600 dark:text-indigo-300">
                              <Sparkles className="h-4 w-4" />
                              High-Yield Exam Takeaways
                            </p>
                            <ul className="list-disc pl-5 space-y-1">
                              {activeChapter.keyPoints.map((pt: string, pIdx: number) => (
                                <li key={pIdx}>{stripMarkdown(pt)}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                      {Array.isArray(activeChapter.selfCheckQuestions) &&
                        activeChapter.selfCheckQuestions.length > 0 && (
                          <div className="space-y-2.5 pt-2 text-xs">
                            <p className="font-extrabold uppercase tracking-wider opacity-75">
                              Self-Check Checkpoints
                            </p>
                            {activeChapter.selfCheckQuestions.map((sc: any, scIdx: number) => {
                              const open = Boolean(revealedCheckpoints[scIdx]);
                              return (
                                <div
                                  key={scIdx}
                                  className="rounded-2xl border border-current/15 p-3.5 space-y-2"
                                >
                                  <p className="font-bold">
                                    Q{scIdx + 1}: {stripMarkdown(sc.question)}
                                  </p>
                                  {open && (
                                    <div className="rounded-xl bg-indigo-500/10 p-3">
                                      <SimpleMarkdown content={`**Marking Guide:** ${sc.answer}`} />
                                    </div>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRevealedCheckpoints((prev) => ({
                                        ...prev,
                                        [scIdx]: !prev[scIdx],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer"
                                  >
                                    {open ? (
                                      <>
                                        <ChevronUp className="h-3.5 w-3.5" />
                                        Hide Answer
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                        Reveal Answer &amp; Notes
                                      </>
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  )}
                </>
              ) : (
                <p className="py-10 text-center text-xs opacity-70">
                  No readable chapters attached to this item.
                </p>
              )}
            </div>
          </div>

          {/* Always-visible Floating Ask AI Tutor Button */}
          {!tutorDrawerOpen && (
            <button
              type="button"
              onClick={() => setTutorDrawerOpen(true)}
              className="fixed bottom-6 right-6 z-[60] inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-3 text-xs font-extrabold text-white shadow-xl hover:bg-indigo-500 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Ask AI Tutor</span>
            </button>
          )}

          {/* Slide-Over Ask AI Tutor Drawer (always accessible without scrolling) */}
          {tutorDrawerOpen && (
            <div className="fixed inset-y-0 right-0 z-[70] flex w-full max-w-md flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    Ask AI Tutor
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {activeChapter ? `Ch. ${activeChapter.chapterNumber}: ${activeChapter.title}` : readerDrm.title}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {tutorMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTutorMessages([])}
                      className="rounded-lg px-2 py-1 text-[11px] font-bold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-500 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTutorDrawerOpen(false)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 cursor-pointer"
                    aria-label="Close AI Tutor drawer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
                {tutorMessages.length === 0 ? (
                  <div className="space-y-3 py-6">
                    <p className="text-center text-slate-500">
                      Ask anything about this chapter or tap a quick prompt below:
                    </p>
                    <div className="flex flex-col gap-2">
                      {[
                        "Summarize this chapter clearly",
                        "Explain the core concepts step-by-step",
                        "Quiz me with 3 likely exam questions",
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => void handleAskReaderTutor(prompt)}
                          className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-2 text-left font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 cursor-pointer"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  tutorMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                          msg.role === "user"
                            ? "bg-indigo-600 text-white"
                            : "border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        {msg.role === "assistant" ? (
                          <SimpleMarkdown content={msg.content} />
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  ))
                )}
                {askingTutor && (
                  <p className="font-semibold text-indigo-500">AI Tutor is thinking...</p>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskReaderTutor();
                }}
                className="flex gap-2 border-t border-slate-200 dark:border-slate-800 p-3 text-xs"
              >
                <input
                  value={tutorQuestion}
                  onChange={(e) => setTutorQuestion(e.target.value)}
                  placeholder="Ask about this chapter..."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={askingTutor || !tutorQuestion.trim()}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Ask
                </button>
              </form>
            </div>
          )}
        </div>
      )}
      {/* Upload Book Modal (Full parity with mobile Publish to E-Library modal) */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/75" onClick={() => setUploadModalOpen(false)} />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!upTitle.trim() || !upDesc.trim()) {
                toast.error("Please provide a title and description for the material.");
                return;
              }
              if (upPdfFile && upPdfFile.size > 15 * 1024 * 1024) {
                toast.error("File exceeds the 15 MB limit. Please select a smaller document.");
                return;
              }
              setUploadingBook(true);
              try {
                let fileBase64: string | undefined;
                if (upPdfFile) {
                  fileBase64 = await new Promise<string>((res, rej) => {
                    const r = new FileReader();
                    r.onload = () => {
                      const s = String(r.result || "");
                      res(s.includes(",") ? s.split(",")[1] : s);
                    };
                    r.onerror = rej;
                    r.readAsDataURL(upPdfFile);
                  });
                }
                const ext = (upPdfFile?.name?.split(".").pop() || "PDF").toUpperCase();
                const inferredFormat = ["PDF", "DOC", "DOCX", "PPT", "PPTX", "EPUB"].includes(ext)
                  ? ext
                  : "PDF";
                const parsedPrice = parseFloat(upPriceNaira);
                const priceKobo = upIsFree
                  ? 0
                  : Math.round((Number.isNaN(parsedPrice) || parsedPrice < 0 ? 500 : parsedPrice) * 100);

                await webApiClient.post("/marketplace/items", {
                  title: upTitle.trim(),
                  description: upDesc.trim(),
                  authorName: upAuthor.trim() || undefined,
                  courseCode: upCourse.trim().toUpperCase() || "GENERAL",
                  institutionType: upInstType,
                  visibilityScope: upVisibilityScope,
                  materialType: upMaterialType === "OTHER" ? upOtherType.trim() || "OTHER" : upMaterialType,
                  isFree: upIsFree,
                  priceKobo,
                  pageCount: parseInt(upPageCount, 10) || 24,
                  format: inferredFormat,
                  classId:
                    upVisibilityScope === "COURSE_OR_CLASS"
                      ? upClassId || undefined
                      : undefined,
                  subjectId:
                    upVisibilityScope === "COURSE_OR_CLASS"
                      ? upSubjectId || undefined
                      : undefined,
                  fileBase64,
                  fileName: upPdfFile?.name,
                  fileSize: upPdfFile?.size,
                });
                const targetTab =
                  upVisibilityScope === "PUBLIC_MARKETPLACE"
                    ? "PUBLIC_MARKETPLACE"
                    : upVisibilityScope === "COURSE_OR_CLASS"
                      ? "COURSE_OR_CLASS"
                      : "INSTITUTION_SCOPED";
                toast.success("Material published to E-Library shelf!");
                setUploadModalOpen(false);
                setUpTitle("");
                setUpDesc("");
                setUpCourse("");
                setUpPdfFile(null);
                setSearch("");
                setShelf(targetTab);
                await queryClient.invalidateQueries({ queryKey: ["web", "elibrary"] });
                void queryClient.invalidateQueries({ queryKey: ["web", "gates", "publish"] });
              } catch (err) {
                // Plan / credits prompts are shown by the enforcement modal.
                if (!isHandledLimitError(err)) toast.error(extractWebApiError(err));
              } finally {
                setUploadingBook(false);
              }
            }}
            className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                  {isTertiary ? "Publish to E-Library" : "Publish School Book or Handout"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {isTertiary
                    ? "Share course handouts or textbooks with students"
                    : "Share class notes, study guides, or school textbooks with students"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Material Title *
                </label>
                <input
                  required
                  value={upTitle}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder={
                    isTertiary
                      ? "e.g. CSC 201: Data Structures Handout"
                      : "e.g. SS 2 Physics: Mechanics & Optics Guide"
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    {isTertiary ? "Course / Subject Code *" : "Subject Code *"}
                  </label>
                  <input
                    value={upCourse}
                    onChange={(e) => setUpCourse(e.target.value.toUpperCase())}
                    placeholder={isTertiary ? "e.g. CSC 201" : "e.g. PHY-SS2 or BST"}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    {isTertiary ? "Author / Lecturer Name" : "Author / Teacher Name"}
                  </label>
                  <input
                    value={upAuthor}
                    onChange={(e) => setUpAuthor(e.target.value)}
                    placeholder={isTertiary ? "e.g. Dr. A. E. Okonjo" : "e.g. Mr. Emmanuel Success"}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5"
                  />
                </div>
              </div>

              {/* Target Institution Type — shown only for Tertiary or Independent users */}
              {(isTertiary || !user?.schoolId) && (
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200">
                    Target Institution Type
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: "University", val: "UNIVERSITY" as const },
                      { label: "Polytechnic", val: "POLYTECHNIC" as const },
                      { label: "Secondary", val: "SECONDARY" as const },
                      { label: "All levels", val: "ALL" as const },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setUpInstType(opt.val)}
                        className={`rounded-xl border py-2 font-bold cursor-pointer transition ${
                          upInstType === opt.val
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Library Shelf / Visibility Scope */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Publish Destination Shelf
                </label>
                <div className="space-y-1.5">
                  {(isIndependent
                    ? [
                        {
                          label: "Public Marketplace (All learners nationwide)",
                          val: "PUBLIC_MARKETPLACE" as const,
                        },
                      ]
                    : isTertiary
                    ? [
                        {
                          label: "My Course / Level Shelf (For students in selected class)",
                          val: "COURSE_OR_CLASS" as const,
                        },
                        {
                          label: "Department / Faculty Library (Shows on My School shelf)",
                          val: "DEPARTMENT_OR_FACULTY" as const,
                        },
                        {
                          label: "Whole University / Institution Library (Shows on My School shelf)",
                          val: "SCHOOL_WIDE" as const,
                        },
                        {
                          label: "Public Marketplace (All institutions nationwide)",
                          val: "PUBLIC_MARKETPLACE" as const,
                        },
                      ]
                    : [
                        {
                          label: "My Class Shelf (Only students in the selected class)",
                          val: "COURSE_OR_CLASS" as const,
                        },
                        {
                          label: "My School Library (All students in my school)",
                          val: "SCHOOL_WIDE" as const,
                        },
                        {
                          label: "Public Marketplace (All schools nationwide)",
                          val: "PUBLIC_MARKETPLACE" as const,
                        },
                      ]
                  ).map((s) => {
                    const active = upVisibilityScope === s.val;
                    return (
                      <button
                        key={s.val}
                        type="button"
                        onClick={() => setUpVisibilityScope(s.val)}
                        className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left cursor-pointer transition ${
                          active
                            ? "border-indigo-500 bg-indigo-50/80 text-indigo-700 font-bold dark:bg-indigo-950/50 dark:text-indigo-300"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            active
                              ? "border-indigo-600 bg-indigo-600"
                              : "border-slate-400"
                          }`}
                        >
                          {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <span>{s.label}</span>
                      </button>
                    );
                  })}
                </div>
                {publishHint ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">{publishHint}</p>
                ) : null}

                {upVisibilityScope === "COURSE_OR_CLASS" &&
                  isEducatorOrAdmin &&
                  selectableClasses.length > 0 && (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-2xl border border-indigo-200 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-3">
                      <div className="space-y-1">
                        <label className="font-bold text-slate-700 dark:text-slate-200">
                          {isTertiary ? "Target Level / Cohort *" : "Target Class *"}
                        </label>
                        <select
                          value={upClassId}
                          onChange={(e) => {
                            setUpClassId(e.target.value);
                            setUpSubjectId("");
                          }}
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                        >
                          {selectableClasses.map((c: any) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectableSubjects.length > 0 && (
                        <div className="space-y-1">
                          <label className="font-bold text-slate-700 dark:text-slate-200">
                            {isTertiary ? "Course (Optional)" : "Subject (Optional)"}
                          </label>
                          <select
                            value={upSubjectId}
                            onChange={(e) => {
                              const sid = e.target.value;
                              setUpSubjectId(sid);
                              const match = selectableSubjects.find((sub: any) => sub.id === sid);
                              if (match) {
                                if (match.classId) setUpClassId(match.classId);
                                if (match.courseCode) setUpCourse(String(match.courseCode).toUpperCase());
                              }
                            }}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                          >
                            <option value="">All subjects in class</option>
                            {selectableSubjects
                              .filter((sub: any) => !upClassId || sub.classId === upClassId)
                              .map((sub: any) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.courseCode} · {sub.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {/* Access Pricing */}
              <div className="space-y-2">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Access Pricing
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUpIsFree(true)}
                    className={`rounded-xl border py-2.5 font-bold cursor-pointer transition ${
                      upIsFree
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    ✓ Free for Students
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpIsFree(false)}
                    className={`rounded-xl border py-2.5 font-bold cursor-pointer transition ${
                      !upIsFree
                        ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Paid Material
                  </button>
                </div>

                {!upIsFree && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300">
                        Price in Naira (₦)
                      </label>
                      <input
                        type="number"
                        min={50}
                        value={upPriceNaira}
                        onChange={(e) => setUpPriceNaira(e.target.value)}
                        placeholder="e.g. 500"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-600 dark:text-slate-300">
                        Page Count
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={upPageCount}
                        onChange={(e) => setUpPageCount(e.target.value)}
                        placeholder="e.g. 32"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Material Type */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Material Type
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    ...(isTertiary
                      ? [
                          { label: "Handout", val: "LECTURE_HANDOUT" as const },
                          { label: "Textbook", val: "BOOK" as const },
                          { label: "Lab Manual", val: "PRACTICAL_MANUAL" as const },
                        ]
                      : [
                          { label: "Class Note", val: "LECTURE_HANDOUT" as const },
                          { label: "Textbook", val: "BOOK" as const },
                          { label: "Study Guide", val: "PRACTICAL_MANUAL" as const },
                        ]),
                    { label: "Other", val: "OTHER" as const },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setUpMaterialType(opt.val)}
                      className={`rounded-xl border py-2 font-bold cursor-pointer transition ${
                        upMaterialType === opt.val
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {upMaterialType === "OTHER" && (
                  <input
                    value={upOtherType}
                    onChange={(e) => setUpOtherType(e.target.value.slice(0, 40))}
                    placeholder="What is it? e.g. Novel, Story book, Literature, Poetry"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                )}
              </div>

              {/* Attach Handout / Document File */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Attach Handout / Document File (PDF, DOCX, PPTX, EPUB)
                </label>
                {upPdfFile ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900 dark:text-white">
                          {upPdfFile.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {(upPdfFile.name.split(".").pop() || "PDF").toUpperCase()} ·{" "}
                          {upPdfFile.size < 1024 * 1024
                            ? `${Math.max(1, Math.round(upPdfFile.size / 1024))} KB`
                            : `${(upPdfFile.size / (1024 * 1024)).toFixed(1)} MB`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUpPdfFile(null)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Remove file"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-indigo-400 bg-slate-50 dark:bg-slate-950 p-3.5 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 transition">
                    <UploadCloud className="h-6 w-6 shrink-0 text-indigo-500" />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        Click to choose PDF or Handout File
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Supports PDF, DOCX, PPTX, or EPUB (max 15 MB)
                      </p>
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.epub,application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        if (file && file.size > 15 * 1024 * 1024) {
                          toast.error("Please select a file under 15 MB.");
                          return;
                        }
                        setUpPdfFile(file);
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200">
                  Description &amp; Syllabus Coverage *
                </label>
                <textarea
                  required
                  rows={3}
                  value={upDesc}
                  onChange={(e) => setUpDesc(e.target.value)}
                  placeholder="Briefly describe topics and exam preparation value..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800 px-6 py-3.5 bg-slate-50/70 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={uploadingBook}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <UploadCloud className="h-4 w-4" />
                {uploadingBook ? "Publishing..." : "Publish to Shelf"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function ELibraryPage() {
  return (
    <Suspense
      fallback={<div className="flex min-h-[300px] items-center justify-center text-xs text-slate-500">Loading the e-library...</div>}
    >
      <ELibraryContent />
    </Suspense>
  );
}
