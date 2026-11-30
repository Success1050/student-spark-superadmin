"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Plus, Trash2 } from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { PortalPageHeader } from "@/components/ui/PortalPageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ModalDialog } from "@/components/ui/ModalDialog";

export default function SchoolAdminVacanciesPage() {
  const user = useWebAuthStore((s) => s.user);
  const schoolId = user?.schoolId || "";
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [vacancyType, setVacancyType] = useState("TEACHING");
  const [departmentOrUnit, setDepartmentOrUnit] = useState("");
  const [salaryOrStipend, setSalaryOrStipend] = useState("");
  const [description, setDescription] = useState("");
  const [applyLink, setApplyLink] = useState("");

  const { data: res, refetch } = useQuery({
    queryKey: ["web", "school-admin", "vacancies"],
    queryFn: () => schoolAdminPortalApi.vacancies(),
    enabled: Boolean(schoolId),
  });

  const vacancies = res?.vacancies || res?.items || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await schoolAdminPortalApi.createVacancy({
        title: title.trim(),
        vacancyType,
        departmentOrUnit: departmentOrUnit.trim() || undefined,
        salaryOrStipend: salaryOrStipend.trim() || undefined,
        description: description.trim(),
        applicationEmailOrLink: applyLink.trim() || undefined,
      });
      setModalOpen(false);
      setTitle("");
      setDescription("");
      toast.success("Vacancy posted!");
      await refetch();
    } catch (err) {
      toast.error(extractWebApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        backHref="/school-admin"
        eyebrow="Recruitment & Campus Jobs"
        title="Institution Job Vacancies"
        subtitle="Publish open teaching, laboratory, and campus internship vacancies to qualified StudentSpark scholars."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Post Vacancy
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
        {vacancies.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-slate-400">
            No vacancies posted by this institution yet.
          </div>
        ) : (
          vacancies.map((v: any) => (
            <div key={v.id} className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-2 shadow-xs">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-500" />
                  <StatusBadge status={v.vacancyType || "TEACHING"} variant="indigo" />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await schoolAdminPortalApi.deleteVacancy(v.id);
                    toast.success("Vacancy removed");
                    await refetch();
                  }}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <h3 className="text-sm font-extrabold">{v.title}</h3>
              <p className="text-slate-500">{v.departmentOrUnit || "All Units"} {v.salaryOrStipend ? `· ${v.salaryOrStipend}` : ""}</p>
              <p className="text-slate-600 dark:text-slate-300">{v.description}</p>
            </div>
          ))
        )}
      </div>

      <ModalDialog open={modalOpen} onClose={() => setModalOpen(false)} title="Post Institution Vacancy">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Role Title (e.g. Senior Mathematics Teacher)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <select value={vacancyType} onChange={(e) => setVacancyType(e.target.value)} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
            <option value="TEACHING">Teaching Role</option>
            <option value="NON_TEACHING">Non-Teaching Staff</option>
            <option value="INTERNSHIP">Student Internship</option>
            <option value="CAMPUS_JOB">Part-Time Campus Job</option>
          </select>
          <input value={departmentOrUnit} onChange={(e) => setDepartmentOrUnit(e.target.value)} placeholder="Department / Unit" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <input value={salaryOrStipend} onChange={(e) => setSalaryOrStipend(e.target.value)} placeholder="Monthly Salary / Stipend (optional)" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <input value={applyLink} onChange={(e) => setApplyLink(e.target.value)} placeholder="HR Email or Application URL" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2" />
          <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Role summary & qualifications..." className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white cursor-pointer">Publish Vacancy</button>
        </form>
      </ModalDialog>
    </div>
  );
}
