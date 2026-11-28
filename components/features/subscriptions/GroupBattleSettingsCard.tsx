"use client";

import { Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { PlatformSettingsResponse } from "@/lib/types/super-admin";

type Config = PlatformSettingsResponse["config"];

interface Props {
  config?: Config;
  saving: boolean;
  onSave: (payload: Record<string, unknown>) => void | Promise<void>;
}

const OK = "border-slate-200 dark:border-slate-700";
const BAD = "border-rose-400 dark:border-rose-600";

function parseInt0(v: string, min: number, max: number): number | null {
  const n = Number(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function NumberField({
  id,
  label,
  help,
  value,
  onChange,
  min,
  max,
  invalid,
  unlimitedAtZero,
}: {
  id: string;
  label: string;
  help: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
  max: number;
  invalid: boolean;
  unlimitedAtZero?: boolean;
}) {
  const isUnlimited = unlimitedAtZero && value.trim() === "0";
  return (
    <label htmlFor={id} className="block">
      <span className="block font-semibold text-slate-700 dark:text-slate-300">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid}
          className={`w-24 rounded-xl border bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 tabular-nums ${invalid ? BAD : OK}`}
        />
        {isUnlimited && (
          <span className="rounded-full bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            Unlimited
          </span>
        )}
      </span>
      <span className="block text-[11px] text-slate-400 mt-1">{help}</span>
    </label>
  );
}

function Toggle({
  checked,
  onChange,
  title,
  body,
  boxed = true,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  body: string;
  boxed?: boolean;
}) {
  return (
    <label
      className={`flex items-start gap-3 cursor-pointer ${
        boxed ? "rounded-xl border border-slate-200 dark:border-slate-800 p-4" : ""
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0"
      />
      <span>
        <span className="block font-bold text-slate-900 dark:text-white">{title}</span>
        <span className="block text-slate-500">{body}</span>
      </span>
    </label>
  );
}

/** Changes whenever the saved group battle settings change (use as the card's `key`). */
export function groupBattleConfigKey(config?: Config): string {
  if (!config) return "loading";
  return [
    config.groupBattleEnabled,
    config.groupBattleTieToSubscription,
    config.groupBattleMinPlayers,
    config.groupBattleMaxPlayers,
    config.groupBattleDailyHosts,
    config.groupBattleDailyPlays,
    config.groupBattleFreeCanHost,
    config.groupBattleJoinRequiresSubscription,
    config.groupBattleFreeMaxPlayers,
    config.groupBattleFreeDailyHosts,
    config.groupBattleFreeDailyPlays,
  ].join("|");
}

/**
 * Super-admin controls for live group battles: one global switch, minimum players,
 * "standard" limits (everyone during launch, subscribers later) and free-plan limits.
 */
export default function GroupBattleSettingsCard({ config, saving, onSave }: Props) {
  // Drafts start from the saved config; the parent remounts this card (via `key`) when it changes.
  const c = config;
  const [enabled, setEnabled] = useState(c?.groupBattleEnabled ?? true);
  const [tied, setTied] = useState(Boolean(c?.groupBattleTieToSubscription));
  const [minPlayers, setMinPlayers] = useState(String(c?.groupBattleMinPlayers ?? 2));
  const [stdMax, setStdMax] = useState(String(c?.groupBattleMaxPlayers ?? 20));
  const [stdHosts, setStdHosts] = useState(String(c?.groupBattleDailyHosts ?? 0));
  const [stdPlays, setStdPlays] = useState(String(c?.groupBattleDailyPlays ?? 0));
  const [freeCanHost, setFreeCanHost] = useState(c?.groupBattleFreeCanHost ?? true);
  const [freeCanJoin, setFreeCanJoin] = useState(!c?.groupBattleJoinRequiresSubscription);
  const [freeMax, setFreeMax] = useState(String(c?.groupBattleFreeMaxPlayers ?? 4));
  const [freeHosts, setFreeHosts] = useState(String(c?.groupBattleFreeDailyHosts ?? 2));
  const [freePlays, setFreePlays] = useState(String(c?.groupBattleFreeDailyPlays ?? 0));

  const minN = parseInt0(minPlayers, 2, 100);
  const stdMaxN = parseInt0(stdMax, 2, 100);
  const stdHostsN = parseInt0(stdHosts, 0, 1000);
  const stdPlaysN = parseInt0(stdPlays, 0, 1000);
  const freeMaxN = parseInt0(freeMax, 2, 100);
  const freeHostsN = parseInt0(freeHosts, 0, 1000);
  const freePlaysN = parseInt0(freePlays, 0, 1000);

  const roomErrors: string[] = [];
  if (minN !== null && stdMaxN !== null && minN > stdMaxN) {
    roomErrors.push(`Minimum players (${minN}) can't be more than standard max players (${stdMaxN}).`);
  }
  if (freeMaxN !== null && stdMaxN !== null && freeMaxN > stdMaxN) {
    roomErrors.push(`Free-plan rooms (${freeMaxN}) can't be bigger than standard rooms (${stdMaxN}).`);
  }
  if (minN !== null && freeMaxN !== null && minN > freeMaxN) {
    roomErrors.push(`Minimum players (${minN}) can't be more than free-plan max players (${freeMaxN}).`);
  }
  const allNumbers = [minN, stdMaxN, stdHostsN, stdPlaysN, freeMaxN, freeHostsN, freePlaysN];
  const valid = allNumbers.every((n) => n !== null) && roomErrors.length === 0;

  const describe = (hosts: number | null, plays: number | null, max: number | null) => {
    const h = hosts === 0 ? "unlimited games hosted" : `${hosts} game${hosts === 1 ? "" : "s"} hosted`;
    const p = plays === 0 ? "unlimited games played" : `${plays} game${plays === 1 ? "" : "s"} played`;
    return `${h} and ${p} per day, rooms up to ${max} players`;
  };

  const save = () => {
    if (!valid) {
      toast.error(roomErrors[0] || "Check the highlighted numbers.");
      return;
    }
    void onSave({
      groupBattleEnabled: enabled,
      groupBattleTieToSubscription: tied,
      groupBattleMinPlayers: minN,
      groupBattleMaxPlayers: stdMaxN,
      groupBattleDailyHosts: stdHostsN,
      groupBattleDailyPlays: stdPlaysN,
      groupBattleFreeCanHost: freeCanHost,
      groupBattleJoinRequiresSubscription: !freeCanJoin,
      groupBattleFreeMaxPlayers: freeMaxN,
      groupBattleFreeDailyHosts: freeHostsN,
      groupBattleFreeDailyPlays: freePlaysN,
    });
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Live Group Battles</h3>
        <p className="mt-0.5 text-slate-500">
          Students host a room, share the PIN, and play a live quiz together. A host can play along or run the game as
          quizmaster (&quot;Just host&quot;). A game counts toward daily limits only once it starts. Changes reach the
          app within about 30 seconds.
        </p>
      </div>

      {/* Global */}
      <div className="space-y-3">
        <Toggle
          checked={enabled}
          onChange={setEnabled}
          title="Group battles are on"
          body="Turn off to stop new group battles for everyone. Games already running finish normally."
        />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <NumberField
            id="gb-min"
            label="Minimum players to start"
            help="2 to 100. The host must have at least this many players before Start works (a quizmaster host doesn't count)."
            value={minPlayers}
            onChange={setMinPlayers}
            min={2}
            max={100}
            invalid={minN === null || roomErrors.some((e) => e.startsWith("Minimum"))}
          />
        </div>
      </div>

      {/* Standard limits */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div>
          <h4 className="font-bold text-slate-900 dark:text-white">
            {tied ? "Subscriber limits" : "Limits for everyone"}
          </h4>
          <p className="text-slate-500">
            {tied
              ? "Students on a paid plan (personal or school) get these limits."
              : "While limits aren't tied to subscriptions, every student gets these limits."}{" "}
            Daily limits: 0 = unlimited.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <NumberField
            id="gb-std-max"
            label="Max players per room"
            help="2 to 100, including the host."
            value={stdMax}
            onChange={setStdMax}
            min={2}
            max={100}
            invalid={stdMaxN === null || roomErrors.length > 0}
          />
          <NumberField
            id="gb-std-hosts"
            label="Games a student can host per day"
            help="0 to 1000. 0 = unlimited."
            value={stdHosts}
            onChange={setStdHosts}
            min={0}
            max={1000}
            invalid={stdHostsN === null}
            unlimitedAtZero
          />
          <NumberField
            id="gb-std-plays"
            label="Games a student can play per day"
            help="0 to 1000. Hosted games they play in count too. 0 = unlimited."
            value={stdPlays}
            onChange={setStdPlays}
            min={0}
            max={1000}
            invalid={stdPlaysN === null}
            unlimitedAtZero
          />
        </div>
        {valid && (
          <p className="text-[11px] text-slate-400">
            {tied ? "Subscribers" : "Everyone"} get {describe(stdHostsN, stdPlaysN, stdMaxN)}.
          </p>
        )}
      </div>

      {/* Tie switch + free limits */}
      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
        <Toggle
          boxed={false}
          checked={tied}
          onChange={setTied}
          title="Tie limits to subscriptions"
          body="Off during launch so everyone enjoys the full experience. Turn on to give free-plan students the limits below and show them an upgrade prompt when they hit one."
        />

        <div className={`space-y-3 pl-7 ${tied ? "" : "opacity-50"}`}>
          <h4 className="font-bold text-slate-900 dark:text-white">Free-plan limits</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle
              checked={freeCanHost}
              onChange={setFreeCanHost}
              title="Free students can host"
              body="Off = hosting needs a paid plan."
            />
            <Toggle
              checked={freeCanJoin}
              onChange={setFreeCanJoin}
              title="Free students can join"
              body="Keep on so subscribers can invite any classmate."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField
              id="gb-free-max"
              label="Max players per room"
              help="2 to 100, including the host. Can't exceed the subscriber limit."
              value={freeMax}
              onChange={setFreeMax}
              min={2}
              max={100}
              invalid={freeMaxN === null || roomErrors.length > 0}
            />
            <NumberField
              id="gb-free-hosts"
              label="Games hosted per day"
              help="0 to 1000. 0 = unlimited."
              value={freeHosts}
              onChange={setFreeHosts}
              min={0}
              max={1000}
              invalid={freeHostsN === null}
              unlimitedAtZero
            />
            <NumberField
              id="gb-free-plays"
              label="Games played per day"
              help="0 to 1000. 0 = unlimited."
              value={freePlays}
              onChange={setFreePlays}
              min={0}
              max={1000}
              invalid={freePlaysN === null}
              unlimitedAtZero
            />
          </div>
          {valid && (
            <p className="text-[11px] text-slate-400">
              {tied
                ? `Free-plan students get ${freeCanHost ? describe(freeHostsN, freePlaysN, freeMaxN) : "no hosting"}${
                    freeCanJoin ? "" : " and can't join games"
                  }.`
                : "Not in use while limits aren't tied to subscriptions."}
            </p>
          )}
        </div>
      </div>

      {roomErrors.length > 0 && (
        <ul className="space-y-1 text-[11px] text-rose-600 dark:text-rose-400">
          {roomErrors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving || !valid}
          onClick={save}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 font-bold text-white hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? "Applying..." : "Save Group Battle Rules"}
        </button>
      </div>
    </div>
  );
}
