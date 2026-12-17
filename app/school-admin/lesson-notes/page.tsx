"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookOpen, Loader2, Printer, Search } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, EmptyState, ErrorState, PaginationBar } from "@/components/ui/DataState";
import { STATIC_STALE_MS } from "@/lib/constants/query";

const PAGE_SIZE = 20;

function escapeHtml(value: string) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function topicsOf(note: any): string[] {
  return Array.isArray(note?.listsOfTopic) ? note.listsOfTopic.map((t: any) => String(t)) : [];
}

function formatDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

/** Same print layout as the teacher's board copy. */
function printNote(note: any) {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    toast.error("Allow popups to print this note.");
    return;
  }
  const topics = topicsOf(note);
  const topicsHtml = topics.length
    ? `<p style="margin:10px 0;font-size:13px;"><strong>Key Topics:</strong> ${topics
        .map((t) => `<span style="background:#eef2ff;padding:3px 8px;border-radius:6px;margin-right:6px;">#${escapeHtml(t)}</span>`)
        .join(" ")}</p>`
    : "";
  const meta = `${note.subjectName || ""} · ${note.className || ""} · ${note.teacherName || ""} · ${formatDate(note.createdAt)}`;
  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(note.title)}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #0f172a; line-height: 1.65; }
          .head { border-bottom: 3px solid #4f46e5; padding-bottom: 12px; margin-bottom: 18px; }
          h1 { margin: 6px 0; font-size: 22px; }
          .meta { color: #475569; font-size: 13px; font-weight: 600; }
          .content { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; white-space: pre-wrap; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="head">
          <div class="meta">${escapeHtml(meta)}</div>
          <h1>${escapeHtml(note.title)}</h1>
          ${topicsHtml}
        </div>
        <div class="content">${escapeHtml(note.summary || "")}</div>
      </body>
    </html>
  `);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export default function SchoolAdminLessonNotesPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";

  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  // "" = all terms, else "term:<id>" or "session:<id>"
  const [termKey, setTermKey] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  // Wait a moment after typing before searching.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [classId, subjectId, teacherId, termKey, search]);

  const { data: hierarchy } = useQuery({
    queryKey: ["web", "school-admin", "hierarchy", schoolId],
    queryFn: () => schoolAdminPortalApi.hierarchy(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });
  const { data: termsRes } = useQuery({
    queryKey: ["web", "school-admin", "terms", schoolId],
    queryFn: () => schoolAdminPortalApi.terms(schoolId),
    staleTime: STATIC_STALE_MS,
    enabled: Boolean(schoolId),
  });
  const { data: staffRes } = useQuery({
    queryKey: ["web", "school-admin", "staff", schoolId],
    queryFn: () => schoolAdminPortalApi.staff(schoolId),
    enabled: Boolean(schoolId),
  });

  const classes: any[] = hierarchy?.allClasses || [];
  const subjects: any[] = useMemo(() => {
    const all: any[] = hierarchy?.allSubjects || [];
    return classId ? all.filter((s) => !s.classId || s.classId === classId) : all;
  }, [hierarchy, classId]);
  const teachers: any[] = useMemo(() => {
    const list: any[] = staffRes?.staff || [];
    return list
      .filter((m) => m.userId)
      .map((m) => ({ id: m.userId, name: m.user?.fullName || m.user?.email || "Teacher" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [staffRes]);
  const sessions: any[] = termsRes?.sessions || [];

  const filters = {
    classId: classId || undefined,
    subjectId: subjectId || undefined,
    teacherId: teacherId || undefined,
    termId: termKey.startsWith("term:") ? termKey.slice(5) : undefined,
    sessionId: termKey.startsWith("session:") ? termKey.slice(8) : undefined,
    search: search || undefined,
    take: PAGE_SIZE,
    skip: (page - 1) * PAGE_SIZE,
  };

  const {
    data: listRes,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["web", "school-admin", "lesson-notes", schoolId, filters],
    queryFn: () => schoolAdminPortalApi.lessonNotes(schoolId, filters),
    enabled: Boolean(schoolId),
  });
  const items: any[] = listRes?.items || [];
  const total = listRes?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const { data: openNote, isLoading: noteLoading } = useQuery({
    queryKey: ["web", "school-admin", "lesson-note", schoolId, openNoteId],
    queryFn: () => schoolAdminPortalApi.lessonNote(schoolId, String(openNoteId)),
    enabled: Boolean(schoolId && openNoteId),
  });

  const selectClass =
    "rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold";

  return (
    <div className="space-y-5">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Academics"
        title="Lesson Notes History"
        subtitle="See every lesson note your teachers have shared. You can view and print, but not change them."
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by title"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-8 pr-3 text-xs font-semibold"
          />
        </div>
        <select value={termKey} onChange={(e) => setTermKey(e.target.value)} className={selectClass} aria-label="Session and term">
          <option value="">All terms</option>
          {sessions.map((sess: any) => (
            <optgroup key={sess.id} label={sess.name}>
              <option value={`session:${sess.id}`}>{sess.name} · Whole session</option>
              {(sess.terms || []).map((t: any) => (
                <option key={t.id} value={`term:${t.id}`}>
                  {sess.name} · {t.name}
                  {t.isCurrent ? " (current)" : ""}
                  {t.isClosed ? " (Closed)" : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select
          value={classId}
          onChange={(e) => {
            setClassId(e.target.value);
            setSubjectId("");
          }}
          className={selectClass}
          aria-label="Class"
        >
          <option value="">All classes</option>
          {classes.map((c: any) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={selectClass} aria-label="Subject">
          <option value="">All subjects</option>
          {subjects.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.courseCode ? ` (${s.courseCode})` : ""}
            </option>
          ))}
        </select>
        <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={selectClass} aria-label="Teacher">
          <option value="">All teachers</option>
          {teachers.map((t: any) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {listRes?.termFilterIgnored ? (
        <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          This term has no start and end dates yet, so notes from all dates are shown. Set the term dates in Sessions &amp; Terms.
        </p>
      ) : null}

      {isLoading ? (
        <DataTableSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={BookOpen} title="No lesson notes found" description="Try another term, class, subject or teacher." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((n: any) => (
                  <tr
                    key={n.id}
                    onClick={() => setOpenNoteId(n.id)}
                    className="cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">{n.title}</td>
                    <td className="px-4 py-3">{n.className}</td>
                    <td className="px-4 py-3">{n.subjectName}</td>
                    <td className="px-4 py-3">{n.teacherName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDate(n.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          n.status === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : n.status === "FAILED"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {n.status === "PUBLISHED" ? "Shared" : n.status === "FAILED" ? "Failed" : "Processing"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
        </div>
      )}

      <ModalDialog
        open={Boolean(openNoteId)}
        onClose={() => setOpenNoteId(null)}
        title={openNote?.title || "Lesson note"}
        subtitle={
          openNote
            ? `${openNote.subjectName} · ${openNote.className} · ${openNote.teacherName} · ${formatDate(openNote.createdAt)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {noteLoading || !openNote ? (
          <div className="flex items-center justify-center py-10 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            {topicsOf(openNote).length ? (
              <div className="flex flex-wrap gap-1.5">
                {topicsOf(openNote).map((t) => (
                  <span key={t} className="rounded-md bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 font-semibold text-indigo-700 dark:text-indigo-300">
                    #{t}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-[13px] leading-relaxed text-slate-800 dark:text-slate-200">
              {openNote.summary || "No text in this note."}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {openNote.fileUrl ? (
                <a
                  href={openNote.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold"
                >
                  Open attached file
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => printNote(openNote)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700"
              >
                <Printer className="h-3.5 w-3.5" /> Print
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
