"use client";

import { Lock, Save, Unlock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { PlatformSettingsResponse } from "@/lib/types/super-admin";

type Config = PlatformSettingsResponse["config"];

/** Keep in sync with GAME_KEYS in the backend (src/modules/games/game-access.service.ts). */
export const ARCADE_GAMES: { key: string; label: string; note: string }[] = [
  { key: "QUIZ", label: "Quiz", note: "Solo multiple choice" },
  { key: "SPEED_MATH", label: "Speed Math", note: "Solo maths sprint" },
  { key: "MEMORY_MATCH", label: "Memory Match", note: "Solo pairs game" },
  { key: "CONCEPT_SCRAMBLE", label: "Concept Scramble", note: "Solo word puzzle" },
  { key: "ORDER_IT", label: "Order It", note: "Put steps / events in order" },
  { key: "TRUE_FALSE", label: "True or False Blitz", note: "Rapid swipe statements" },
  { key: "BATTLE_1V1", label: "1v1 Battle", note: "Live duel with a friend" },
  { key: "GROUP_BATTLE", label: "Group Battle", note: "Live room (also see limits below)" },
];

interface Rule {
  enabled: boolean;
  subscribersOnly: boolean;
  freeDailyPlays: string;
}

function readRules(config?: Config): Record<string, Rule> {
  const src = (config?.gameAccessJson || {}) as Record<string, Partial<{ enabled: boolean; subscribersOnly: boolean; freeDailyPlays: number }>>;
  const out: Record<string, Rule> = {};
  for (const g of ARCADE_GAMES) {
    const r = src[g.key] || {};
    out[g.key] = {
      enabled: r.enabled !== false,
      subscribersOnly: Boolean(r.subscribersOnly),
      freeDailyPlays: String(r.freeDailyPlays ?? 0),
    };
  }
  return out;
}

/** Changes whenever the saved rules change (use as the card's `key`). */
export function gameAccessConfigKey(config?: Config): string {
  return config ? JSON.stringify(config.gameAccessJson ?? null) : "loading";
}

interface Props {
  config?: Config;
  saving: boolean;
  onSave: (payload: Record<string, unknown>) => void | Promise<void>;
}

/**
 * Per-game locks: switch any Arcade game off, or make it subscribers-only with a number of
 * free plays per day for free-plan students. Everything is open by default.
 */
export default function GameAccessSettingsCard({ config, saving, onSave }: Props) {
  const [rules, setRules] = useState<Record<string, Rule>>(() => readRules(config));

  const update = (key: string, patch: Partial<Rule>) =>
    setRules((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));

  const freeValid = (v: string) => {
    const n = Number(v);
    return v.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 100;
  };
  const valid = ARCADE_GAMES.every((g) => freeValid(rules[g.key].freeDailyPlays));
  const lockedCount = ARCADE_GAMES.filter((g) => rules[g.key].enabled && rules[g.key].subscribersOnly).length;
  const offCount = ARCADE_GAMES.filter((g) => !rules[g.key].enabled).length;

  const setAll = (patch: Partial<Rule>) =>
    setRules((prev) => Object.fromEntries(Object.entries(prev).map(([k, r]) => [k, { ...r, ...patch }])));

  const save = () => {
    if (!valid) {
      toast.error("Free plays per day must be a whole number from 0 to 100.");
      return;
    }
    const gameAccessJson: Record<string, { enabled: boolean; subscribersOnly: boolean; freeDailyPlays: number }> = {};
    for (const g of ARCADE_GAMES) {
      const r = rules[g.key];
      gameAccessJson[g.key] = {
        enabled: r.enabled,
        subscribersOnly: r.subscribersOnly,
        freeDailyPlays: Number(r.freeDailyPlays),
      };
    }
    void onSave({ gameAccessJson });
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Game access</h3>
          <p className="mt-0.5 text-slate-500 max-w-2xl">
            Lock any game behind a subscription, give free-plan students a few free plays a day, or switch a game off.
            Students on a paid plan (personal or school) are never limited. Changes reach the app within about 30
            seconds.
          </p>
        </div>
        <div className="flex gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-amber-50 dark:bg-amber-950 px-2.5 py-1 text-amber-700 dark:text-amber-300">
            {lockedCount} subscribers-only
          </span>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-slate-600 dark:text-slate-300">
            {offCount} off
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAll({ enabled: true, subscribersOnly: false })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Unlock className="h-3.5 w-3.5" /> Open every game
        </button>
        <button
          type="button"
          onClick={() => setAll({ enabled: true, subscribersOnly: true })}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Lock className="h-3.5 w-3.5" /> Lock every game
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full min-w-[560px] text-left">
          <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2.5 font-bold">Game</th>
              <th className="px-3 py-2.5 font-bold">Available</th>
              <th className="px-3 py-2.5 font-bold">Subscribers only</th>
              <th className="px-3 py-2.5 font-bold">Free plays / day</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ARCADE_GAMES.map((g) => {
              const r = rules[g.key];
              const badFree = !freeValid(r.freeDailyPlays);
              return (
                <tr key={g.key} className={r.enabled ? "" : "opacity-60"}>
                  <td className="px-4 py-3">
                    <span className="block font-bold text-slate-900 dark:text-white">{g.label}</span>
                    <span className="block text-[11px] text-slate-500">{g.note}</span>
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`${g.label} available`}
                      checked={r.enabled}
                      onChange={(e) => update(g.key, { enabled: e.target.checked })}
                      className="h-4 w-4 cursor-pointer"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label={`${g.label} subscribers only`}
                      checked={r.subscribersOnly}
                      disabled={!r.enabled}
                      onChange={(e) => update(g.key, { subscribersOnly: e.target.checked })}
                      className="h-4 w-4 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      aria-label={`${g.label} free plays per day`}
                      value={r.freeDailyPlays}
                      disabled={!r.enabled || !r.subscribersOnly}
                      onChange={(e) => update(g.key, { freeDailyPlays: e.target.value })}
                      aria-invalid={badFree}
                      className={`w-20 rounded-lg border bg-slate-50 dark:bg-slate-950 px-2 py-1 tabular-nums disabled:opacity-50 ${
                        badFree ? "border-rose-400 dark:border-rose-600" : "border-slate-200 dark:border-slate-700"
                      }`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-400">
        Free plays only apply to subscribers-only games: 0 means free-plan students can&apos;t play it at all; 3 means
        three free games a day, then an upgrade prompt.
      </p>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving || !valid}
          onClick={save}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? "Applying..." : "Save Game Access"}
        </button>
      </div>
    </div>
  );
}
