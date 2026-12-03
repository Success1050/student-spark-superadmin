"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { speechSentences } from "@/lib/speech-text";

const noopSubscribe = () => () => {};

/** Higher score = clearer voice. Natural/neural voices (Edge, Chrome "Google") first. */
function voiceScore(v: SpeechSynthesisVoice): number {
  const lang = (v.lang || "").toLowerCase().replace("_", "-");
  if (!lang.startsWith("en")) return -1;
  const name = v.name.toLowerCase();
  let score = 0;
  if (/natural|neural|online/.test(name)) score += 5;
  if (name.startsWith("google")) score += 3;
  if (/samantha|daniel|karen|serena|ava|allison|aria|jenny|guy|sonia|libby/.test(name)) score += 2;
  if (lang.startsWith("en-us")) score += 2;
  else if (lang.startsWith("en-gb")) score += 1.5;
  else if (lang.startsWith("en-ng")) score += 1;
  if (/compact|eloquence|novelty|whisper|zarvox|bells|bubbles|jester|organ|trinoids|cellos|albert|bad news|fred/.test(name)) score -= 6;
  return score;
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices
      .map((v) => ({ v, s: voiceScore(v) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)[0]?.v || null
  );
}

export function StudyAudioPlayer({
  text,
  title = "Listen to Study Summary",
  readerTheme,
}: {
  text: string;
  title?: string;
  readerTheme?: "light" | "sepia" | "dark";
}) {
  const supported = useSyncExternalStore(
    noopSubscribe,
    () => "speechSynthesis" in window,
    () => false,
  );
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  // Slightly slower than normal by default: clearer for studying.
  const [rate, setRate] = useState(0.9);
  const [index, setIndex] = useState(0);
  const sentences = useMemo(() => speechSentences(text), [text]);
  const total = sentences.length;

  // New text: reset the player (done during render, per React's "adjust state on prop change").
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    setIndex(0);
    setSpeaking(false);
    setPaused(false);
  }

  const sentencesRef = useRef<string[]>(sentences);
  const indexRef = useRef(0);
  const rateRef = useRef(0.9);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  // Each utterance gets a token; events from a cancelled utterance are ignored.
  const tokenRef = useRef(0);
  // Keep the live utterance referenced: Chrome drops events of garbage-collected utterances.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const tokens = tokenRef;
    const loadVoice = () => {
      voiceRef.current = pickVoice();
    };
    loadVoice();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoice);
      tokens.current++;
      window.speechSynthesis.cancel();
    };
  }, []);

  // New text: stop and start over.
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    tokenRef.current++;
    window.speechSynthesis.cancel();
    sentencesRef.current = sentences;
    indexRef.current = 0;
  }, [sentences]);

  if (!supported || !text.trim()) return null;

  // Speak one sentence, then the next when it ends (clear pauses; avoids Chrome cutting long text).
  const speakFrom = (i: number) => {
    const list = sentencesRef.current;
    if (i >= list.length) {
      indexRef.current = 0;
      setIndex(0);
      setSpeaking(false);
      setPaused(false);
      return;
    }
    indexRef.current = i;
    setIndex(i);
    const token = ++tokenRef.current;
    const utt = new SpeechSynthesisUtterance(list[i]);
    if (!voiceRef.current) voiceRef.current = pickVoice();
    if (voiceRef.current) {
      utt.voice = voiceRef.current;
      utt.lang = voiceRef.current.lang;
    } else {
      utt.lang = "en-US";
    }
    utt.rate = rateRef.current;
    utt.pitch = 1;
    utt.onend = () => {
      if (token === tokenRef.current) speakFrom(i + 1);
    };
    utt.onerror = (e) => {
      if (token !== tokenRef.current) return;
      if (e.error === "interrupted" || e.error === "canceled") return;
      // Skip a sentence the engine can't say rather than stopping everything.
      speakFrom(i + 1);
    };
    utteranceRef.current = utt;
    window.speechSynthesis.speak(utt);
  };

  const stopSpeech = () => {
    tokenRef.current++;
    window.speechSynthesis.cancel();
    indexRef.current = 0;
    setIndex(0);
    setSpeaking(false);
    setPaused(false);
  };

  const togglePlay = () => {
    if (speaking && !paused) {
      // Pause = stop after remembering the sentence (browser pause() is unreliable, esp. on Android Chrome).
      tokenRef.current++;
      window.speechSynthesis.cancel();
      setPaused(true);
      return;
    }
    window.speechSynthesis.cancel();
    setSpeaking(true);
    setPaused(false);
    speakFrom(paused ? indexRef.current : 0);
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
        {speaking && total > 1 && (
          <span className="shrink-0 text-[10px] font-semibold opacity-70">
            {index + 1}/{total}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <select
          value={rate}
          onChange={(e) => {
            const next = Number(e.target.value);
            rateRef.current = next;
            setRate(next);
            // Restart the current sentence at the new speed.
            if (speaking && !paused) {
              tokenRef.current++;
              window.speechSynthesis.cancel();
              speakFrom(indexRef.current);
            }
          }}
          className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${selectCls}`}
          aria-label="Playback speed"
        >
          <option value={0.75}>0.75x</option>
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
