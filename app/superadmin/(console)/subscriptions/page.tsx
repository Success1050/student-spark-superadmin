"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Coins,
  Edit3,
  Gift,
  GraduationCap,
  KeyRound,
  History,
  Layers,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
} from "lucide-react";
import { subscriptionsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { confirmDialog } from "@/lib/utils/confirm";
import {
  useBillingEnforcement,
  useExpiringSubscriptions,
  useGlobalUsersList,
  useIndependentFeatureCatalog,
  useIndependentPlans,
  useInstitutionsList,
  useModuleCatalog,
  useSubscriptionHistory,
  useSubscriptionTiers,
  useTierQuote,
} from "@/hooks/useSuperAdminQueries";
import type {
  IndependentPlan,
  InstitutionBillingCycle,
  SubscriptionTier,
} from "@/lib/types/super-admin";
import { formatDate, formatNaira } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { DataTableSkeleton, ErrorState, PaginationBar } from "@/components/ui/DataState";
import { TierBuilderModal } from "@/components/features/subscriptions/TierBuilderModal";
import { IndependentPlanModal } from "@/components/features/subscriptions/IndependentPlanModal";
import { SubscriptionGuideCard } from "@/components/features/subscriptions/SubscriptionGuideCard";
import { SparkCreditsPanel } from "@/components/features/subscriptions/SparkCreditsPanel";
import { PremiumStudyPanel } from "@/components/features/subscriptions/PremiumStudyPanel";
import { FeatureAccessPanel } from "@/components/features/subscriptions/FeatureAccessPanel";
import { PersonalCoveragePanel } from "@/components/features/subscriptions/PersonalCoveragePanel";
import {
  RenewSchoolModal,
  type RenewableSchool,
} from "@/components/features/subscriptions/RenewSchoolModal";
import {
  QuoteSummary,
  isPerStudentTier,
  perTermPriceLabel,
} from "@/components/features/subscriptions/QuoteSummary";

type SubTab = "PLANS" | "ASSIGN" | "OVERRIDES" | "RENEWALS";
type IndTab = "IND_PLANS" | "IND_ASSIGN" | "IND_OVERRIDES";
type Audience = "INSTITUTIONS" | "INDEPENDENT" | "CREDITS" | "PREMIUM_STUDY" | "ACCESS_RULES";

function SubscriptionsContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialSchoolId = searchParams.get("schoolId") || "";
  const audienceParam = searchParams.get("audience");
  const initialAudience: Audience =
    audienceParam === "INDEPENDENT" ||
    audienceParam === "CREDITS" ||
    audienceParam === "PREMIUM_STUDY" ||
    audienceParam === "ACCESS_RULES"
      ? audienceParam
      : "INSTITUTIONS";
  const [audience, setAudience] = useState<Audience>(initialAudience);
  const [tab, setTab] = useState<SubTab>(initialSchoolId ? "OVERRIDES" : "PLANS");
  const [indTab, setIndTab] = useState<IndTab>("IND_PLANS");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<SubscriptionTier | null>(null);
  const [indModalOpen, setIndModalOpen] = useState(false);
  const [editingIndPlan, setEditingIndPlan] = useState<IndependentPlan | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const aud = searchParams.get("audience");
    if (
      aud === "INDEPENDENT" ||
      aud === "INSTITUTIONS" ||
      aud === "CREDITS" ||
      aud === "PREMIUM_STUDY" ||
      aud === "ACCESS_RULES"
    ) {
      setAudience(aud);
    }
  }, [searchParams]);

  // Queries
  const { data: enforcementData } = useBillingEnforcement();
  const {
    data: tiersData,
    isLoading: tiersLoading,
    isError: tiersIsError,
    error: tiersError,
    refetch: refetchTiers,
  } = useSubscriptionTiers();
  const { data: catalogData } = useModuleCatalog();
  const { data: schoolsData } = useInstitutionsList({ page: 1, limit: 100 });
  const { data: indPlansData, isLoading: indPlansLoading } =
    useIndependentPlans(audience === "INDEPENDENT");
  const { data: indCatalogData } = useIndependentFeatureCatalog(
    audience === "INDEPENDENT",
  );
  const { data: indUsersData } = useGlobalUsersList(
    { category: "INDEPENDENT", page: 1, limit: 100 },
    audience === "INDEPENDENT",
  );

  const [historyPage, setHistoryPage] = useState(1);
  const { data: expiringData } = useExpiringSubscriptions(
    14,
    audience === "INSTITUTIONS" && tab === "RENEWALS",
  );
  const { data: historyData } = useSubscriptionHistory(
    { page: historyPage, limit: 20 },
    audience === "INSTITUTIONS" && tab === "RENEWALS",
  );

  const tiers = tiersData?.tiers || [];
  const schools = schoolsData?.data || [];
  const modules = catalogData?.modules || [];
  const indPlans = indPlansData?.plans || [];
  const indFeatures = indCatalogData?.features || [];
  const indUsers = indUsersData?.data || [];

  // Assign Form State (Institutions)
  const [assignTierId, setAssignTierId] = useState("");
  const [assignMode, setAssignMode] = useState<
    "SELECTED" | "ALL_TERTIARY" | "ALL_NON_TERTIARY" | "ALL_SCHOOLS"
  >("SELECTED");
  const [selectedSchoolIds, setSelectedSchoolIds] = useState<string[]>([]);
  const [assignCycle, setAssignCycle] = useState<InstitutionBillingCycle>(
    "monthly",
  );
  const [assignTerms, setAssignTerms] = useState(1);
  /** null = use the quoted amount (single school) or let the backend price each school. */
  const [assignAmountOverride, setAssignAmountOverride] = useState<string | null>(
    null,
  );
  const [overCapacityNotice, setOverCapacityNotice] = useState<{
    tierName: string;
    items: Array<{ schoolId: string; name: string; students: number; limit: number }>;
  } | null>(null);
  const [renewSchool, setRenewSchool] = useState<RenewableSchool | null>(null);
  const [assignStartDate, setAssignStartDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [assignDurationDays, setAssignDurationDays] = useState(30);
  const [assignNotes, setAssignNotes] = useState("");

  const assignTier = tiers.find((t) => t.id === assignTierId) || null;
  const singleAssignSchoolId =
    assignMode === "SELECTED" && selectedSchoolIds.length === 1
      ? selectedSchoolIds[0]
      : undefined;
  // Per-student quotes are always per term, so only quote them on the termly cycle.
  const assignIsPaid =
    assignCycle !== "free" &&
    !assignTier?.isDefaultFree &&
    !(isPerStudentTier(assignTier) && assignCycle !== "termly");
  const assignQuoteQuery = useTierQuote(
    assignTierId || undefined,
    {
      schoolId: singleAssignSchoolId,
      terms: assignCycle === "termly" ? assignTerms : 1,
      billingCycle: assignCycle,
    },
    Boolean(singleAssignSchoolId) && assignIsPaid,
  );
  const assignQuote = singleAssignSchoolId ? assignQuoteQuery.data : undefined;
  const assignAmountValue =
    assignAmountOverride ?? (assignQuote ? String(assignQuote.amountNaira) : "");

  /** Pick a tier in the assign form; per-student tiers default to termly billing. */
  const chooseAssignTier = (t: SubscriptionTier | null) => {
    setAssignTierId(t?.id || "");
    setAssignAmountOverride(null);
    if (!t) return;
    if (t.isDefaultFree) setAssignCycle("free");
    else if (isPerStudentTier(t)) setAssignCycle("termly");
    else {
      setAssignCycle("monthly");
      setAssignDurationDays(30);
    }
  };

  // Custom Free Feature Overrides Form State (Institutions)
  const [overrideSchoolId, setOverrideSchoolId] = useState(initialSchoolId);
  const [overrideModules, setOverrideModules] = useState<string[]>([]);
  const [overrideExpiresAt, setOverrideExpiresAt] = useState("");
  const [overrideNotes, setOverrideNotes] = useState("");

  // Independent Assign Form State
  const [indAssignPlanCode, setIndAssignPlanCode] = useState<string>("premium");
  const [indAssignAll, setIndAssignAll] = useState(false);
  const [indSelectedUserIds, setIndSelectedUserIds] = useState<string[]>([]);
  const [indAssignCycle, setIndAssignCycle] = useState<"monthly" | "yearly">(
    "monthly",
  );
  const [indAssignStartDate, setIndAssignStartDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [indAssignDurationDays, setIndAssignDurationDays] = useState(30);
  const [indAssignNotes, setIndAssignNotes] = useState("");

  // Independent Custom Free Features State
  const [indOverrideUserId, setIndOverrideUserId] = useState("");
  const [indOverrideFeatures, setIndOverrideFeatures] = useState<string[]>([]);
  const [indOverrideExpiresAt, setIndOverrideExpiresAt] = useState("");
  const [indOverrideNotes, setIndOverrideNotes] = useState("");

  const activeOverrideSchool = useMemo(
    () => schools.find((s: any) => s.id === overrideSchoolId) || null,
    [schools, overrideSchoolId],
  );

  useEffect(() => {
    if (activeOverrideSchool) {
      setOverrideModules(activeOverrideSchool.customFreeModules || []);
    }
  }, [activeOverrideSchool]);

  const activeIndOverrideUser = useMemo(
    () => indUsers.find((u: any) => u.id === indOverrideUserId) || null,
    [indUsers, indOverrideUserId],
  );

  useEffect(() => {
    if (activeIndOverrideUser) {
      setIndOverrideFeatures(activeIndOverrideUser.customFreeFeatures || []);
    }
  }, [activeIndOverrideUser]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["sa", "subscriptions"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "institutions"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "users"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    void queryClient.invalidateQueries({ queryKey: ["sa", "settings"] });
  };

  const handleToggleEnforcement = async (
    target: "INSTITUTIONS" | "INDEPENDENT",
  ) => {
    const current =
      target === "INSTITUTIONS"
        ? Boolean(enforcementData?.enforceInstitutionSubscriptions)
        : Boolean(enforcementData?.enforceIndependentSubscriptions);
    const next = !current;
    const label =
      target === "INSTITUTIONS"
        ? "Institution Subscriptions"
        : "Independent Learner Subscriptions";

    const ok = await confirmDialog({
      title: next
        ? `Enable Paid Enforcement for ${label}?`
        : `Switch ${label} to Free Launch Mode?`,
      message: next
        ? `Enable PAID BILLING ENFORCEMENT for ${label}?\n\nFeatures, daily quotas, and plan student/staff seat limits outside each user's or school's assigned tier will be enforced immediately.`
        : `Switch ${label} back to FREE LAUNCH MODE?\n\nAll features, study quotas, and seat creation caps will unlock for free immediately (suspended accounts remain blocked).`,
      confirmLabel: next ? "Enable Enforcement" : "Switch to Free Launch",
      variant: next ? "warning" : "primary",
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await subscriptionsApi.updateEnforcement(
        target === "INSTITUTIONS"
          ? { enforceInstitutionSubscriptions: next }
          : { enforceIndependentSubscriptions: next },
      );
      toast.success(
        res.message ||
          `${label} ${next ? "enforced" : "switched to Free Launch Mode"}.`,
      );
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleIndPlan = async (plan: IndependentPlan) => {
    setBusy(true);
    try {
      const res = await subscriptionsApi.toggleIndependentPlan(
        plan.id,
        !plan.isActive,
      );
      toast.success(res.message || `Updated ${plan.name} status.`);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleIndAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indAssignAll && indSelectedUserIds.length === 0) {
      toast.error(
        "Select at least one independent learner or toggle Apply to All Independents.",
      );
      return;
    }

    setBusy(true);
    try {
      const res = await subscriptionsApi.assignIndependent({
        planCode: indAssignPlanCode,
        applyToAllIndependents: indAssignAll,
        userIds: indAssignAll ? undefined : indSelectedUserIds,
        billingCycle:
          indAssignPlanCode === "free" ? undefined : indAssignCycle,
        startDate: indAssignStartDate || undefined,
        durationDays:
          indAssignPlanCode === "free" ? undefined : indAssignDurationDays,
        notes: indAssignNotes.trim() || undefined,
      });
      toast.success(res.message || "Independent plan assignment completed.");
      setIndSelectedUserIds([]);
      setIndAssignNotes("");
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveIndOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indOverrideUserId) {
      toast.error("Select an independent learner first.");
      return;
    }
    setBusy(true);
    try {
      const res = await subscriptionsApi.setIndependentCustomFeatures(
        indOverrideUserId,
        {
          features: indOverrideFeatures,
          expiresAt: indOverrideExpiresAt || null,
          notes: indOverrideNotes.trim() || undefined,
        },
      );
      toast.success(res.message || "Independent custom free features updated.");
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTier = async (t: SubscriptionTier) => {
    setBusy(true);
    try {
      const res = await subscriptionsApi.toggleTier(t.id, !t.isActive);
      toast.success(res.message);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTier = async (t: SubscriptionTier) => {
    const confirmed = await confirmDialog({
      title: "Delete Subscription Plan?",
      message: `Delete plan "${t.name}"?`,
      confirmLabel: "Delete Plan",
      variant: "danger",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await subscriptionsApi.deleteTier(t.id);
      toast.success(res.message);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTierId) {
      toast.error("Select a subscription tier first.");
      return;
    }
    if (assignMode === "SELECTED" && selectedSchoolIds.length === 0) {
      toast.error("Select at least one institution.");
      return;
    }

    setBusy(true);
    try {
      const res = await subscriptionsApi.assign({
        tierId: assignTierId,
        schoolIds: assignMode === "SELECTED" ? selectedSchoolIds : undefined,
        institutionCategory:
          assignMode === "ALL_TERTIARY"
            ? "TERTIARY"
            : assignMode === "ALL_NON_TERTIARY"
              ? "NON_TERTIARY"
              : assignMode === "ALL_SCHOOLS"
                ? "ALL"
                : undefined,
        billingCycle: assignCycle,
        terms: assignCycle === "termly" ? assignTerms : undefined,
        startDate: assignStartDate || undefined,
        // Termly: the backend works out the length from the number of terms.
        durationDays: assignCycle === "termly" ? undefined : assignDurationDays,
        // Only a single school gets an explicit amount; otherwise the backend prices each school.
        amountPaidNaira:
          singleAssignSchoolId && assignIsPaid && assignAmountValue.trim() !== ""
            ? Number(assignAmountValue)
            : undefined,
        notes: assignNotes.trim() || undefined,
      });
      if (Array.isArray(res.overCapacity) && res.overCapacity.length > 0) {
        toast.warning(res.message, { duration: 10_000 });
        setOverCapacityNotice({
          tierName: res.tierName || assignTier?.name || "selected plan",
          items: res.overCapacity,
        });
      } else {
        toast.success(res.message);
        setOverCapacityNotice(null);
      }
      setSelectedSchoolIds([]);
      setAssignNotes("");
      setAssignAmountOverride(null);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCustomOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideSchoolId) {
      toast.error("Select an institution first.");
      return;
    }
    setBusy(true);
    try {
      const res = await subscriptionsApi.setCustomModules(overrideSchoolId, {
        modules: overrideModules,
        expiresAt: overrideExpiresAt || null,
        notes: overrideNotes.trim() || undefined,
      });
      toast.success(res.message);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRenewSchool = async (schoolId: string, billingCycle: "monthly" | "yearly") => {
    setBusy(true);
    try {
      const res = await subscriptionsApi.renew(schoolId, {
        billingCycle,
        durationDays: billingCycle === "yearly" ? 365 : 30,
      });
      toast.success(res.message);
      invalidateAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const tertiaryTiers = tiers.filter((t) => t.institutionCategory === "TERTIARY");
  const nonTertiaryTiers = tiers.filter(
    (t) => t.institutionCategory === "NON_TERTIARY",
  );
  const universalTiers = tiers.filter((t) => t.institutionCategory === "ALL");

  const renderTierSection = (title: string, list: SubscriptionTier[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          {title}
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <div
              key={t.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                t.isActive
                  ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs"
                  : "border-rose-300/60 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/10 opacity-85"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                        {t.code}
                      </span>
                      {t.isDefaultFree && (
                        <StatusBadge label="DEFAULT FREE" tone="emerald" />
                      )}
                    </div>
                    <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      {t.name}
                    </h4>
                  </div>
                  <StatusBadge label={t.isActive ? "ACTIVE" : "INACTIVE"} />
                </div>

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {t.description || "Modular feature subscription tier"}
                </p>

                {isPerStudentTier(t) && !t.isDefaultFree ? (
                  <div className="mt-4">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatNaira(t.pricePerStudentPerTermNaira || 0)}
                      </span>
                      <span className="text-xs text-slate-400">/ student / term</span>
                    </div>
                    <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {perTermPriceLabel(t)}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {t.monthlyPriceNaira === 0
                        ? "Free"
                        : formatNaira(t.monthlyPriceNaira)}
                    </span>
                    {t.monthlyPriceNaira > 0 && (
                      <span className="text-xs text-slate-400">
                        /mo · {formatNaira(t.yearlyPriceNaira)}/yr
                      </span>
                    )}
                  </div>
                )}

                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  {t.maxStudentSeats.toLocaleString()} student seats ·{" "}
                  {t.maxStaffSeats} staff ·{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {t._count?.schools ?? 0} schools assigned
                  </strong>
                </p>

                <div className="mt-3 flex flex-wrap gap-1">
                  {t.enabledModules.map((mod) => (
                    <span
                      key={mod}
                      className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {mod.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    chooseAssignTier(t);
                    setTab("ASSIGN");
                  }}
                  className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Assign to Schools →
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTier(t);
                      setBuilderOpen(true);
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    title="Edit Plan & Modules"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleTier(t)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-600 cursor-pointer"
                    title={t.isActive ? "Deactivate Plan" : "Activate Plan"}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  {!t.isDefaultFree && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteTier(t)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 cursor-pointer"
                      title="Delete Plan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <SubscriptionGuideCard />

      {/* 1-Click Free Launch Mode / Billing Enforcement Control Banner */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Platform Launch Billing Enforcement Controls
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Keep everything unlocked for free during launch, then enforce pre-configured tiers and quotas in 1 click when ready.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Suspended users &amp; schools stay blocked in both modes
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Institutions Enforcement Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Institution Subscriptions
                </span>
                <StatusBadge
                  label={
                    enforcementData?.enforceInstitutionSubscriptions
                      ? "BILLING ENFORCED"
                      : "FREE LAUNCH MODE"
                  }
                  tone={
                    enforcementData?.enforceInstitutionSubscriptions
                      ? "amber"
                      : "emerald"
                  }
                />
              </div>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                {enforcementData?.enforceInstitutionSubscriptions
                  ? "School module locks & plan expiry checks are actively enforced."
                  : "All 16 institutional modules are unlocked free for active schools."}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleToggleEnforcement("INSTITUTIONS")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
                enforcementData?.enforceInstitutionSubscriptions
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : "bg-indigo-600 hover:bg-indigo-500"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {enforcementData?.enforceInstitutionSubscriptions
                ? "Switch to Free Launch Mode"
                : "Enforce School Subscriptions"}
            </button>
          </div>

          {/* Independent Learners Enforcement Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">
                  Independent Learner Subscriptions
                </span>
                <StatusBadge
                  label={
                    enforcementData?.enforceIndependentSubscriptions
                      ? "BILLING ENFORCED"
                      : "FREE LAUNCH MODE"
                  }
                  tone={
                    enforcementData?.enforceIndependentSubscriptions
                      ? "amber"
                      : "emerald"
                  }
                />
              </div>
              <p className="mt-1 text-slate-500 dark:text-slate-400">
                {enforcementData?.enforceIndependentSubscriptions
                  ? "Free/Premium/Pro daily AI quotas & feature gates are enforced."
                  : "Independent learners enjoy unlimited free AI, PQ & study tools at launch."}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleToggleEnforcement("INDEPENDENT")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-bold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
                enforcementData?.enforceIndependentSubscriptions
                  ? "bg-emerald-600 hover:bg-emerald-500"
                  : "bg-violet-600 hover:bg-violet-500"
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {enforcementData?.enforceIndependentSubscriptions
                ? "Switch to Free Launch Mode"
                : "Enforce Independent Plans"}
            </button>
          </div>
        </div>
      </div>

      {/* Top Audience Switcher: Institutions vs Independent Learners */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setAudience("INSTITUTIONS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold transition-colors cursor-pointer ${
              audience === "INSTITUTIONS"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Building2 className="h-4 w-4" />
            Institutions ({tiers.length} Tiers)
          </button>
          <button
            type="button"
            onClick={() => setAudience("INDEPENDENT")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold transition-colors cursor-pointer ${
              audience === "INDEPENDENT"
                ? "bg-violet-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <UserCheck className="h-4 w-4" />
            Independent Learners ({indPlans.length || 3} Tiers)
          </button>
          <button
            type="button"
            onClick={() => setAudience("CREDITS")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold transition-colors cursor-pointer ${
              audience === "CREDITS"
                ? "bg-amber-500 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Coins className="h-4 w-4" />
            Spark Credits
          </button>
          <button
            type="button"
            onClick={() => setAudience("PREMIUM_STUDY")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold transition-colors cursor-pointer ${
              audience === "PREMIUM_STUDY"
                ? "bg-violet-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            Premium Study
          </button>
          <button
            type="button"
            onClick={() => setAudience("ACCESS_RULES")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-bold transition-colors cursor-pointer ${
              audience === "ACCESS_RULES"
                ? "bg-indigo-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <KeyRound className="h-4 w-4" />
            Access Rules
          </button>
        </div>
      </div>

      {/* Feature access rules: publishing, opportunity apply, partner invites (plan / credits) */}
      {audience === "ACCESS_RULES" && (
        <div className="space-y-6">
          <PersonalCoveragePanel />
          <FeatureAccessPanel />
        </div>
      )}

      {/* AUDIENCE 3: SPARK CREDITS */}
      {audience === "CREDITS" && <SparkCreditsPanel />}

      {/* AUDIENCE 4: PREMIUM STUDY (daily allowances per personal plan) */}
      {audience === "PREMIUM_STUDY" && (
        <PremiumStudyPanel onEditCosts={() => setAudience("CREDITS")} />
      )}

      {/* AUDIENCE 2: INDEPENDENT LEARNERS SUBSCRIPTIONS */}
      {audience === "INDEPENDENT" && (
        <div className="space-y-6">
          <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
            {[
              {
                key: "IND_PLANS",
                label: "Plans & Daily Quotas Configurator",
                icon: SlidersHorizontal,
              },
              {
                key: "IND_ASSIGN",
                label: "1-Click & Bulk Plan Assign",
                icon: CheckCircle2,
              },
              {
                key: "IND_OVERRIDES",
                label: "Custom Free Features",
                icon: Gift,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setIndTab(item.key as IndTab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition-colors cursor-pointer ${
                    indTab === item.key
                      ? "bg-violet-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {indTab === "IND_PLANS" && (
            <div className="space-y-4">
              {indPlansLoading ? (
                <DataTableSkeleton rows={4} />
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {indPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className={`flex flex-col justify-between rounded-2xl border p-5 transition-all ${
                        plan.isActive
                          ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs"
                          : "border-rose-300/60 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/10 opacity-85"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold uppercase text-violet-600 dark:text-violet-400">
                                {plan.code}
                              </span>
                              {plan.isDefaultFree && (
                                <StatusBadge label="DEFAULT FREE" tone="emerald" />
                              )}
                            </div>
                            <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                              {plan.name}
                            </h4>
                          </div>
                          <StatusBadge
                            label={plan.isActive ? "ACTIVE" : "INACTIVE"}
                            tone={plan.isActive ? "emerald" : "rose"}
                          />
                        </div>

                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                          {plan.description || "Independent learner tier"}
                        </p>

                        <div className="mt-4 flex items-baseline gap-2">
                          <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {plan.price === 0 ? "Free" : formatNaira(plan.price)}
                          </span>
                          {plan.price > 0 && (
                            <span className="text-xs text-slate-400">
                              /mo · {formatNaira(plan.yearlyPriceNaira || plan.price * 9)}/yr
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-[11px] font-medium text-slate-500">
                          <strong className="text-slate-800 dark:text-slate-200">
                            {plan.subscribersCount.toLocaleString()}
                          </strong>{" "}
                          independent learners currently on this tier
                        </p>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 p-2.5 text-[11px]">
                          <div>
                            Notes/day:{" "}
                            <strong>
                              {plan.dailyNoteLimit === -1 ? "Unlimited" : plan.dailyNoteLimit}
                            </strong>
                          </div>
                          <div>
                            Plans/day:{" "}
                            <strong>
                              {plan.dailyStudyPlanLimit === -1
                                ? "Unlimited"
                                : plan.dailyStudyPlanLimit}
                            </strong>
                          </div>
                          <div>
                            Quizzes/day:{" "}
                            <strong>
                              {plan.dailyQuizLimit === -1 ? "Unlimited" : plan.dailyQuizLimit}
                            </strong>
                          </div>
                          <div>
                            PQ/day:{" "}
                            <strong>
                              {plan.dailyPqLimit === -1 ? "Unlimited" : plan.dailyPqLimit}
                            </strong>
                          </div>
                          <div className="col-span-2">
                            AI Tutor Turns/day:{" "}
                            <strong>
                              {plan.dailyAiTutorLimit === -1
                                ? "Unlimited"
                                : plan.dailyAiTutorLimit}
                            </strong>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1">
                          {plan.enabledModules.map((mod) => (
                            <span
                              key={mod}
                              className="rounded-md bg-violet-50 dark:bg-violet-950/40 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300"
                            >
                              {mod.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setIndAssignPlanCode(plan.code);
                            setIndTab("IND_ASSIGN");
                          }}
                          className="font-bold text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                        >
                          Assign to Learners →
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIndPlan(plan);
                              setIndModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Configure Plan
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleIndPlan(plan)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-amber-600 cursor-pointer"
                            title={plan.isActive ? "Deactivate Plan" : "Activate Plan"}
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {indTab === "IND_ASSIGN" && (
            <form
              onSubmit={handleIndAssignSubmit}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs"
            >
              <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Target Independent Learners
                  </h3>
                  <label className="inline-flex items-center gap-2 rounded-xl border border-violet-300 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 px-3 py-1.5 font-bold text-violet-700 dark:text-violet-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={indAssignAll}
                      onChange={(e) => setIndAssignAll(e.target.checked)}
                    />
                    Apply to ALL Independent Learners (1-Click)
                  </label>
                </div>

                {indAssignAll ? (
                  <div className="rounded-xl border border-violet-300/60 bg-violet-50/60 dark:bg-violet-950/20 p-4 text-violet-900 dark:text-violet-200">
                    All existing independent learners (and any matching cohort) will be upgraded or moved to{" "}
                    <strong className="uppercase">{indAssignPlanCode}</strong> immediately.
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {indUsers.map((u: any) => {
                      const checked = indSelectedUserIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setIndSelectedUserIds((prev) =>
                                  prev.includes(u.id)
                                    ? prev.filter((id) => id !== u.id)
                                    : [...prev, u.id],
                                )
                              }
                            />
                            <UserAvatar
                              avatarUrl={u.avatarUrl}
                              name={u.fullName}
                              email={u.email}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">
                                {u.fullName || u.email}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>
                          <StatusBadge
                            label={(u.plan || "free").toUpperCase()}
                            tone={u.plan === "free" ? "slate" : "indigo"}
                          />
                        </label>
                      );
                    })}
                    {indUsers.length === 0 && (
                      <p className="p-6 text-center text-slate-500">
                        No independent learners registered yet.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Independent Plan Assignment
                </h3>

                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Select Tier *
                  </label>
                  <select
                    value={indAssignPlanCode}
                    onChange={(e) => setIndAssignPlanCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="free">Free Starter (₦0)</option>
                    <option value="premium">Premium Scholar</option>
                    <option value="pro">Unlimited Pro</option>
                  </select>
                </div>

                {indAssignPlanCode !== "free" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Billing Cycle
                        </label>
                        <select
                          value={indAssignCycle}
                          onChange={(e) =>
                            setIndAssignCycle(e.target.value as "monthly" | "yearly")
                          }
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                        >
                          <option value="monthly">Monthly</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Duration (Days)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={indAssignDurationDays}
                          onChange={(e) =>
                            setIndAssignDurationDays(Number(e.target.value))
                          }
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={indAssignStartDate}
                        onChange={(e) => setIndAssignStartDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    value={indAssignNotes}
                    onChange={(e) => setIndAssignNotes(e.target.value)}
                    placeholder="e.g. Top scholar promo reward"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-violet-600 py-2.5 font-bold text-white shadow-sm hover:bg-violet-500 disabled:opacity-60 cursor-pointer"
                >
                  {busy ? "Applying Plan..." : "Assign Plan to Learners"}
                </button>
              </div>
            </form>
          )}

          {indTab === "IND_OVERRIDES" && (
            <form
              onSubmit={handleSaveIndOverrides}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Select Independent Learner *
                  </label>
                  <select
                    value={indOverrideUserId}
                    onChange={(e) => setIndOverrideUserId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option value="">Choose an independent user...</option>
                    {indUsers.map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName || u.email} ({u.plan})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Gift Expiry Date (Optional / Blank = Permanent)
                  </label>
                  <input
                    type="date"
                    value={indOverrideExpiresAt}
                    onChange={(e) => setIndOverrideExpiresAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Reason / Note
                  </label>
                  <input
                    value={indOverrideNotes}
                    onChange={(e) => setIndOverrideNotes(e.target.value)}
                    placeholder="e.g. Beta scholar unlock"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
              </div>

              {activeIndOverrideUser ? (
                <>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Base Tier:{" "}
                      <strong className="uppercase">
                        {activeIndOverrideUser.plan || "free"}
                      </strong>
                    </span>
                    <span className="text-slate-500">
                      Toggle capabilities below to gift complimentary access to this learner.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {indFeatures.map((feat) => {
                      const gifted = indOverrideFeatures.includes(feat.key);
                      return (
                        <button
                          key={feat.key}
                          type="button"
                          onClick={() =>
                            setIndOverrideFeatures((prev) =>
                              prev.includes(feat.key)
                                ? prev.filter((x) => x !== feat.key)
                                : [...prev, feat.key],
                            )
                          }
                          className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            gifted
                              ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15"
                              : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                          }`}
                        >
                          <div
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              gifted
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {gifted && <Check className="h-3 w-3" />}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {feat.label}
                            </p>
                            <p className="text-[10px] text-slate-400 line-clamp-2">
                              {feat.description}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                    >
                      <Gift className="h-4 w-4" />
                      {busy ? "Saving..." : "Save Custom Free Features"}
                    </button>
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-slate-500">
                  Select an independent learner above to configure complimentary feature overrides.
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {/* AUDIENCE 1: INSTITUTIONS */}
      {audience === "INSTITUTIONS" && (
        <>
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 text-xs">
              {[
                { key: "PLANS", label: "Plan Builder", icon: Layers },
                { key: "ASSIGN", label: "1-Click & Bulk Assign", icon: CheckCircle2 },
                { key: "OVERRIDES", label: "Custom Free Features", icon: Gift },
                { key: "RENEWALS", label: "Renewals & History", icon: CalendarClock },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key as SubTab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold transition-colors cursor-pointer ${
                      tab === item.key
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingTier(null);
                setBuilderOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Modular Plan
            </button>
          </div>

          {/* TAB 1: PLAN BUILDER */}
          {tab === "PLANS" && (
        <div className="space-y-8">
          {tiersIsError && !tiersData ? (
            <ErrorState
              title="Couldn't load subscription tiers"
              error={tiersError}
              onRetry={() => void refetchTiers()}
            />
          ) : tiersLoading ? (
            <DataTableSkeleton rows={5} />
          ) : (
            <>
              {renderTierSection(
                "Tertiary Plans (Universities & Polytechnics)",
                tertiaryTiers,
              )}
              {renderTierSection(
                "Non-Tertiary Plans (Secondary & K-12 Schools)",
                nonTertiaryTiers,
              )}
              {renderTierSection("Universal Plans", universalTiers)}
            </>
          )}
        </div>
      )}

      {/* TAB 2: 1-CLICK & BULK ASSIGN */}
      {tab === "ASSIGN" && (
        <div className="space-y-4">
          {overCapacityNotice && overCapacityNotice.items.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs space-y-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-extrabold text-amber-800 dark:text-amber-200">
                  Seat Capacity Warning for &ldquo;{overCapacityNotice.tierName}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setOverCapacityNotice(null)}
                  className="rounded-lg border border-amber-500/30 px-2.5 py-1 font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-amber-900 dark:text-amber-100">
                {overCapacityNotice.items.map((o) => (
                  <li key={o.schoolId}>
                    <strong>{o.name}:</strong> {o.students.toLocaleString()} students (plan allows{" "}
                    {o.limit.toLocaleString()}) — existing students are kept, but the school cannot add new students until upgraded.
                  </li>
                ))}
              </ul>
            </div>
          )}

        <form
          onSubmit={handleAssignSubmit}
          className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs"
        >
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Select Target Institutions or Category Group
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: "SELECTED", label: "Pick Institutions" },
                { key: "ALL_TERTIARY", label: "All Tertiary" },
                { key: "ALL_NON_TERTIARY", label: "All Non-Tertiary" },
                { key: "ALL_SCHOOLS", label: "All Schools" },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setAssignMode(m.key as any)}
                  className={`rounded-xl border px-3 py-2.5 font-bold transition-colors cursor-pointer ${
                    assignMode === m.key
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {assignMode === "SELECTED" ? (
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {schools.map((s: any) => {
                  const checked = selectedSchoolIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedSchoolIds((prev) =>
                              prev.includes(s.id)
                                ? prev.filter((id) => id !== s.id)
                                : [...prev, s.id],
                            )
                          }
                          className="h-4 w-4 rounded"
                        />
                        <SchoolLogo logoUrl={s.logoUrl} name={s.name} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            {s.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {s.schoolCode} · Current:{" "}
                            {s.tier?.name || "Free Starter"}
                          </p>
                        </div>
                      </div>
                      <StatusBadge label={s.institutionType} />
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-4 text-indigo-800 dark:text-indigo-200">
                <strong>Bulk Category Assignment Selected:</strong> Every school
                under{" "}
                <strong className="underline">
                  {assignMode.replace("ALL_", "").replace(/_/g, " ")}
                </strong>{" "}
                will immediately inherit the chosen plan modules and start/expiry
                window.
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Subscription Schedule
            </h3>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Subscription Tier *
              </label>
              <select
                required
                value={assignTierId}
                onChange={(e) =>
                  chooseAssignTier(tiers.find((t) => t.id === e.target.value) || null)
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Choose a plan...</option>
                {tiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.institutionCategory}] {t.name}
                    {isPerStudentTier(t) && !t.isDefaultFree
                      ? ` (${formatNaira(t.pricePerStudentPerTermNaira || 0)}/student/term)`
                      : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Billing Cycle
                </label>
                <select
                  value={assignCycle}
                  onChange={(e) => {
                    const c = e.target.value as InstitutionBillingCycle;
                    setAssignCycle(c);
                    setAssignAmountOverride(null);
                    if (c !== "termly") setAssignDurationDays(c === "yearly" ? 365 : 30);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                >
                  <option value="free">Free</option>
                  <option value="termly">Termly (per term)</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              {assignCycle === "termly" ? (
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Number of Terms
                  </label>
                  <select
                    value={assignTerms}
                    onChange={(e) => {
                      setAssignTerms(Number(e.target.value));
                      setAssignAmountOverride(null);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} term{n === 1 ? "" : "s"}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={assignDurationDays}
                    onChange={(e) => setAssignDurationDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 tabular-nums"
                  />
                </div>
              )}
            </div>

            {assignTierId && assignIsPaid && (
              singleAssignSchoolId ? (
                <>
                  <QuoteSummary
                    quote={assignQuote}
                    loading={assignQuoteQuery.isLoading}
                    error={assignQuoteQuery.isError}
                  />
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Amount Paid (₦)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={assignAmountValue}
                      onChange={(e) => setAssignAmountOverride(e.target.value)}
                      placeholder="Leave blank to use the plan price"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Filled in from the quote. Change it if the school paid a different amount.
                    </p>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 text-slate-600 dark:text-slate-300">
                  {isPerStudentTier(assignTier) && assignCycle === "termly"
                    ? "Each school is charged for its own student count (students × price × terms). Pick a single school to see its quote."
                    : "Each school is recorded at the plan price. Pick a single school to see a quote and enter the amount paid."}
                </p>
              )
            )}

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Subscription Start Date
              </label>
              <input
                type="date"
                value={assignStartDate}
                onChange={(e) => setAssignStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Assignment Notes (Optional)
              </label>
              <input
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="e.g. Term 2 enterprise onboarding"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 py-2.5 font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Applying Entitlements..." : "Assign Plan & Activate Now"}
            </button>
          </div>
        </form>
        </div>
      )}

      {/* TAB 3: CUSTOM FREE FEATURE OVERRIDES */}
      {tab === "OVERRIDES" && (
        <form
          onSubmit={handleSaveCustomOverrides}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Select Institution *
              </label>
              <select
                value={overrideSchoolId}
                onChange={(e) => setOverrideSchoolId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Choose an institution...</option>
                {schools.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.schoolCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Gift Expiry Date (Optional / Blank = Permanent)
              </label>
              <input
                type="date"
                value={overrideExpiresAt}
                onChange={(e) => setOverrideExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Reason / Note
              </label>
              <input
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                placeholder="e.g. Complimentary AI pilot"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
            </div>
          </div>

          {activeOverrideSchool ? (
            <>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Base Plan:{" "}
                  <strong>
                    {activeOverrideSchool.entitlements?.tierName || "Free Starter"}
                  </strong>{" "}
                  ({activeOverrideSchool.institutionType})
                </span>
                <span className="text-slate-500">
                  Toggle extra features below to unlock them for free immediately.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {modules.map((m) => {
                  const gifted = overrideModules.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        setOverrideModules((prev) =>
                          prev.includes(m.key)
                            ? prev.filter((x) => x !== m.key)
                            : [...prev, m.key],
                        )
                      }
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        gifted
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          gifted
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 dark:border-slate-600"
                        }`}
                      >
                        {gifted && <Check className="h-3 w-3" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {m.label}
                        </p>
                        <p className="text-[10px] text-slate-400">{m.category}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                >
                  <Gift className="h-4 w-4" />
                  {busy ? "Updating..." : "Save Custom Free Features"}
                </button>
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-slate-500">
              Select an institution above to configure complimentary feature overrides.
            </p>
          )}
        </form>
      )}

      {/* TAB 4: RENEWALS & HISTORY */}
      {tab === "RENEWALS" && (
        <div className="space-y-6 text-xs">
          {/* Expiring Soon */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-500" />
              Expiring or Expired Paid Plans ({expiringData?.schools?.length || 0})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(expiringData?.schools || []).map((s: any) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <SchoolLogo logoUrl={s.logoUrl} name={s.name} size="md" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {s.name}{" "}
                        <span className="font-mono text-slate-400">
                          ({s.schoolCode})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Plan: {s.tier?.name} · Ends:{" "}
                        <strong>{formatDate(s.subscriptionEnd)}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRenewSchool(s)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      title="Renew with a price quote (termly, monthly or yearly)"
                    >
                      <CalendarClock className="h-3.5 w-3.5" /> Renew with quote
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRenewSchool(s.id, "monthly")}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-1.5 font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> +30 Days
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRenewSchool(s.id, "yearly")}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
                    >
                      +1 Year
                    </button>
                  </div>
                </div>
              ))}
              {(expiringData?.schools || []).length === 0 && (
                <p className="px-5 py-8 text-center text-slate-500">
                  No paid school subscriptions expiring within 14 days.
                </p>
              )}
            </div>
          </div>

          {/* History Ledger */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-500" />
              Subscription Assignment & Change History
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Institution</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Tier</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(historyData?.data || []).map((h: any) => (
                    <tr key={h.id}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                        {h.school ? (
                          <div className="flex items-center gap-2 min-w-[160px]">
                            <SchoolLogo
                              logoUrl={h.school.logoUrl}
                              name={h.school.name}
                              size="xs"
                            />
                            <span>{h.school.name}</span>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge label={h.action} />
                      </td>
                      <td className="px-4 py-2.5">{h.newTier?.name || "—"}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                        {h.amountPaidNaira > 0
                          ? formatNaira(h.amountPaidNaira)
                          : "₦0"}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {formatDate(h.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {historyData?.pagination && (
              <PaginationBar
                page={historyData.pagination.page}
                totalPages={historyData.pagination.totalPages}
                total={historyData.pagination.total}
                onPageChange={setHistoryPage}
              />
            )}
          </div>
        </div>
      )}
        </>
      )}

      <TierBuilderModal
        open={builderOpen}
        tier={editingTier}
        onClose={() => setBuilderOpen(false)}
      />

      <RenewSchoolModal
        key={renewSchool?.id || "none"}
        school={renewSchool}
        onClose={() => setRenewSchool(null)}
      />

      <IndependentPlanModal
        open={indModalOpen}
        plan={editingIndPlan}
        onClose={() => setIndModalOpen(false)}
      />
    </div>
  );
}

export default function SubscriptionsPage() {
  return (
    <Suspense fallback={<DataTableSkeleton rows={6} />}>
      <SubscriptionsContent />
    </Suspense>
  );
}
