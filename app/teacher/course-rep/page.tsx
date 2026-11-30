"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  FileText,
  Megaphone,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { teacherPortalApi } from "@/lib/api/teacher-portal.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { isTertiaryInstitution } from "@/lib/auth/role-routing";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/DataState";

type Tab = "BROADCASTS" | "SLIPS" | "SLIDES" | "DELEGATES";

export default function TeacherCourseRepPage() {
  const user = useWebAuthStore((s) => s.user);
  const entitlements = useWebAuthStore((s) => s.entitlements);
  const isTertiary = Boolean(
    entitlements?.isTertiary ?? isTertiaryInstitution(user?.institutionType),
  );

  const [tab, setTab] = useState<Tab>("BROADCASTS");
  const { data: courses = [] } = useQuery({
    queryKey: ["web", "teacher", "courses"],
    queryFn: () => teacherPortalApi.courses(),
    enabled: isTertiary,
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["web", "teacher", "classes"],
    queryFn: () => teacherPortalApi.classes(),
    enabled: isTertiary,
  });
  const { data: dash, refetch } = useQuery({
    queryKey: ["web", "teacher", "course-rep"],
    queryFn: () => teacherPortalApi.courseRepDashboard(),
    enabled: isTertiary,
  });

  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const effectiveClassId = classId || classes[0]?.id || courses[0]?.classId || "";

  const { data: delegatesData, refetch: refetchDelegates } = useQuery({
    queryKey: ["web", "teacher", "course-rep-delegates", effectiveClassId],
    queryFn: () => teacherPortalApi.courseRepDelegates(effectiveClassId || undefined),
    enabled: isTertiary && tab === "DELEGATES",
  });

  // Broadcast form
  const [bTitle, setBTitle] = useState("");
  const [bMsg, setBMsg] = useState("");
  const [bVenue, setBVenue] = useState("");
  const [bTime, setBTime] = useState("");
  const [bUrgency, setBUrgency] = useState<"NORMAL" | "URGENT" | "CANCELLED">("URGENT");

  // Slip form
  const [slipTitle, setSlipTitle] = useState("");
  const [slipVenue, setSlipVenue] = useState("");
  const [slipMins, setSlipMins] = useState("20");

  // Slide form
  const [slideTitle, setSlideTitle] = useState("");
  const [slideDesc, setSlideDesc] = useState("");
  const [slideFile, setSlideFile] = useState<File | null>(null);

  // Delegate form
  const [delegateStudentId, setDelegateStudentId] = useState("");
  const [delegateTitle, setDelegateTitle] = useState("Course Representative");

  if (!isTertiary) {
    return (
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Tertiary Institutions Only"
        title="Course Rep Hub Unavailable"
        subtitle="Course Rep Delegation, Lecture Venue Broadcasts & Attendance Slips apply to tertiary institutions (Universities & Polytechnics)."
      />
    );
  }

  const broadcasts = dash?.broadcasts || [];
  const slips = dash?.attendanceSlips || [];
  const slides = dash?.slides || [];
  const assignments = delegatesData?.assignments || dash?.assignments || [];
  const students = delegatesData?.students || [];

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/teacher"
        eyebrow="Tertiary Lecturer Delegation"
        title="Course Rep Delegation & Venue Hub"
        subtitle="Delegate Course Reps, broadcast sudden lecture hall changes, issue live attendance slips & distribute lecture slides."
        actions={
          <div className="flex flex-wrap gap-2 text-xs">
            {classes.length > 0 && (
              <select
                value={effectiveClassId}
                onChange={(e) => setClassId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              >
                {classes.map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
            {courses.length > 0 && (
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
              >
                <option value="">All My Courses</option>
                {courses.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode} · {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "BROADCASTS", label: "Venue Broadcasts", icon: Megaphone },
            { id: "SLIPS", label: "Attendance Slips", icon: QrCode },
            { id: "SLIDES", label: "Slide Sharing", icon: FileText },
            { id: "DELEGATES", label: "Course Rep Delegates", icon: ShieldCheck },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "BROADCASTS" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!effectiveClassId) return toast.error("Select a level/class first.");
              try {
                await teacherPortalApi.courseRepBroadcast({
                  classId: effectiveClassId,
                  subjectId: subjectId || undefined,
                  title: bTitle.trim(),
                  message: bMsg.trim(),
                  venue: bVenue.trim() || undefined,
                  scheduledTime: bTime.trim() || undefined,
                  urgency: bUrgency,
                });
                setBTitle("");
                setBMsg("");
                setBVenue("");
                setBTime("");
                toast.success("Lecture broadcast sent!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold">Send Venue / Schedule Broadcast</h2>
            <input required value={bTitle} onChange={(e) => setBTitle(e.target.value)} placeholder="Headline (e.g. CSC 201 moved to ETF Hall)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input value={bVenue} onChange={(e) => setBVenue(e.target.value)} placeholder="Venue (optional)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input value={bTime} onChange={(e) => setBTime(e.target.value)} placeholder="Time (e.g. 2:00 PM)" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            </div>
            <select value={bUrgency} onChange={(e) => setBUrgency(e.target.value as any)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold">
              <option value="NORMAL">Normal Notice</option>
              <option value="URGENT">Urgent Venue Change</option>
              <option value="CANCELLED">Lecture Cancelled / Rescheduled</option>
            </select>
            <textarea required rows={3} value={bMsg} onChange={(e) => setBMsg(e.target.value)} placeholder="Broadcast details for students & Course Reps..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
            <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
              Send Broadcast
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {broadcasts.length === 0 ? (
              <EmptyState icon={Megaphone} title="No broadcasts yet" description="Post lecture venue alerts or schedule changes here." />
            ) : (
              broadcasts.map((b: any) => (
                <div key={b.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-extrabold text-sm">{b.title}</h3>
                    <StatusBadge status={b.urgency || "NORMAL"} variant={b.urgency === "CANCELLED" ? "rose" : b.urgency === "URGENT" ? "amber" : "indigo"} />
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{b.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {b.venue ? `Venue: ${b.venue} · ` : ""}
                    {b.scheduledTime ? `Time: ${b.scheduledTime}` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "SLIPS" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!effectiveClassId) return toast.error("Select a level/class first.");
              const course = courses.find((c: any) => c.id === subjectId);
              try {
                await teacherPortalApi.createAttendanceSlip({
                  classId: effectiveClassId,
                  subjectId: subjectId || undefined,
                  courseCode: course?.courseCode,
                  courseTitle: slipTitle.trim() || course?.name || "Lecture Slip",
                  venue: slipVenue.trim() || undefined,
                  validMinutes: Number(slipMins) || 20,
                });
                setSlipTitle("");
                setSlipVenue("");
                toast.success("Digital attendance slip issued!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold">Issue Digital Attendance Slip</h2>
            <input value={slipTitle} onChange={(e) => setSlipTitle(e.target.value)} placeholder="Course / Lecture Title" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input value={slipVenue} onChange={(e) => setSlipVenue(e.target.value)} placeholder="Lecture Hall" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
              <input type="number" min={5} max={180} value={slipMins} onChange={(e) => setSlipMins(e.target.value)} placeholder="Valid Mins" className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white cursor-pointer">
              Generate Attendance Slip
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {slips.length === 0 ? (
              <EmptyState icon={QrCode} title="No attendance slips" description="Generate a slip code for hall sign-in." />
            ) : (
              slips.map((s: any) => (
                <div key={s.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-sm">{s.courseCode || "COURSE"} · {s.courseTitle}</p>
                    <p className="text-[11px] text-slate-500">{s.venue || "Main Hall"} · Signed: {s.signaturesCount ?? 0}</p>
                  </div>
                  <span className="rounded-xl bg-indigo-50 dark:bg-indigo-950/50 px-3 py-1.5 font-mono font-black text-indigo-600">
                    {s.slipCode}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "SLIDES" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!effectiveClassId || !slideTitle.trim()) return;
              try {
                let fileBase64: string | undefined;
                if (slideFile) {
                  fileBase64 = await new Promise<string>((res, rej) => {
                    const r = new FileReader();
                    r.onload = () => {
                      const v = String(r.result || "");
                      res(v.includes(",") ? v.split(",")[1] : v);
                    };
                    r.onerror = rej;
                    r.readAsDataURL(slideFile);
                  });
                }
                const course = courses.find((c: any) => c.id === subjectId);
                await teacherPortalApi.distributeSlide({
                  classId: effectiveClassId,
                  subjectId: subjectId || undefined,
                  courseCode: course?.courseCode,
                  title: slideTitle.trim(),
                  description: slideDesc.trim() || undefined,
                  fileBase64,
                  fileName: slideFile?.name,
                  fileSize: slideFile?.size,
                });
                setSlideTitle("");
                setSlideDesc("");
                setSlideFile(null);
                toast.success("Slide packet distributed!");
                await refetch();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold">Distribute Lecture Slides</h2>
            <input required value={slideTitle} onChange={(e) => setSlideTitle(e.target.value)} placeholder="Slide Deck Title *" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <textarea rows={2} value={slideDesc} onChange={(e) => setSlideDesc(e.target.value)} placeholder="Brief summary..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
            <input type="file" accept=".pdf,.ppt,.pptx,.doc,.docx" onChange={(e) => setSlideFile(e.target.files?.[0] || null)} className="block w-full text-slate-500" />
            <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
              Distribute Slides
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {slides.length === 0 ? (
              <EmptyState icon={FileText} title="No shared slides yet" description="Upload lecture slides for rapid student access." />
            ) : (
              slides.map((sl: any) => (
                <div key={sl.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4">
                  <p className="font-extrabold text-sm">{sl.title}</p>
                  <p className="text-slate-500">{sl.courseCode || "Course"} · {sl.fileName || "Attached material"}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === "DELEGATES" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 text-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!delegateStudentId) return toast.error("Select a student to delegate.");
              try {
                await teacherPortalApi.assignCourseRep({
                  studentId: delegateStudentId,
                  classId: effectiveClassId || undefined,
                  subjectId: subjectId || undefined,
                  title: delegateTitle.trim() || "Course Rep",
                  canBroadcastVenue: true,
                  canDistributeSlides: true,
                  canGenerateAttendanceSlips: true,
                });
                toast.success("Course Rep delegated!");
                await refetchDelegates();
              } catch (err) {
                toast.error(extractWebApiError(err));
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3"
          >
            <h2 className="text-sm font-extrabold flex items-center gap-1.5">
              <UserPlus className="h-4 w-4 text-indigo-500" /> Delegate Course Representative
            </h2>
            <select
              value={delegateStudentId}
              onChange={(e) => setDelegateStudentId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            >
              <option value="">Choose student...</option>
              {students.map((st: any) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} ({st.studentProfile?.matricOrAdmissionNo || st.loginId || "Student"})
                </option>
              ))}
            </select>
            <input
              value={delegateTitle}
              onChange={(e) => setDelegateTitle(e.target.value)}
              placeholder="Role Title (e.g. Chief Course Rep)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
              <Plus className="h-4 w-4" /> Assign Course Rep
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {assignments.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="No Course Reps Assigned" description="Delegate a trusted student in this class or course." />
            ) : (
              assignments.map((a: any) => (
                <div key={a.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-sm">{a.student?.fullName || a.studentName || "Course Rep"}</p>
                    <p className="text-slate-500">{a.title || "Course Representative"} · {a.class?.name || a.className || ""}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await teacherPortalApi.revokeCourseRep(a.id);
                      toast.success("Delegation revoked.");
                      await refetchDelegates();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

