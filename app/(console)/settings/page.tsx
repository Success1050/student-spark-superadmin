"use client";

import React, { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import GameAccessSettingsCard, {
  gameAccessConfigKey,
} from "@/components/features/subscriptions/GameAccessSettingsCard";
import GroupBattleSettingsCard, {
  groupBattleConfigKey,
} from "@/components/features/subscriptions/GroupBattleSettingsCard";
import {
  CheckCircle2,
  Cpu,
  Gamepad2,
  Globe2,
  KeyRound,
  Plus,
  Save,
  Shield,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { settingsApi } from "@/lib/api/super-admin.api";
import { extractApiError } from "@/lib/api/client";
import { saKeys, usePlatformSettings } from "@/hooks/useSuperAdminQueries";
import { useAuthStore } from "@/store/auth.store";
import { formatRelativeTime } from "@/lib/utils/format";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { UserAvatar } from "@/components/ui/Avatars";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { DataTableSkeleton, ErrorState } from "@/components/ui/DataState";

type SettingsTab = "AI_MODELS" | "SOURCES" | "FINANCIAL_SAFETY" | "ARCADE" | "OPERATORS";

export default function PlatformSettingsPage() {
  const queryClient = useQueryClient();
  const currentOperator = useAuthStore((s) => s.user);
  const [tab, setTab] = useState<SettingsTab>("AI_MODELS");
  const [saving, setSaving] = useState(false);

  const {
    data: settingsData,
    isLoading,
    isError: settingsIsError,
    error: settingsError,
    refetch: refetchSettings,
  } = usePlatformSettings();
  const { data: operatorsData } = useQuery({
    queryKey: saKeys.operators(),
    queryFn: () => settingsApi.listOperators(),
    enabled: tab === "OPERATORS",
  });

  // Form States
  const [aiProvider, setAiProvider] = useState<"OPENAI" | "GEMINI">("OPENAI");
  const [aiTutorModel, setAiTutorModel] = useState("gpt-4o-mini");
  const [aiSummarizerModel, setAiSummarizerModel] = useState("gpt-4o-mini");
  const [aiQuizModel, setAiQuizModel] = useState("gpt-4o-mini");
  const [aiResearchModel, setAiResearchModel] = useState("gpt-4o-mini");
  const [geminiApiKeyOverride, setGeminiApiKeyOverride] = useState("");
  const [aiAutoEnabled, setAiAutoEnabled] = useState(false);
  const [aiIntervalHours, setAiIntervalHours] = useState(24);

  const [researchSources, setResearchSources] = useState<any[]>([]);
  const [bookSources, setBookSources] = useState<any[]>([]);

  const [newSrcName, setNewSrcName] = useState("");
  const [newSrcCategory, setNewSrcCategory] = useState("SCHOLARSHIP");
  const [newSrcType, setNewSrcType] = useState<"RSS" | "HTML">("RSS");
  const [newSrcUrl, setNewSrcUrl] = useState("");

  const [mktPercent, setMktPercent] = useState(20);
  const [refPercent, setRefPercent] = useState(20);
  const [schoolBountyPercent, setSchoolBountyPercent] = useState(10);
  const [feePercent, setFeePercent] = useState(1.5);
  const [minWithdrawNaira, setMinWithdrawNaira] = useState(1000);
  const [convenienceFeeNaira, setConvenienceFeeNaira] = useState(300);
  const [requireOtp, setRequireOtp] = useState(true);
  const [allowPublicSignups, setAllowPublicSignups] = useState(true);
  const [enforceInstitutions, setEnforceInstitutions] = useState(false);
  const [enforceIndependents, setEnforceIndependents] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");

  // AI note gating (free-plan limits for heavy AI summaries)
  const [gateLargeNotes, setGateLargeNotes] = useState(false);
  const [largeNoteThreshold, setLargeNoteThreshold] = useState<string>("60");
  const [gateOcr, setGateOcr] = useState(false);

  // Operator Invite Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [opName, setOpName] = useState("");
  const [opEmail, setOpEmail] = useState("");
  const [opTier, setOpTier] = useState<"ROOT" | "OPERATIONS" | "FINANCE" | "CONTENT">(
    "OPERATIONS",
  );
  const [opTempPassword, setOpTempPassword] = useState<string | null>(null);

  useEffect(() => {
    const cfg = settingsData?.config;
    if (!cfg) return;
    setAiProvider(cfg.aiProvider || "OPENAI");
    setAiTutorModel(cfg.aiTutorModel || "gpt-4o-mini");
    setAiSummarizerModel(cfg.aiSummarizerModel || "gpt-4o-mini");
    setAiQuizModel(cfg.aiQuizModel || "gpt-4o-mini");
    setAiResearchModel(cfg.aiResearchModel || "gpt-4o-mini");
    setAiAutoEnabled(Boolean(cfg.aiResearchAutoEnabled));
    setAiIntervalHours(cfg.aiResearchIntervalHours || 24);
    setResearchSources(
      Array.isArray(cfg.aiResearchSourcesJson) ? cfg.aiResearchSourcesJson : [],
    );
    setBookSources(
      Array.isArray(cfg.aiBookSourcesJson) ? cfg.aiBookSourcesJson : [],
    );
    setMktPercent(cfg.marketplacePlatformPercent);
    setRefPercent(cfg.studentReferralCommissionPercent);
    setSchoolBountyPercent(cfg.schoolReferralBountyPercent);
    setFeePercent(cfg.schoolFeeTransactionFeePercent);
    setMinWithdrawNaira(Math.round((cfg.minimumWithdrawalKobo || 100000) / 100));
    setConvenienceFeeNaira(
      Math.round((cfg.paystackConvenienceFeeKobo || 30000) / 100),
    );
    setRequireOtp(Boolean(cfg.requireSuperAdminOtp));
    setAllowPublicSignups(Boolean(cfg.allowPublicSignups));
    setEnforceInstitutions(Boolean(cfg.enforceInstitutionSubscriptions));
    setEnforceIndependents(Boolean(cfg.enforceIndependentSubscriptions));
    setMaintenanceMode(Boolean(cfg.maintenanceMode));
    setMaintenanceMessage(cfg.maintenanceMessage || "");
    setGateLargeNotes(Boolean(cfg.requireSubscriptionForLargeNotes));
    setLargeNoteThreshold(String(cfg.largeNotePageThreshold ?? 60));
    setGateOcr(Boolean(cfg.requireSubscriptionForOcr));
  }, [settingsData]);

  const thresholdNumber = Number(largeNoteThreshold);
  const thresholdValid =
    largeNoteThreshold.trim() !== "" &&
    Number.isInteger(thresholdNumber) &&
    thresholdNumber >= 1 &&
    thresholdNumber <= 5000;

  const handleSaveNoteGating = () => {
    if (!thresholdValid) {
      toast.error("Large-document threshold must be a whole number between 1 and 5000 pages.");
      return;
    }
    void handleSaveSettings({
      requireSubscriptionForLargeNotes: gateLargeNotes,
      largeNotePageThreshold: thresholdNumber,
      requireSubscriptionForOcr: gateOcr,
    });
  };

  const modelChoices =
    settingsData?.supportedAiModels?.[aiProvider] ||
    (aiProvider === "GEMINI"
      ? ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"]
      : ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"]);

  const handleProviderSwitch = (nextProvider: "OPENAI" | "GEMINI") => {
    setAiProvider(nextProvider);
    const defaultModel =
      nextProvider === "GEMINI" ? "gemini-2.5-flash" : "gpt-4o-mini";
    setAiTutorModel(defaultModel);
    setAiSummarizerModel(defaultModel);
    setAiQuizModel(defaultModel);
    setAiResearchModel(defaultModel);
  };

  const handleSaveSettings = async (payload: Record<string, any>) => {
    setSaving(true);
    try {
      await settingsApi.updatePlatform(payload);
      toast.success("Platform configuration updated immediately.");
      setGeminiApiKeyOverride("");
      void queryClient.invalidateQueries({ queryKey: saKeys.settings() });
      void queryClient.invalidateQueries({ queryKey: saKeys.enforcement() });
      void queryClient.invalidateQueries({ queryKey: ["sa", "dashboard"] });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddResearchSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSrcName.trim() || !newSrcUrl.trim()) return;
    let domain = "custom-source";
    try {
      domain = new URL(newSrcUrl.trim()).hostname.replace(/^www\./, "");
    } catch {}
    const next = [
      ...researchSources,
      {
        id: `src-custom-${Date.now()}`,
        name: newSrcName.trim(),
        category: newSrcCategory,
        type: newSrcType,
        url: newSrcUrl.trim(),
        domain,
        enabled: true,
      },
    ];
    setResearchSources(next);
    setNewSrcName("");
    setNewSrcUrl("");
    void handleSaveSettings({ aiResearchSourcesJson: next });
  };

  const handleInviteOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await settingsApi.inviteOperator({
        fullName: opName.trim(),
        email: opEmail.trim(),
        permissionTier: opTier,
      });
      toast.success(res.message);
      setOpTempPassword(res.temporaryPassword || null);
      setOpName("");
      setOpEmail("");
      void queryClient.invalidateQueries({ queryKey: saKeys.operators() });
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleOperatorUpdate = async (
    id: string,
    payload: {
      isSuperAdminActive?: boolean;
      superAdminPermissionTier?: string;
      resetPassword?: boolean;
    },
  ) => {
    try {
      const res = await settingsApi.updateOperator(id, payload);
      toast.success(res.message);
      if (res.temporaryPassword) {
        toast.info(`New temp password: ${res.temporaryPassword}`);
      }
      void queryClient.invalidateQueries({ queryKey: saKeys.operators() });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  if (settingsIsError && !settingsData) {
    return (
      <ErrorState
        title="Couldn't load platform settings"
        error={settingsError}
        onRetry={() => void refetchSettings()}
      />
    );
  }
  if (isLoading || !settingsData) return <DataTableSkeleton rows={6} />;

  const cfg = settingsData.config;

  return (
    <div className="space-y-6 text-xs">
      {/* Sub-navigation */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
        {[
          { key: "AI_MODELS", label: "AI Provider & Models (OpenAI / Gemini)", icon: Cpu },
          { key: "SOURCES", label: "Verified Scraper & Book Sources", icon: Globe2 },
          { key: "FINANCIAL_SAFETY", label: "Fees, Commissions & Safety", icon: Shield },
          { key: "ARCADE", label: "Arcade & Group Battles", icon: Gamepad2 },
          { key: "OPERATORS", label: "SuperAdmin Operators Team", icon: ShieldCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as SettingsTab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold cursor-pointer ${
                tab === item.key
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: AI ENGINE & SWITCHER */}
      {tab === "AI_MODELS" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Active AI Provider Selection (Runtime Instant Switch)
            </h3>
            <p className="mt-0.5 text-slate-500">
              OpenAI is selected by default. Switch cleanly between OpenAI and Google Gemini for AI Tutor, Note Summarizer, Quiz Generator, and Research Verification.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleProviderSwitch("OPENAI")}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                aiProvider === "OPENAI"
                  ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/15 ring-2 ring-indigo-500/20"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  OpenAI (Default)
                </span>
                <StatusBadge
                  label={cfg.hasEnvOpenAiKey ? "KEY READY" : "NO ENV KEY"}
                  tone={cfg.hasEnvOpenAiKey ? "emerald" : "amber"}
                />
              </div>
              <p className="mt-1 text-slate-500">
                GPT-4o-mini, GPT-4o, GPT-4.1-mini, GPT-4.1, and o4-mini models.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleProviderSwitch("GEMINI")}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                aiProvider === "GEMINI"
                  ? "border-cyan-500 bg-cyan-50/70 dark:bg-cyan-500/15 ring-2 ring-cyan-500/20"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Gemini
                </span>
                <StatusBadge
                  label={
                    cfg.hasGeminiKeyOverride || cfg.hasEnvGeminiKey
                      ? "KEY READY"
                      : "NEEDS KEY"
                  }
                  tone={
                    cfg.hasGeminiKeyOverride || cfg.hasEnvGeminiKey
                      ? "emerald"
                      : "amber"
                  }
                />
              </div>
              <p className="mt-1 text-slate-500">
                Gemini 2.5 Flash, Gemini 2.5 Pro, and Gemini 2.0 Flash models.
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: "AI Tutor Chat Model", value: aiTutorModel, set: setAiTutorModel },
              {
                label: "Note Summarizer & OCR Model",
                value: aiSummarizerModel,
                set: setAiSummarizerModel,
              },
              {
                label: "Quiz & Olympiad Generator Model",
                value: aiQuizModel,
                set: setAiQuizModel,
              },
              {
                label: "Web Opportunities & Book Curation Model",
                value: aiResearchModel,
                set: setAiResearchModel,
              },
            ].map((field) => (
              <div key={field.label}>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {field.label}
                </label>
                <select
                  value={field.value}
                  onChange={(e) => field.set(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                >
                  {modelChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Optional Gemini API Key Override (leave blank to keep existing)
              </label>
              <input
                type="password"
                value={geminiApiKeyOverride}
                onChange={(e) => setGeminiApiKeyOverride(e.target.value)}
                placeholder={
                  cfg.hasGeminiKeyOverride
                    ? "•••••••••••••• (Override active)"
                    : "AIzaSy..."
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-4">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiAutoEnabled}
                  onChange={(e) => setAiAutoEnabled(e.target.checked)}
                />
                Enable Scheduled AI Research
              </label>
              <div className="flex items-center gap-2">
                <span>Every</span>
                <input
                  type="number"
                  min={6}
                  max={168}
                  value={aiIntervalHours}
                  onChange={(e) => setAiIntervalHours(Number(e.target.value))}
                  className="w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                />
                <span>hours</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                handleSaveSettings({
                  aiProvider,
                  aiTutorModel,
                  aiSummarizerModel,
                  aiQuizModel,
                  aiResearchModel,
                  aiResearchAutoEnabled: aiAutoEnabled,
                  aiResearchIntervalHours: aiIntervalHours,
                  ...(geminiApiKeyOverride.trim()
                    ? { geminiApiKeyOverride: geminiApiKeyOverride.trim() }
                    : {}),
                })
              }
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "Applying..." : "Save AI Engine Config"}
            </button>
          </div>
        </div>
      )}

      {/* AI NOTE GATING (free-plan limits) */}
      {tab === "AI_MODELS" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              AI Note Summaries · Free Plan Limits
            </h3>
            <p className="mt-0.5 text-slate-500">
              Large documents (e.g. full textbooks) and scanned PDFs / photos that need OCR are the most expensive
              AI jobs. When a limit below is on, students on a free plan who upload such a document are asked to
              subscribe before an AI summary is generated. Paid subscribers are never affected. Both are off by default.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gateLargeNotes}
                  onChange={(e) => setGateLargeNotes(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                <span>
                  <span className="block font-bold text-slate-900 dark:text-white">
                    Require a subscription for large documents
                  </span>
                  <span className="block text-slate-500">
                    Free-plan students can&apos;t get AI summaries for documents longer than the page threshold below.
                  </span>
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2 pl-7">
                <label htmlFor="large-note-threshold" className="font-semibold text-slate-700 dark:text-slate-300">
                  Large-document threshold
                </label>
                <input
                  id="large-note-threshold"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={5000}
                  step={1}
                  value={largeNoteThreshold}
                  onChange={(e) => setLargeNoteThreshold(e.target.value)}
                  aria-invalid={!thresholdValid}
                  className={`w-24 rounded-xl border bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 tabular-nums ${
                    thresholdValid
                      ? "border-slate-200 dark:border-slate-700"
                      : "border-rose-400 dark:border-rose-600"
                  }`}
                />
                <span className="text-slate-500">pages (1–5000, default 60)</span>
                {!thresholdValid && (
                  <span className="w-full text-[11px] text-rose-600 dark:text-rose-400">
                    Enter a whole number between 1 and 5000.
                  </span>
                )}
                {thresholdValid && (
                  <span className="w-full text-[11px] text-slate-400">
                    Documents with more than {thresholdNumber} page{thresholdNumber === 1 ? "" : "s"} count as large.
                    {!gateLargeNotes && " (Only applies when the limit above is on.)"}
                  </span>
                )}
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={gateOcr}
                onChange={(e) => setGateOcr(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>
                <span className="block font-bold text-slate-900 dark:text-white">
                  Require a subscription for scanned documents (OCR)
                </span>
                <span className="block text-slate-500">
                  Free-plan students can&apos;t get AI summaries for scanned PDFs or photos of pages that need text
                  recognition (OCR). Normal text-based PDFs are not affected.
                </span>
              </span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving || !thresholdValid}
              onClick={handleSaveNoteGating}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? "Applying..." : "Save Note Limits"}
            </button>
          </div>
        </div>
      )}

      {/* ARCADE: LIVE GROUP BATTLES */}
      {tab === "ARCADE" && (
        <GameAccessSettingsCard
          key={gameAccessConfigKey(settingsData?.config)}
          config={settingsData?.config}
          saving={saving}
          onSave={handleSaveSettings}
        />
      )}
      {tab === "ARCADE" && (
        <GroupBattleSettingsCard
          key={groupBattleConfigKey(settingsData?.config)}
          config={settingsData?.config}
          saving={saving}
          onSave={handleSaveSettings}
        />
      )}

      {/* TAB 2: RESEARCH & BOOK SOURCES */}
      {tab === "SOURCES" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Verified Scholarships, News, Jobs & Events Sources
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {researchSources.map((src, idx) => (
                <div
                  key={src.id || idx}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={src.category} />
                      <span className="font-bold text-slate-900 dark:text-white">
                        {src.name}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                      [{src.type}] {src.url}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(src.enabled)}
                      onChange={() => {
                        const updated = researchSources.map((s, i) =>
                          i === idx ? { ...s, enabled: !s.enabled } : s,
                        );
                        setResearchSources(updated);
                        void handleSaveSettings({ aiResearchSourcesJson: updated });
                      }}
                    />
                    {src.enabled ? "Enabled" : "Disabled"}
                  </label>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddResearchSource}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800"
            >
              <input
                required
                value={newSrcName}
                onChange={(e) => setNewSrcName(e.target.value)}
                placeholder="Source name..."
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <select
                value={newSrcCategory}
                onChange={(e) => setNewSrcCategory(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="SCHOLARSHIP">SCHOLARSHIP</option>
                <option value="NEWS">NEWS</option>
                <option value="JOB_VACANCY">JOB_VACANCY</option>
                <option value="ACADEMIC_EVENT">ACADEMIC_EVENT</option>
                <option value="GRANT_HACKATHON">GRANT_HACKATHON</option>
              </select>
              <select
                value={newSrcType}
                onChange={(e) => setNewSrcType(e.target.value as any)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              >
                <option value="RSS">RSS Feed</option>
                <option value="HTML">HTML Page</option>
              </select>
              <input
                required
                type="url"
                value={newSrcUrl}
                onChange={(e) => setNewSrcUrl(e.target.value)}
                placeholder="https://example.com/feed/"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                + Add Source
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Open-Access Academic Book Repositories
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {bookSources.map((src, idx) => (
                <div
                  key={src.id || idx}
                  className="flex items-center justify-between px-4 py-2.5"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {src.name} ({src.provider})
                    </p>
                    <p className="font-mono text-[11px] text-slate-400">
                      {src.apiUrl} · License: {src.licenseDefault}
                    </p>
                  </div>
                  <StatusBadge
                    label={src.enabled ? "ACTIVE" : "DISABLED"}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FINANCIALS & SAFETY */}
      {tab === "FINANCIAL_SAFETY" && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold mb-1">
                Marketplace Platform Commission (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={mktPercent}
                onChange={(e) => setMktPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Student Referral Commission (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={refPercent}
                onChange={(e) => setRefPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                School Referral Bounty (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={schoolBountyPercent}
                onChange={(e) => setSchoolBountyPercent(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                School Fee Gateway Fee (%)
              </label>
              <input
                type="number"
                step="0.1"
                value={feePercent}
                onChange={(e) => setFeePercent(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Minimum Wallet Withdrawal (₦)
              </label>
              <input
                type="number"
                value={minWithdrawNaira}
                onChange={(e) => setMinWithdrawNaira(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">
                Paystack Convenience Fee (₦)
              </label>
              <input
                type="number"
                value={convenienceFeeNaira}
                onChange={(e) => setConvenienceFeeNaira(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="flex flex-wrap gap-6">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireOtp}
                  onChange={(e) => setRequireOtp(e.target.checked)}
                />
                Require 6-Digit Email OTP on SuperAdmin Login
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPublicSignups}
                  onChange={(e) => setAllowPublicSignups(e.target.checked)}
                />
                Allow Public Independent Student Signups
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceInstitutions}
                  onChange={(e) => setEnforceInstitutions(e.target.checked)}
                />
                Enforce Institution Subscriptions &amp; Module Locks (Off = Free Launch Mode)
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-indigo-700 dark:text-indigo-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceIndependents}
                  onChange={(e) => setEnforceIndependents(e.target.checked)}
                />
                Enforce Independent Learner Subscriptions &amp; Daily Quotas (Off = Free Launch Mode)
              </label>
              <label className="inline-flex items-center gap-2 font-semibold text-rose-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                />
                Platform Maintenance Mode
              </label>
            </div>

            {maintenanceMode && (
              <input
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Maintenance notice displayed to mobile users..."
                className="w-full rounded-xl border border-rose-300 bg-rose-50/40 dark:bg-slate-950 px-3 py-2"
              />
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                handleSaveSettings({
                  marketplacePlatformPercent: mktPercent,
                  studentReferralCommissionPercent: refPercent,
                  schoolReferralBountyPercent: schoolBountyPercent,
                  schoolFeeTransactionFeePercent: feePercent,
                  minimumWithdrawalKobo: minWithdrawNaira * 100,
                  paystackConvenienceFeeKobo: convenienceFeeNaira * 100,
                  requireSuperAdminOtp: requireOtp,
                  allowPublicSignups,
                  enforceInstitutionSubscriptions: enforceInstitutions,
                  enforceIndependentSubscriptions: enforceIndependents,
                  maintenanceMode,
                  maintenanceMessage: maintenanceMessage.trim() || null,
                })
              }
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Save className="h-4 w-4" /> Save Financial & Safety Settings
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: SUPERADMIN OPERATORS */}
      {tab === "OPERATORS" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Authorized SuperAdmin Operators
              </h3>
              <p className="text-slate-500">
                Only operators explicitly added and active here can authenticate into this portal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpTempPassword(null);
                setInviteOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              Invite SuperAdmin Operator
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Operator</th>
                  <th className="px-4 py-3">Permission Tier</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Sign-In</th>
                  <th className="px-4 py-3 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(operatorsData?.operators || []).map((op) => {
                  const isSelf = op.id === currentOperator?.id;
                  return (
                    <tr key={op.id}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          <UserAvatar
                            avatarUrl={op.avatarUrl}
                            name={op.fullName}
                            email={op.email}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white">
                              {op.fullName || op.email}{" "}
                              {isSelf && (
                                <span className="text-[10px] text-indigo-500">(You)</span>
                              )}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{op.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={op.superAdminPermissionTier || "ROOT"}
                          tone="indigo"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={op.isSuperAdminActive ? "ACTIVE" : "REVOKED"}
                          tone={op.isSuperAdminActive ? "emerald" : "rose"}
                        />
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatRelativeTime(op.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleOperatorUpdate(op.id, { resetPassword: true })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" /> Reset Pw
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOperatorUpdate(op.id, {
                                  isSuperAdminActive: !op.isSuperAdminActive,
                                })
                              }
                              className={`rounded-lg px-2.5 py-1 font-bold text-white cursor-pointer ${
                                op.isSuperAdminActive
                                  ? "bg-rose-600 hover:bg-rose-500"
                                  : "bg-emerald-600 hover:bg-emerald-500"
                              }`}
                            >
                              {op.isSuperAdminActive ? "Revoke" : "Reinstate"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite Operator Modal */}
      <ModalDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite SuperAdmin Operator"
        subtitle="Creates a dedicated SUPER_ADMIN account with email OTP verification."
      >
        {opTempPassword ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <div>
                <p className="font-bold text-emerald-800 dark:text-emerald-200">
                  Operator Invited!
                </p>
                <p className="mt-1">
                  Temporary Password:{" "}
                  <strong className="font-mono text-sm">{opTempPassword}</strong>
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInviteOperator} className="space-y-3.5">
            <div>
              <label className="block font-semibold mb-1">Full Name *</label>
              <input
                required
                value={opName}
                onChange={(e) => setOpName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Email *</label>
              <input
                type="email"
                required
                value={opEmail}
                onChange={(e) => setOpEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Permission Tier</label>
              <select
                value={opTier}
                onChange={(e) => setOpTier(e.target.value as any)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="OPERATIONS">OPERATIONS</option>
                <option value="FINANCE">FINANCE</option>
                <option value="CONTENT">CONTENT</option>
                <option value="ROOT">ROOT</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {saving ? "Provisioning..." : "Create Operator"}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
