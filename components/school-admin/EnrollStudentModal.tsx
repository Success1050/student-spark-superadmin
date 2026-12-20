"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ImageEditControls, ImagePickerField } from "@/components/ui/ImagePickerField";
import { UserAvatar } from "@/components/ui/Avatars";
import { schoolAdminPortalApi } from "@/lib/api/school-admin.api";
import { extractWebApiError } from "@/lib/api/web-client";
import { validateRealEmail } from "@/lib/utils/email-validation";
import { realEmail } from "@/lib/utils/display-email";

export interface StudentModalTerminology {
  departmentLabel: string;
  levelLabel: string;
  studentIdLabel: string;
}

export function EnrollStudentModal({
  open,
  onClose,
  schoolId,
  editingStudent,
  classes,
  departments,
  terminology,
  isTertiary = false,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  schoolId: string;
  editingStudent?: any | null;
  classes: any[];
  departments: any[];
  terminology: StudentModalTerminology;
  isTertiary?: boolean;
  onSaved: (result: { mode: "create" | "edit"; credentialSlip?: any; uploadedAvatarUrl?: string | null }) => void | Promise<void>;
}) {
  const [fullName, setFullName] = useState("");
  const [matricNo, setMatricNo] = useState("");
  const [email, setEmail] = useState("");
  const [studentAge, setStudentAge] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [level, setLevel] = useState("100L");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    if (editingStudent) {
      setFullName(editingStudent.user?.fullName || "");
      setMatricNo(editingStudent.matricOrAdmissionNo || "");
      setEmail(realEmail(editingStudent.user?.email));
      setStudentAge(
        editingStudent.age !== null && editingStudent.age !== undefined
          ? String(editingStudent.age)
          : "",
      );
      setGuardianName(editingStudent.guardianName || "");
      setGuardianRelationship(editingStudent.guardianRelationship || "");
      setGuardianPhone(editingStudent.guardianPhone || "");
      setGuardianEmail(editingStudent.guardianEmail || "");
      setDepartmentId(editingStudent.department?.id || "");
      setClassId(editingStudent.schoolClass?.id || "");
      setLevel(editingStudent.level || (isTertiary ? "100L" : ""));
      setCurrentAvatarUrl(editingStudent.user?.avatarUrl || null);
    } else {
      setFullName("");
      setMatricNo("");
      setEmail("");
      setStudentAge("");
      setGuardianName("");
      setGuardianRelationship("");
      setGuardianPhone("");
      setGuardianEmail("");
      setDepartmentId("");
      setClassId("");
      setLevel(isTertiary ? "100L" : "");
      setCurrentAvatarUrl(null);
    }
  }, [open, editingStudent, isTertiary]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId || submitting) return;

    if (!fullName.trim()) {
      toast.error("Please enter the student's full name.");
      return;
    }

    // Email is optional: students without one sign in with their admission number + slip password.
    if (email.trim()) {
      const emailErr = validateRealEmail(email, "Student email");
      if (emailErr) {
        toast.error(emailErr);
        return;
      }
    }

    if (guardianEmail.trim()) {
      const guardianErr = validateRealEmail(guardianEmail, "Parent / guardian email");
      if (guardianErr) {
        toast.error(guardianErr);
        return;
      }
    }

    const parsedAge = studentAge.trim() ? parseInt(studentAge.trim(), 10) : null;
    if (
      studentAge.trim() &&
      (!Number.isFinite(parsedAge) || (parsedAge as number) < 1 || (parsedAge as number) > 120)
    ) {
      toast.error("Please enter a valid student age between 1 and 120.");
      return;
    }

    const selectedClassName = classes.find((c) => c.id === classId)?.name;
    const resolvedLevel =
      selectedClassName ||
      (level.trim() && (isTertiary || level.trim() !== "100L") ? level.trim() : undefined) ||
      (isTertiary ? "100L" : undefined);

    setSubmitting(true);
    try {
      if (editingStudent) {
        await schoolAdminPortalApi.updateStudent(schoolId, editingStudent.id, {
          fullName: fullName.trim(),
          matricOrAdmissionNo: matricNo.trim(),
          email: email.trim() || undefined,
          level: resolvedLevel,
          departmentId: departmentId || null,
          classId: classId || null,
          age: parsedAge,
          guardianName: guardianName.trim() || null,
          guardianRelationship: guardianRelationship.trim() || null,
          guardianPhone: guardianPhone.trim() || null,
          guardianEmail: guardianEmail.trim() || null,
        });
        toast.success("Student & guardian information updated successfully.");
        onClose();
        await onSaved({ mode: "edit" });
      } else {
        const res = await schoolAdminPortalApi.createStudent(schoolId, {
          fullName: fullName.trim(),
          matricOrAdmissionNo: matricNo.trim() || undefined,
          email: email.trim() || undefined,
          level: resolvedLevel,
          departmentId: departmentId || undefined,
          classId: classId || undefined,
          age: parsedAge ?? undefined,
          guardianName: guardianName.trim() || undefined,
          guardianRelationship: guardianRelationship.trim() || undefined,
          guardianPhone: guardianPhone.trim() || undefined,
          guardianEmail: guardianEmail.trim() || undefined,
        });

        const newUserId =
          res?.studentProfile?.userId || res?.studentProfile?.user?.id || null;
        let uploadedUrl: string | null = null;

        if (photoFile && newUserId) {
          try {
            const avatarRes = await schoolAdminPortalApi.uploadMemberAvatar(
              schoolId,
              newUserId,
              photoFile,
            );
            uploadedUrl = avatarRes?.avatarUrl ?? avatarRes?.avatar_url ?? null;
          } catch (photoErr) {
            toast.warning(
              `Student created, but photo upload failed: ${extractWebApiError(photoErr)}`,
            );
          }
        }

        const slipData = {
          ...(res.credentialSlip || res),
          userId: newUserId || undefined,
          avatarUrl: uploadedUrl || undefined,
        };

        toast.success("Student registered & credential slip ready!");
        onClose();
        await onSaved({
          mode: "create",
          credentialSlip: slipData,
          uploadedAvatarUrl: uploadedUrl,
        });
      }
    } catch (err) {
      toast.error(extractWebApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const editUserId = editingStudent?.user?.id;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingStudent ? "Edit Student Profile" : "Register Student"}
      subtitle={
        editingStudent
          ? "Update student identity, placement & guardian details"
          : "Creates institutional profile & generates login credentials"
      }
      maxWidthClass="max-w-2xl"
    >
      <form data-tour="enroll-student-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Student Photo */}
        {editingStudent && editUserId ? (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-3">
            <UserAvatar
              avatarUrl={currentAvatarUrl}
              name={fullName || editingStudent?.user?.fullName}
              size="md"
            />
            <div className="flex-1 space-y-1.5">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                Student photo <span className="font-normal text-slate-400">(optional)</span>
              </p>
              <ImageEditControls
                hasImage={Boolean(currentAvatarUrl)}
                onUpload={async (file) => {
                  const res = await schoolAdminPortalApi.uploadMemberAvatar(
                    schoolId,
                    editUserId,
                    file,
                  );
                  const url = res?.avatarUrl ?? res?.avatar_url ?? null;
                  setCurrentAvatarUrl(url);
                  toast.success("Student photo updated!");
                }}
                onRemove={async () => {
                  await schoolAdminPortalApi.removeMemberAvatar(schoolId, editUserId);
                  setCurrentAvatarUrl(null);
                  toast.success("Student photo removed.");
                }}
              />
            </div>
          </div>
        ) : (
          <ImagePickerField
            label="Student photo"
            shape="circle"
            file={photoFile}
            onChange={setPhotoFile}
            nameForInitials={fullName}
          />
        )}

        {/* 1. Full Name */}
        <div>
          <label className="font-bold text-slate-700 dark:text-slate-200">
            1. Student Full Name *
          </label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Chidi Chukwuma"
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
          />
        </div>

        {/* 2. Matric / Admission No */}
        <div>
          <label className="font-bold text-slate-700 dark:text-slate-200">
            2. {terminology.studentIdLabel} (Auto-Generated if Blank)
          </label>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Leave blank to auto-assign a globally unique ID (format: SCHOOLNAME-STU-XXXXX).
          </p>
          <input
            value={matricNo}
            onChange={(e) => setMatricNo(e.target.value.toUpperCase())}
            placeholder="Leave blank to auto-generate (SCHOOLNAME-STU-XXXXX)"
            className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
          />
        </div>

        {/* 3. Email & 4. Age */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              3. Student Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. amina.yusuf@gmail.com"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              No email? Leave it blank. They&rsquo;ll sign in with their admission number and the
              password on their login slip.
            </p>
          </div>
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-200">
              4. Student Age (Optional)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={studentAge}
              onChange={(e) => setStudentAge(e.target.value)}
              placeholder="e.g. 12"
              className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
            />
          </div>
        </div>

        {/* Parent / Guardian Info Section */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-3">
          <p className="font-extrabold text-slate-800 dark:text-slate-100">
            Parent / Guardian Information (Optional)
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Guardian Full Name
              </label>
              <input
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="e.g. Mrs. Ngozi Chukwuma"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Relationship
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {["Mother", "Father", "Guardian", "Sponsor"].map((rel) => {
                  const active = guardianRelationship === rel;
                  return (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setGuardianRelationship(active ? "" : rel)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {rel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Parent / Guardian Phone Number
              </label>
              <input
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder="e.g. +234 803 123 4567"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300">
                Parent / Guardian Email
              </label>
              <input
                type="email"
                value={guardianEmail}
                onChange={(e) => setGuardianEmail(e.target.value)}
                placeholder="e.g. parent@gmail.com"
                className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
          </div>
        </div>

        {/* 5. Select Department */}
        {departments.length > 0 && (
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              5. Select {terminology.departmentLabel}:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {departments.map((d: any) => {
                const active = departmentId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDepartmentId(active ? "" : d.id)}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                    }`}
                  >
                    {d.code ? `${d.code} - ` : ""}
                    {d.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. Select Class */}
        {classes.length > 0 && (
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-200">
              6. Select {terminology.levelLabel}:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {classes.map((c: any) => {
                const active = classId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setClassId(active ? "" : c.id)}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 py-2.5 font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-[1.6] inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting
              ? editingStudent
                ? "Saving..."
                : "Registering..."
              : editingStudent
                ? "Save Changes"
                : "Register & Generate Slip"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
