/**
 * Turns study notes (markdown, symbols, abbreviations, bullet lists) into clean, complete
 * sentences that a text-to-speech voice reads clearly, with a pause at every punctuation mark.
 * Kept identical to the mobile copy (student-companion-mobile-app/utils/speechText.ts).
 */

const ABBREVIATIONS: [RegExp, string][] = [
  [/\be\.\s?g\.,?/gi, "for example,"],
  [/\bi\.\s?e\.,?/gi, "that is,"],
  [/\betc\.(?=\s*[a-z])/g, "and so on,"],
  [/\betc\./gi, "and so on."],
  [/\bet al\./gi, "and others"],
  [/\bvs\.?(?=\s)/gi, "versus"],
  [/\bapprox\./gi, "approximately"],
  [/\bcf\./gi, "compare"],
  [/\bw\.r\.t\.?/gi, "with respect to"],
  [/\bNB:?/g, "Note:"],
  [/\bN\.B\.?:?/g, "Note:"],
  [/\bno\.\s?(?=\d)/gi, "number "],
  [/\bfig\.\s?(?=\d)/gi, "figure "],
  [/\beqn?\.\s?(?=\d)/gi, "equation "],
  [/\bch(?:ap)?\.\s?(?=\d)/gi, "chapter "],
  [/\bpp?\.\s?(?=\d)/g, "page "],
  [/\bDr\.(?=\s)/g, "Doctor"],
  [/\bMr\.(?=\s)/g, "Mister"],
  [/\bMrs\.(?=\s)/g, "Missus"],
  [/\bProf\.(?=\s)/g, "Professor"],
  [/\bJan\.(?=\s)/g, "January"],
  [/\bFeb\.(?=\s)/g, "February"],
  [/\bAug\.(?=\s)/g, "August"],
  [/\bSept?\.(?=\s)/g, "September"],
  [/\bOct\.(?=\s)/g, "October"],
  [/\bNov\.(?=\s)/g, "November"],
  [/\bDec\.(?=\s)/g, "December"],
];

type Replacer = string | ((match: string, ...groups: string[]) => string);

const UNITS: [RegExp, Replacer][] = [
  [/(\d)\s?km\/h\b/gi, "$1 kilometres per hour"],
  [/(\d)\s?m\/s²/g, "$1 metres per second squared"],
  [/(\d)\s?m\/s\b/g, "$1 metres per second"],
  [/(\d)\s?°\s?C\b/g, "$1 degrees Celsius"],
  [/(\d)\s?°\s?F\b/g, "$1 degrees Fahrenheit"],
  [/(\d)\s?°/g, "$1 degrees"],
  [/(\d)\s?%/g, "$1 percent"],
  [/₦\s?(\d[\d,]*(?:\.\d+)?)(?:\s?([kKmM])\b)?/g, (_m: string, n: string, s?: string) =>
    `${n}${s ? (s.toLowerCase() === "k" ? " thousand" : " million") : ""} naira`],
  [/(\d)\s?[x×]\s?(\d)/g, "$1 times $2"],
  [/(\d)\s?÷\s?(\d)/g, "$1 divided by $2"],
  [/(\d)\s?\/\s?(\d)/g, "$1 over $2"],
  [/(\d{2,4})\s?[-–—]\s?(\d{2,4})\b/g, "$1 to $2"],
];

const SYMBOLS: [RegExp, string][] = [
  [/<=>|⇔|↔/g, " is equivalent to "],
  [/->|=>|→|⇒|⟶/g, " leads to "],
  [/<-|←/g, " comes from "],
  [/≈|~(?=\s?\d)/g, " approximately "],
  [/≠|!=/g, " is not equal to "],
  [/≤|<=/g, " is less than or equal to "],
  [/≥|>=/g, " is greater than or equal to "],
  [/\s<\s/g, " is less than "],
  [/\s>\s/g, " is greater than "],
  [/\s*=\s*/g, " equals "],
  [/±/g, " plus or minus "],
  [/\s\+\s/g, " plus "],
  [/²/g, " squared"],
  [/³/g, " cubed"],
  [/√/g, " square root of "],
  [/π/g, " pi "],
  [/∴/g, "Therefore, "],
  [/&/g, " and "],
  [/@/g, " at "],
  [/\band\/or\b/gi, "and or"],
  [/([A-Za-z]{3,})\/([A-Za-z]{3,})/g, "$1 or $2"],
];

/** Emoji and pictographs: voices read them as long names ("smiling face with...") or skip oddly. */
const EMOJI = /(?:[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF]|[\u2B00-\u2BFF]|\uFE0F|\u200D)/g;

const END_PUNCT = /[.!?:;,]["')\]]*$/;

function cleanLine(line: string): string {
  let s = line
    // Markdown structure
    .replace(/^\s{0,3}#{1,6}\s*/, "")
    .replace(/^\s*>\s?/, "")
    .replace(/^\s*(?:[-*•▪◦·+]|\d{1,3}[.)]|[a-zA-Z][.)](?=\s))\s+/, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+|www\.\S+/g, "")
    .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|\s)[*_](\S.*?\S|\S)[*_](?=\s|[.,;:!?]|$)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_`#^~\\{}]/g, " ")
    // Table cells become a list
    .replace(/\s*\|\s*/g, ", ")
    .replace(/^[,\s:-]+|[,\s]+$/g, "")
    .replace(EMOJI, " ");

  for (const [re, to] of ABBREVIATIONS) s = s.replace(re, to);
  for (const [re, to] of UNITS) s = typeof to === "string" ? s.replace(re, to) : s.replace(re, to);
  for (const [re, to] of SYMBOLS) s = s.replace(re, to);

  s = s
    // Brackets and dashes become pauses so the voice doesn't run on
    .replace(/\s*[([]\s*/g, ", ")
    .replace(/\s*[)\]]\s*(?=[.,;:!?])/g, "")
    .replace(/\s*[)\]]\s*/g, ", ")
    .replace(/\s+[-–—]+\s+|\s*[–—]+\s*/g, ", ")
    // SHOUTED words are spelled letter by letter; short acronyms (DNA, WAEC, JAMB) stay as they are
    .replace(/\b[A-Z]{5,}\b/g, (w) => w.charAt(0) + w.slice(1).toLowerCase())
    // Tidy repeated / clashing punctuation
    .replace(/\.{2,}|…/g, ".")
    .replace(/([!?])\1+/g, "$1")
    .replace(/\s*,(\s*,)+/g, ",")
    .replace(/,\s*([.!?:;])/g, "$1")
    .replace(/([.!?:;])\s*,/g, "$1")
    .replace(/\s+([.,!?:;])/g, "$1")
    .replace(/([.,!?:;])(?=[A-Za-z])/g, (m, p, off, str) =>
      // keep decimals and things like "U.S."; otherwise add the missing space
      /\d/.test(str[off - 1] || "") || p === "." ? m : `${p} `)
    .replace(/([a-z]{2,})\.([A-Z][a-z])/g, "$1. $2")
    .replace(/\s+/g, " ")
    .replace(/^[,;:.\s]+/, "")
    .trim();

  if (!s || !/[A-Za-z0-9]/.test(s)) return "";
  // Headings, bullets and table rows end without punctuation: give them a full stop so the voice pauses.
  if (!END_PUNCT.test(s)) s += ".";
  return s;
}

/** Clean text, one entry per line/paragraph, every line ending in punctuation. */
export function normalizeForSpeech(raw: string): string {
  if (!raw?.trim()) return "";
  const noCode = raw.replace(/```[\s\S]*?```/g, " ").replace(/\[.*?\]\s*-{2,}>\s*\[.*?\]/g, " ");
  return noCode
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(Boolean)
    .join(" ");
}

/** Split one long sentence at commas/semicolons so no single utterance is too long for the engine. */
function splitLong(sentence: string, max: number): string[] {
  if (sentence.length <= max) return [sentence];
  const parts = sentence.replace(/([;,:])\s+/g, "$1\u0001").split("\u0001");
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (cur && (cur + " " + p).length > max) {
      out.push(cur);
      cur = p;
    } else cur = cur ? `${cur} ${p}` : p;
  }
  if (cur) out.push(cur);
  // Still too long (no commas): split on word boundaries.
  return out.flatMap((c) => {
    if (c.length <= max * 1.5) return [c];
    const words = c.split(" ");
    const res: string[] = [];
    let w = "";
    for (const word of words) {
      if (w && (w + " " + word).length > max) {
        res.push(w);
        w = word;
      } else w = w ? `${w} ${word}` : word;
    }
    if (w) res.push(w);
    return res;
  });
}

/**
 * Sentences to speak one at a time. Speaking each sentence as its own utterance gives a clear
 * pause between sentences and stops engines from dropping words in long text.
 */
export function speechSentences(raw: string, maxLen = 260): string[] {
  const text = normalizeForSpeech(raw);
  if (!text) return [];
  const marked = text.replace(/([.!?]+["')\]]*)\s+(?=["'(\[]?[A-Z0-9])/g, "$1\u0000");
  const sentences: string[] = [];
  for (const s of marked.split("\u0000")) {
    const t = s.trim();
    if (!t) continue;
    // Very short fragments ("Yes.", "1.") read better joined to the previous sentence.
    if (t.length < 4 && sentences.length) sentences[sentences.length - 1] += ` ${t}`;
    else sentences.push(...splitLong(t, maxLen));
  }
  return sentences;
}
