"use client";

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, Plus, Save, Trash2 } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ClosedTermBanner } from "@/components/ui/ClosedTermBanner";
import { getTodayIsoDate } from "@/lib/utils/format";

export default function SchoolAdminCalendarPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [selectedTermId, setSelectedTermId] = useState("");
  const [eventModalOpen, setEventModalOpen] = useState(false);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [resumptionDate, setResumptionDate] = useState("");

  const [evTitle, setEvTitle] = useState("");
  const [evType, setEvType] = useState<"HOLIDAY" | "MID_TERM" | "OTHER">("HOLIDAY");
  const [evStart, setEvStart] = useState("");
  const [evEnd, setEvEnd] = useState("");

  const { data: cal, refetch } = useQuery({
    queryKey: ["web", "school-admin", "calendar", schoolId, selectedTermId],
    queryFn: () => schoolAdminPortalApi.calendar(schoolId, selectedTermId || undefined),
    enabled: Boolean(schoolId),
  });

  useEffect(() => {
    const t = cal?.selectedTerm;
    if (!t) return;
    setStartDate(t.startDate ? t.startDate.slice(0, 10) : "");
    setEndDate(t.endDate ? t.endDate.slice(0, 10) : "");
    setResumptionDate(t.nextTermResumesDate ? t.nextTermResumesDate.slice(0, 10) : "");
  }, [cal?.selectedTerm]);

  const metrics = cal?.metrics;
  const activeTermId = selectedTermId || cal?.selectedTerm?.id || "";
  // Closed term: dates and breaks are final until an admin reopens it.
  const termClosed = Boolean(cal?.selectedTerm?.isClosed);

  const todayIso = getTodayIsoDate();

  const handleSaveDates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTermId || termClosed) return;
    if (startDate && endDate && endDate < startDate) {
      toast.error("School vacates date cannot be earlier than term begins date.");
      return;
    }
    if (endDate && resumptionDate && resumptionDate < endDate) {
      toast.error("Next term resumption date cannot be earlier than school vacates date.");
      return;
    }
    if (startDate && resumptionDate && resumptionDate < startDate) {
      toast.error("Next term resumption date cannot be earlier than term begins date.");
      return;
    }
    try {
      await schoolAdminPortalApi.updateTermDates(schoolId, activeTermId, {
        startDate: startDate || null,
        endDate: endDate || null,
        nextTermResumesDate: resumptionDate || null,
      });
      toast.success("Term calendar dates updated!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTermId || termClosed || !evTitle.trim() || !evStart) return;
    if (evStart < todayIso) {
      toast.error("Event start date cannot be in the past.");
      return;
    }
    if (evEnd && evEnd < evStart) {
      toast.error("Event end date cannot be earlier than event start date.");
      return;
    }
    try {
      await schoolAdminPortalApi.createCalendarEvent(schoolId, activeTermId, {
        title: evTitle.trim(),
        type: evType,
        startDate: evStart,
        endDate: evEnd || evStart,
      });
      setEvTitle("");
      setEvStart("");
      setEvEnd("");
      setEventModalOpen(false);
      toast.success("Calendar break/event added!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="School Days & Holiday Breaks"
        title="Academic Calendar"
        subtitle="Manage resumption/vacation dates and holidays so report card Days School Opened auto-calculates."
        actions={
          <button
            type="button"
            onClick={() => setEventModalOpen(true)}
            disabled={termClosed}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Add Holiday / Break
          </button>
        }
      />

      {termClosed && (
        <ClosedTermBanner termName={cal?.selectedTerm?.name} sessionName={cal?.selectedTerm?.sessionName} isAdmin />
      )}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <KpiCard title="Days School Opened" value={metrics?.daysSchoolOpened ?? 0} icon={CalendarDays} accent="indigo" />
        <KpiCard title="Projected Term Days" value={metrics?.projectedTotalSchoolDays ?? "—"} icon={CalendarDays} accent="emerald" />
        <KpiCard title="Holiday Days Off" value={metrics?.holidayDaysSubtracted ?? 0} icon={CalendarDays} accent="amber" />
        <KpiCard title="Mid-Term Days Off" value={metrics?.midTermDaysSubtracted ?? 0} icon={CalendarDays} accent="cyan" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
        <form onSubmit={handleSaveDates} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Term Schedule Dates ({cal?.selectedTerm?.name || "Active Term"})</h2>
          <div>
            <label className="font-bold">Term Begins Date</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">School Vacates Date</label>
            <input type="date" min={startDate || undefined} value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <div>
            <label className="font-bold">Next Term Resumes</label>
            <input type="date" min={endDate || startDate || undefined} value={resumptionDate} onChange={(e) => setResumptionDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <button
            type="submit"
            disabled={termClosed}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 font-bold text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Save Term Dates
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold">Scheduled Holidays & Breaks</h2>
          {(cal?.events || []).length === 0 ? (
            <p className="text-slate-400">No breaks scheduled for this term.</p>
          ) : (
            (cal?.events || []).map((ev: any) => (
              <div key={ev.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                <div>
                  <StatusBadge status={ev.type} variant={ev.type === "HOLIDAY" ? "amber" : "indigo"} />
                  <p className="mt-1 font-bold">{ev.title}</p>
                  <p className="text-[11px] text-slate-400">
                    {ev.startDate?.slice(0, 10)} → {ev.endDate?.slice(0, 10)}
                  </p>
                </div>
                {!termClosed && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await schoolAdminPortalApi.deleteCalendarEvent(schoolId, ev.id);
                        toast.success("Event deleted");
                        await refetch();
                      } catch (err) {
                        toast.error(extractWebApiError(err));
                      }
                    }}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <ModalDialog open={eventModalOpen} onClose={() => setEventModalOpen(false)} title="Add Holiday or Mid-Term Break">
        <form onSubmit={handleAddEvent} className="space-y-3 text-xs">
          <input required value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Title (e.g. Mid-Term Break)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <select value={evType} onChange={(e) => setEvType(e.target.value as any)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
            <option value="HOLIDAY">Public / School Holiday</option>
            <option value="MID_TERM">Mid-Term Break</option>
            <option value="OTHER">Other Non-Instructional Day</option>
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input type="date" required min={todayIso} value={evStart} onChange={(e) => setEvStart(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
            <input type="date" min={evStart || todayIso} value={evEnd} onChange={(e) => setEvEnd(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          </div>
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">
            Add Calendar Event
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
