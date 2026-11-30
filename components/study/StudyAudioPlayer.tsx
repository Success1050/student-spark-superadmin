"use client";

import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { stripMarkdown } from "./SimpleMarkdown";

export function StudyAudioPlayer({
  text,
  title = "Listen to Study Summary",
  readerTheme,
}: {
  text: string;
  title?: string;
  readerTheme?: "light" | "sepia" | "dark";
}) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rate, setRate] = useState(1);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" && "speechSynthesis" in window,
    );
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!supported || !text.trim()) return null;

  const stopSpeech = () => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  };

  const togglePlay = () => {
    if (speaking && !paused) {
      window.speechSynthesis.pause();
      setPaused(true);
      return;
    }
    if (speaking && paused) {
      window.speechSynthesis.resume();
      setPaused(false);
      return;
    }

    window.speechSynthesis.cancel();
    const clean = stripMarkdown(text).replace(/\s+/g, " ").trim().slice(0, 12_000);
    const utt = new SpeechSynthesisUtterance(clean);
    utt.rate = rate;
    utt.onend = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utt.onerror = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utteranceRef.current = utt;
    setSpeaking(true);
    setPaused(false);
    window.speechSynthesis.speak(utt);
  };

  const containerCls =
    readerTheme === "light"
      ? "border-indigo-200 bg-indigo-50 text-indigo-950"
      : readerTheme === "sepia"
        ? "border-amber-300/70 bg-amber-100/60 text-[#3f2c1d]"
        : readerTheme === "dark"
          ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-100"
          : "border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-500/10";

  const titleCls =
    readerTheme === "light"
      ? "text-indigo-950"
      : readerTheme === "sepia"
        ? "text-[#3f2c1d]"
        : readerTheme === "dark"
          ? "text-indigo-100"
          : "text-indigo-900 dark:text-indigo-200";

  const iconCls =
    readerTheme === "sepia"
      ? "text-amber-800"
      : readerTheme === "dark"
        ? "text-indigo-300"
        : "text-indigo-600 dark:text-indigo-400";

  const selectCls =
    readerTheme === "light"
      ? "border-indigo-200 bg-white text-slate-900"
      : readerTheme === "sepia"
        ? "border-amber-300 bg-[#fbf0d9] text-[#3f2c1d]"
        : readerTheme === "dark"
          ? "border-indigo-500/30 bg-slate-900 text-slate-100"
          : "border-indigo-200 dark:border-indigo-500/30 bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${containerCls}`}>
      <div className="flex items-center gap-2 min-w-0">
        <Volume2 className={`h-4 w-4 shrink-0 ${iconCls}`} />
        <span className={`truncate font-semibold ${titleCls}`}>
          {title}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={rate}
          onChange={(e) => {
            const next = Number(e.target.value);
            setRate(next);
            if (speaking) stopSpeech();
          }}
          className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${selectCls}`}
          aria-label="Playback speed"
        >
          <option value={0.9}>0.9x</option>
          <option value={1}>1.0x</option>
          <option value={1.25}>1.25x</option>
          <option value={1.5}>1.5x</option>
        </select>

        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-500 cursor-pointer"
        >
          {speaking && !paused ? (
            <>
              <Pause className="h-3.5 w-3.5" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" />
              {paused ? "Resume" : "Listen"}
            </>
          )}
        </button>

        {speaking && (
          <button
            type="button"
            onClick={stopSpeech}
            className="rounded-xl border border-slate-300 dark:border-slate-700 p-1.5 hover:bg-slate-100/40 cursor-pointer"
            aria-label="Stop audio"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
