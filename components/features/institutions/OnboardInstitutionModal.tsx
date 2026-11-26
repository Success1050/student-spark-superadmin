"use client";

import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Sparkles } from "lucide-react";
import { institutionsApi, mediaApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { useSubscriptionTiers, saKeys } from "@/hooks/useSuperAdminQueries";
import type {
  CredentialsHandoverPack,
  InstitutionType,
} from "@/lib/types/super-admin";
import { formatNaira } from "@/lib/utils/format";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ImagePickerField } from "@/components/ui/ImagePickerField";
import { CredentialsHandoverCard } from "./CredentialsHandoverCard";

export function OnboardInstitutionModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (schoolId: string) => void;
}) {
  const queryClient = useQueryClient();
  const { data: tiersData } = useSubscriptionTiers();
  const tiers = tiersData?.tiers || [];

  const [handoverPack, setHandoverPack] =
    useState<CredentialsHandoverPack | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);

  // Optional images: picked locally, uploaded on submit. Uploaded URLs are cached
  // per File so a retry after a failed onboard does not re-upload.
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [adminPhotoFile, setAdminPhotoFile] = useState<File | null>(null);
  const [uploadedUrls, setUploadedUrls] = useState<{
    logo?: { file: File; url: string };
    avatar?: { file: File; url: string };
  }>({});

  const [name, setName] = useState("");
  const [institutionType, setInstitutionType] =
    useState<InstitutionType>("UNIVERSITY");
  const [schoolCode, setSchoolCode] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");
  const [tierId, setTierId] = useState("");
  const [billingCycle, setBillingCycle] = useState<"free" | "monthly" | "yearly">(
    "free",
  );
  const [initialSessionName, setInitialSessionName] =
    useState("2026/2027 Session");
  const [initialTermName, setInitialTermName] = useState("First Semester");

  const [adminFullName, setAdminFullName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const [includeFinanceOfficer, setIncludeFinanceOfficer] = useState(false);
  const [financeFullName, setFinanceFullName] = useState("");
  const [financeEmail, setFinanceEmail] = useState("");
  const [financePassword, setFinancePassword] = useState("");

  const matchingTiers = useMemo(() => {
    const isTertiary =
      institutionType === "UNIVERSITY" || institutionType === "POLYTECHNIC";
    const expected = isTertiary ? "TERTIARY" : "NON_TERTIARY";
    return tiers.filter(
      (t) =>
        t.isActive &&
        (t.institutionCategory === expected || t.institutionCategory === "ALL"),
    );
  }, [tiers, institutionType]);

  const handleTypeChange = (nextType: InstitutionType) => {
    setInstitutionType(nextType);
    const isTertiary = nextType === "UNIVERSITY" || nextType === "POLYTECHNIC";
    setInitialTermName(isTertiary ? "First Semester" : "First Term");
    setTierId("");
  };

  const resetAndClose = () => {
    setHandoverPack(null);
    setName("");
    setSchoolCode("");
    setContactEmail("");
    setContactPhone("");
    setAddress("");
    setTierId("");
    setAdminFullName("");
    setAdminEmail("");
    setAdminPassword("");
    setIncludeFinanceOfficer(false);
    setFinanceFullName("");
    setFinanceEmail("");
    setFinancePassword("");
    setLogoFile(null);
    setAdminPhotoFile(null);
    setUploadedUrls({});
    setSubmitStage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !adminFullName.trim() || !adminEmail.trim()) {
      toast.error("Institution name, Admin name, and Admin email are required.");
      return;
    }

    setSubmitting(true);
    let logoUrl: string | undefined;
    let adminAvatarUrl: string | undefined;
    try {
      if (logoFile) {
        if (uploadedUrls.logo?.file === logoFile) {
          logoUrl = uploadedUrls.logo.url;
        } else {
          setSubmitStage("Uploading school logo...");
          try {
            const up = await mediaApi.uploadImage(logoFile, "logo");
            logoUrl = up.url;
            setUploadedUrls((prev) => ({ ...prev, logo: { file: logoFile, url: up.url } }));
          } catch (err) {
            toast.error(
              `School logo upload failed: ${extractApiError(err)}. Remove the logo or try again.`,
            );
            return;
          }
        }
      }
      if (adminPhotoFile) {
        if (uploadedUrls.avatar?.file === adminPhotoFile) {
          adminAvatarUrl = uploadedUrls.avatar.url;
        } else {
          setSubmitStage("Uploading admin photo...");
          try {
            const up = await mediaApi.uploadImage(adminPhotoFile, "avatar");
            adminAvatarUrl = up.url;
            setUploadedUrls((prev) => ({
              ...prev,
              avatar: { file: adminPhotoFile, url: up.url },
            }));
          } catch (err) {
            toast.error(
              `Admin photo upload failed: ${extractApiError(err)}. Remove the photo or try again.`,
            );
            return;
          }
        }
      }

      setSubmitStage(null);
      const res = await institutionsApi.onboard({
        logoUrl,
        adminAvatarUrl,
        name: name.trim(),
        institutionType,
        schoolCode: schoolCode.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        address: address.trim() || undefined,
        tierId: tierId || undefined,
        billingCycle,
        initialSessionName: initialSessionName.trim() || undefined,
        initialTermName: initialTermName.trim() || undefined,
        adminFullName: adminFullName.trim(),
        adminEmail: adminEmail.trim(),
        adminPassword: adminPassword.trim() || undefined,
        includeFinanceOfficer,
        financeFullName: includeFinanceOfficer
          ? financeFullName.trim()
          : undefined,
        financeEmail: includeFinanceOfficer ? financeEmail.trim() : undefined,
        financePassword: includeFinanceOfficer
          ? financePassword.trim() || undefined
          : undefined,
      });

      setHandoverPack(res.credentialsHandover);
      void queryClient.invalidateQueries({ queryKey: ["sa", "institutions"] });
      void queryClient.invalidateQueries({ queryKey: saKeys.dashboard("30d") });
      toast.success(res.message);
      if (res.school?.id && onCreated) {
        onCreated(res.school.id);
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
      setSubmitStage(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      title={
        handoverPack
          ? `Credentials Handover · ${handoverPack.schoolName}`
          : "Onboard New Institution"
      }
      subtitle={
        handoverPack
          ? "Copy or forward these verified credentials to the school administration."
          : "Create institution workspace, active session, subscription plan & Admin/Bursar accounts in one atomic step."
      }
      maxWidthClass="max-w-2xl"
    >
      {handoverPack ? (
        <CredentialsHandoverCard pack={handoverPack} onDone={resetAndClose} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5 text-xs">
          {/* Section 1: Institution Identity */}
          <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <Building2 className="h-4 w-4 text-indigo-500" />
              <span>1. Institution Profile & Initial Plan</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <ImagePickerField
                  label="School logo"
                  helpText="Square image works best · JPEG, PNG or WEBP · max 5 MB"
                  file={logoFile}
                  onChange={setLogoFile}
                  shape="rounded"
                  nameForInitials={name}
                  disabled={submitting}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Institution Full Name *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. University of Lagos / Kings College Lagos"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Institution Type *
                </label>
                <select
                  value={institutionType}
                  onChange={(e) =>
                    handleTypeChange(e.target.value as InstitutionType)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="UNIVERSITY">University (Tertiary)</option>
                  <option value="POLYTECHNIC">Polytechnic (Tertiary)</option>
                  <option value="SECONDARY">Secondary / High School</option>
                  <option value="OTHER">Other / Vocational</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Institution Code (Auto if blank)
                </label>
                <input
                  value={schoolCode}
                  onChange={(e) => setSchoolCode(e.target.value.toUpperCase())}
                  placeholder="e.g. UNILAG-2026"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono uppercase focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Subscription Tier (Default Free)
                </label>
                <select
                  value={tierId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTierId(id);
                    const picked = tiers.find((t) => t.id === id);
                    if (!picked || picked.isDefaultFree) {
                      setBillingCycle("free");
                    } else if (billingCycle === "free") {
                      setBillingCycle("monthly");
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Auto-assign Free Starter Tier</option>
                  {matchingTiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (
                      {t.isDefaultFree
                        ? "Free"
                        : `${formatNaira(t.monthlyPriceNaira)}/mo`}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Billing Cycle
                </label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="free">Free</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Initial Session
                </label>
                <input
                  value={initialSessionName}
                  onChange={(e) => setInitialSessionName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Initial Term / Semester
                </label>
                <input
                  value={initialTermName}
                  onChange={(e) => setInitialTermName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Official Phone (Optional)
                </label>
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+234 800 ..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Campus Address (Optional)
                </label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="City, State"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Primary Admin Credentials */}
          <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="font-bold text-slate-900 dark:text-white">
              2. Primary School Administrator Credentials
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <ImagePickerField
                  label="School admin photo"
                  helpText="Clear head-and-shoulders photo · JPEG, PNG or WEBP · max 5 MB"
                  file={adminPhotoFile}
                  onChange={setAdminPhotoFile}
                  shape="circle"
                  nameForInitials={adminFullName}
                  disabled={submitting}
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Admin Full Name *
                </label>
                <input
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="e.g. Prof. Adewale Johnson"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Admin Login Email *
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@institution.edu.ng"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Temporary Password (Auto-generated strong password if blank)
                </label>
                <input
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Leave blank to auto-generate (recommended)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Optional Bursar Account */}
            <label className="flex items-center gap-2 pt-2 cursor-pointer select-none font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeFinanceOfficer}
                onChange={(e) => setIncludeFinanceOfficer(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Also provision a Bursar / School Finance Officer account
            </label>

            {includeFinanceOfficer && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Bursar Full Name *
                  </label>
                  <input
                    required
                    value={financeFullName}
                    onChange={(e) => setFinanceFullName(e.target.value)}
                    placeholder="e.g. Mrs. Bisi Okafor"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Bursar Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={financeEmail}
                    onChange={(e) => setFinanceEmail(e.target.value)}
                    placeholder="bursar@institution.edu.ng"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 font-bold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {submitting
                ? submitStage || "Provisioning Workspace..."
                : "Create Institution & Generate Credentials"}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
