"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  Lock,
  MapPin,
  Search,
  Send,
  Sparkles,
} from "lucide-react";
import { webApiClient, extractWebApiError } from "@/lib/api/web-client";
import { useWebAuthStore } from "@/store/web-auth.store";
import { getRoleHomeRoute } from "@/lib/auth/role-routing";
import { WebPortalShell } from "@/components/layout/WebPortalShell";
import { ModalDialog } from "@/components/ui/ModalDialog";

type ApplicantRoleOption = "STUDENT" | "TEACHER" | "CLEANER" | "NON_TEACHING";

const ROLE_META: Record<
  ApplicantRoleOption,
  { label: string; short: string; levelPlaceholder: string }
> = {
  STUDENT: {
    label: "Student / Admission",
    short: "Students",
    levelPlaceholder: "Applying for Class / Level (e.g. JSS 1, SS 1, 100L) *",
  },
  TEACHER: {
    label: "Teacher / Educator",
    short: "Teachers",
    levelPlaceholder: "Preferred Level / Section (e.g. Senior Secondary, Basic 4, 200L)",
  },
  CLEANER: {
    label: "Cleaner / Sanitation",
    short: "Cleaners",
    levelPlaceholder: "Specific Role / Duty Area (e.g. Classroom / Hostel Cleaner)",
  },
  NON_TEACHING: {
    label: "Non-Teaching / Support Staff",
    short: "Support Staff",
    levelPlaceholder: "Specific Role (e.g. Security, Driver, Bursary Clerk, Lab Attendant)",
  },
};

function getSchoolOpenRoles(sch: any): ApplicantRoleOption[] {
  const raw: any[] = Array.isArray(sch?.admissionsOpenRoles)
    ? sch.admissionsOpenRoles
    : [];
  const valid = raw
    .map((r) => String(r).trim().toUpperCase())
    .filter((r): r is ApplicantRoleOption =>
      r === "STUDENT" || r === "TEACHER" || r === "CLEANER" || r === "NON_TEACHING",
    );
  return valid.length > 0 ? valid : ["STUDENT"];
}

export default function PublicSchoolsDirectoryPage() {
  const { accessToken, user } = useWebAuthStore();
  const isAuthenticated = Boolean(accessToken && user);
  const isSuperAdmin = String(user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const isSchoolAffiliated = Boolean(user?.schoolId) && !isSuperAdmin;

  const [tab, setTab] = useState<"DIRECTORY" | "MY_APPLICATIONS">("DIRECTORY");
  const [search, setSearch] = useState("");
  const [instType, setInstType] = useState<
    "ALL" | "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "PRIMARY"
  >("ALL");

  const [selectedSchool, setSelectedSchool] = useState<any>(null);
  const [detailSchool, setDetailSchool] = useState<any>(null);

  // Multi-role Application Form State
  const [applicantRole, setApplicantRole] = useState<ApplicantRoleOption>("STUDENT");
  const [applicantName, setApplicantName] = useState(user?.fullName || "");
  const [applicantEmail, setApplicantEmail] = useState(user?.email || "");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [applyingClass, setApplyingClass] = useState("");
  const [preferredDept, setPreferredDept] = useState("");
  const [previousSchool, setPreviousSchool] = useState("");
  const [academicSummary, setAcademicSummary] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [subjectsOrSpecialty, setSubjectsOrSpecialty] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [qualificationOrExperience, setQualificationOrExperience] = useState("");
  const [guarantorName, setGuarantorName] = useState("");
  const [guarantorPhone, setGuarantorPhone] = useState("");
  const [statement, setStatement] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const canBrowse = !isSchoolAffiliated;

  const { data, isLoading } = useQuery({
    queryKey: ["web", "public", "schools-directory", search, instType],
    queryFn: () => {
      const q = new URLSearchParams();
      q.set("admissionsOpenOnly", "true");
      if (search.trim()) q.set("search", search.trim());
      if (instType !== "ALL") q.set("institutionType", instType);
      return webApiClient.get<any>(`/portals/schools-directory?${q.toString()}`);
    },
    enabled: canBrowse,
  });

  const { data: myApps, refetch: refetchMyApps } = useQuery({
    queryKey: ["web", "admissions", "mine"],
    queryFn: () => webApiClient.get<any>("/portals/admissions/my-applications"),
    enabled: Boolean(accessToken && canBrowse),
  });

  const schools = useMemo(() => {
    const list = Array.isArray(data) ? data : data?.schools || data?.data || [];
    return list.filter((s: any) => s.admissionsOpen !== false);
  }, [data]);

  const applications = Array.isArray(myApps)
    ? myApps
    : myApps?.applications || myApps?.data || [];

  const openApplyModal = (sch: any) => {
    if (!sch?.admissionsOpen) {
      toast.info("This school is not accepting online applications right now.");
      return;
    }
    const openRoles = getSchoolOpenRoles(sch);
    const defaultRole: ApplicantRoleOption = openRoles.includes(
      String(user?.role || "").toUpperCase() as ApplicantRoleOption,
    )
      ? (String(user?.role || "").toUpperCase() as ApplicantRoleOption)
      : openRoles[0];

    setDetailSchool(null);
    setSelectedSchool(sch);
    setApplicantRole(defaultRole);
    setApplicantName(user?.fullName || "");
    setApplicantEmail(user?.email || "");
  };

  const resetFormFields = () => {
    setApplyingClass("");
    setPreferredDept("");
    setPreviousSchool("");
    setAcademicSummary("");
    setGuardianName("");
    setGuardianPhone("");
    setHomeAddress("");
    setSubjectsOrSpecialty("");
    setYearsOfExperience("");
    setQualificationOrExperience("");
    setGuarantorName("");
    setGuarantorPhone("");
    setStatement("");
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSchool) return;

    if (!applicantName.trim() || !applicantEmail.trim() || !applicantPhone.trim()) {
      toast.error("Please enter your full name, email address, and phone number.");
      return;
    }
    if (applicantRole === "STUDENT" && !applyingClass.trim()) {
      toast.error("Please enter the class or level you are applying for.");
      return;
    }
    if (
      applicantRole === "TEACHER" &&
      (!subjectsOrSpecialty.trim() || !qualificationOrExperience.trim())
    ) {
      toast.error("Please enter your subjects/courses and qualifications.");
      return;
    }
    if (
      (applicantRole === "CLEANER" || applicantRole === "NON_TEACHING") &&
      (!homeAddress.trim() || !guarantorName.trim() || !guarantorPhone.trim())
    ) {
      toast.error("Please enter your home address, guarantor name, and guarantor phone.");
      return;
    }

    setSubmitting(true);
    try {
      await webApiClient.post(
        `/portals/schools-directory/${selectedSchool.id}/apply`,
        {
          applicantFullName: applicantName.trim(),
          applicantEmail: applicantEmail.trim(),
          applicantPhone: applicantPhone.trim(),
          applicantRole,
          gender: gender.trim() || undefined,
          dateOfBirth: dateOfBirth.trim() || undefined,
          applyingForClassOrLevel:
            applyingClass.trim() || ROLE_META[applicantRole].label,
          preferredDepartment: preferredDept.trim() || undefined,
          previousSchoolName: previousSchool.trim() || undefined,
          academicSummaryOrGrades: academicSummary.trim() || undefined,
          guardianName: guardianName.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          homeAddress: homeAddress.trim() || undefined,
          subjectsOrSpecialty: subjectsOrSpecialty.trim() || undefined,
          yearsOfExperience: yearsOfExperience.trim() || undefined,
          qualificationOrExperience: qualificationOrExperience.trim() || undefined,
          guarantorName: guarantorName.trim() || undefined,
          guarantorPhone: guarantorPhone.trim() || undefined,
          statementOfInterest: statement.trim() || undefined,
        },
      );
      toast.success(
        `${ROLE_META[applicantRole].label} submitted to ${selectedSchool.name}!`,
      );
      setSelectedSchool(null);
      resetFormFields();
      if (accessToken) {
        setTab("MY_APPLICATIONS");
        void refetchMyApps();
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOpenRoles = selectedSchool ? getSchoolOpenRoles(selectedSchool) : [];

  const innerContent = isSchoolAffiliated ? (
    <div className="mx-auto max-w-xl rounded-3xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-8 text-center space-y-3 text-xs">
      <Lock className="mx-auto h-10 w-10 text-amber-600 dark:text-amber-400" />
      <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
        Schools Directory Is for Independent Users
      </h1>
      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
        Your account is currently linked to <strong>{user?.schoolName || "a partner school"}</strong>.
        The Schools Directory &amp; Admissions intake hub is exclusively available to independent learners, prospective teachers, cleaners, and applicants without an institutional link.
      </p>
      <Link
        href={getRoleHomeRoute(user?.role)}
        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Return to My Portal
      </Link>
    </div>
  ) : (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            Verified Schools &amp; Admissions Directory
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Browse partner schools currently accepting student admissions, teachers, cleaners, and support staff.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("DIRECTORY")}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${tab === "DIRECTORY"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 dark:text-slate-300"
                }`}
            >
              Open Schools ({schools.length})
            </button>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setTab("MY_APPLICATIONS")}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-bold cursor-pointer ${tab === "MY_APPLICATIONS"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
                  }`}
              >
                <FileText className="h-3.5 w-3.5" />
                My Applications ({applications.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {tab === "DIRECTORY" ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(
                [
                  { key: "ALL", label: "All Institutions" },
                  { key: "UNIVERSITY", label: "Universities" },
                  { key: "POLYTECHNIC", label: "Polytechnics" },
                  { key: "SECONDARY", label: "Secondary Schools" },
                  { key: "PRIMARY", label: "Primary Schools" },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setInstType(f.key)}
                  className={`rounded-xl px-3 py-1.5 font-bold cursor-pointer transition ${instType === f.key
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                    }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search school name, state or code..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-xs"
              />
            </div>
          </div>

          {isLoading ? (
            <p className="py-12 text-center text-xs text-slate-400">
              Loading institutions open for applications...
            </p>
          ) : schools.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-xs text-slate-500 space-y-2">
              <Building2 className="mx-auto h-10 w-10 text-slate-400" />
              <p className="text-sm font-extrabold text-slate-800 dark:text-white">
                No Schools Currently Open for Applications
              </p>
              <p>
                Schools appear here once their School Administrator enables online admissions and selects the roles they are accepting.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {schools.map((sch: any) => {
                const openRoles = getSchoolOpenRoles(sch);
                return (
                  <div
                    key={sch.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                          {sch.institutionType}
                        </span>
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          🟢 APPLICATIONS OPEN
                        </span>
                      </div>

                      <div className="flex items-start gap-3">
                        {sch.logoUrl ? (
                          <img
                            src={sch.logoUrl}
                            alt={sch.name}
                            className="h-12 w-12 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600">
                            <Building2 className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {sch.name}
                          </h2>
                          <p className="text-slate-500 font-mono text-[11px]">
                            {sch.schoolCode}
                          </p>
                          {(sch.stateOrRegion || sch.address) && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {sch.stateOrRegion || sch.address}
                            </p>
                          )}
                        </div>
                      </div>

                      {(sch.tagline || sch.aboutDescription) && (
                        <p className="text-slate-600 dark:text-slate-300 line-clamp-2">
                          {sch.tagline || sch.aboutDescription}
                        </p>
                      )}

                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Accepting Applications For:
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {openRoles.map((r) => (
                            <span
                              key={r}
                              className="rounded-md border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/40 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                            >
                              {ROLE_META[r].short}
                            </span>
                          ))}
                        </div>
                      </div>

                      {sch.admissionsHiringNote && (
                        <p className="rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {sch.admissionsHiringNote}
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailSchool(sch)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openApplyModal(sch)}
                        className="flex-1 rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        Apply Now →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-3 text-xs">
          {applications.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center text-slate-500 space-y-2">
              <FileText className="mx-auto h-10 w-10 text-slate-400" />
              <p className="text-sm font-extrabold text-slate-800 dark:text-white">
                No Submitted Applications Yet
              </p>
              <p>Browse schools above to apply as a Student, Teacher, Cleaner, or Support Staff.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {applications.map((a: any) => {
                const roleKey = (String(a.applicantRole || "STUDENT").toUpperCase() in ROLE_META
                  ? String(a.applicantRole || "STUDENT").toUpperCase()
                  : "STUDENT") as ApplicantRoleOption;
                return (
                  <div
                    key={a.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        {a.applicationNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${a.status === "ACCEPTED"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : a.status === "REJECTED"
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      <h3 className="text-sm font-extrabold truncate">
                        {a.school?.name || "School"}
                      </h3>
                      <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                        {ROLE_META[roleKey].short}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      Applied Role / Target: <strong>{a.applyingForClassOrLevel}</strong>
                      {a.subjectsOrSpecialty ? ` · Subjects: ${a.subjectsOrSpecialty}` : ""}
                    </p>
                    {a.adminDecisionNotes && (
                      <p className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-600 dark:text-slate-300">
                        <strong>School Office Note:</strong> {a.adminDecisionNotes}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* School Profile Modal */}
      <ModalDialog
        open={Boolean(detailSchool)}
        onClose={() => setDetailSchool(null)}
        title={detailSchool?.name || "Institution Profile"}
        subtitle={
          detailSchool
            ? `${detailSchool.institutionType} · Code: ${detailSchool.schoolCode}`
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {detailSchool && (
          <div className="space-y-4 text-xs">
            {detailSchool.aboutDescription && (
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {detailSchool.aboutDescription}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              {detailSchool.stateOrRegion && (
                <div>
                  <p className="text-slate-400">Location</p>
                  <p className="font-bold">{detailSchool.stateOrRegion}</p>
                </div>
              )}
              {detailSchool.tuitionRangeLabel && (
                <div>
                  <p className="text-slate-400">Tuition Range</p>
                  <p className="font-bold">{detailSchool.tuitionRangeLabel}</p>
                </div>
              )}
            </div>
            {detailSchool.admissionsRequirements && (
              <div>
                <p className="font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Requirements
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  {detailSchool.admissionsRequirements}
                </p>
              </div>
            )}
            {detailSchool.admissionsHiringNote && (
              <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 p-3">
                <p className="font-bold text-indigo-700 dark:text-indigo-300 mb-0.5 flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" /> Open Roles &amp; Hiring Note
                </p>
                <p className="text-slate-700 dark:text-slate-200">
                  {detailSchool.admissionsHiringNote}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={() => openApplyModal(detailSchool)}
              className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              Apply Now →
            </button>
          </div>
        )}
      </ModalDialog>

      {/* Multi-Role Application Modal */}
      <ModalDialog
        open={Boolean(selectedSchool)}
        onClose={() => setSelectedSchool(null)}
        title={`Apply to ${selectedSchool?.name || "Institution"}`}
        subtitle="Select your applicant category and provide the required information"
        maxWidthClass="max-w-xl"
      >
        {selectedSchool && (
          <form onSubmit={handleApply} className="space-y-3 text-xs">
            {/* Applicant Role Selector */}
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                I am applying as *
              </label>
              <div className="flex flex-wrap gap-1.5">
                {selectedOpenRoles.map((roleKey) => {
                  const active = applicantRole === roleKey;
                  return (
                    <button
                      key={roleKey}
                      type="button"
                      onClick={() => setApplicantRole(roleKey)}
                      className={`rounded-xl border px-3 py-1.5 font-bold cursor-pointer transition ${active
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                        }`}
                    >
                      {ROLE_META[roleKey].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Common Basic Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-500 mb-1">
                  Full Legal Name *
                </label>
                <input
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={applicantEmail}
                  onChange={(e) => setApplicantEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">
                  Phone Number *
                </label>
                <input
                  required
                  value={applicantPhone}
                  onChange={(e) => setApplicantPhone(e.target.value)}
                  placeholder="0803..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2"
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2"
                  />
                </div>
              </div>
            </div>

            {/* STUDENT-SPECIFIC FIELDS */}
            {applicantRole === "STUDENT" && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={applyingClass}
                    onChange={(e) => setApplyingClass(e.target.value)}
                    placeholder={ROLE_META.STUDENT.levelPlaceholder}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={preferredDept}
                    onChange={(e) => setPreferredDept(e.target.value)}
                    placeholder="Preferred Department / Track (optional)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={previousSchool}
                    onChange={(e) => setPreviousSchool(e.target.value)}
                    placeholder="Previous School Attended"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={academicSummary}
                    onChange={(e) => setAcademicSummary(e.target.value)}
                    placeholder="Exam Scores / Grades (e.g. JAMB 265, WAEC 6 A1s)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Parent / Guardian Name"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    placeholder="Parent / Guardian Phone"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
              </div>
            )}

            {/* TEACHER-SPECIFIC FIELDS */}
            {applicantRole === "TEACHER" && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={subjectsOrSpecialty}
                    onChange={(e) => setSubjectsOrSpecialty(e.target.value)}
                    placeholder="Subjects / Courses Taught (e.g. Mathematics, Physics) *"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    required
                    value={qualificationOrExperience}
                    onChange={(e) => setQualificationOrExperience(e.target.value)}
                    placeholder="Qualification (e.g. B.Sc Ed, NCE, M.Sc, TRCN) *"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    placeholder="Years of Teaching Experience (e.g. 4 years)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={applyingClass}
                    onChange={(e) => setApplyingClass(e.target.value)}
                    placeholder={ROLE_META.TEACHER.levelPlaceholder}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={guarantorName}
                    onChange={(e) => setGuarantorName(e.target.value)}
                    placeholder="Referee / Guarantor Full Name"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={guarantorPhone}
                    onChange={(e) => setGuarantorPhone(e.target.value)}
                    placeholder="Referee / Guarantor Phone"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
                <input
                  value={homeAddress}
                  onChange={(e) => setHomeAddress(e.target.value)}
                  placeholder="Residential Address"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
            )}

            {/* CLEANER / NON_TEACHING SPECIFIC FIELDS */}
            {(applicantRole === "CLEANER" || applicantRole === "NON_TEACHING") && (
              <div className="space-y-3 pt-1">
                <input
                  required
                  value={homeAddress}
                  onChange={(e) => setHomeAddress(e.target.value)}
                  placeholder="Home / Residential Address *"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={applyingClass}
                    onChange={(e) => setApplyingClass(e.target.value)}
                    placeholder={ROLE_META[applicantRole].levelPlaceholder}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    value={yearsOfExperience}
                    onChange={(e) => setYearsOfExperience(e.target.value)}
                    placeholder="Years of Work Experience (e.g. 2 years)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    required
                    value={guarantorName}
                    onChange={(e) => setGuarantorName(e.target.value)}
                    placeholder="Guarantor Full Name *"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    required
                    value={guarantorPhone}
                    onChange={(e) => setGuarantorPhone(e.target.value)}
                    placeholder="Guarantor Phone Number *"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
                <input
                  value={qualificationOrExperience}
                  onChange={(e) => setQualificationOrExperience(e.target.value)}
                  placeholder="Previous Workplace / Shift Availability (optional)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
              </div>
            )}

            <textarea
              rows={3}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Brief statement of interest / cover note (optional)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3"
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedSchool(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 py-2 font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? "Submitting..." : "Submit Application"}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );

  if (isAuthenticated) {
    return <WebPortalShell>{innerContent}</WebPortalShell>;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#060B16] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1120]/90 px-4 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <span className="text-xs font-extrabold">Partner Schools &amp; Admissions</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">{innerContent}</main>
    </div>
  );
}
