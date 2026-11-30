export type SchoolStageKey =
  | "CRECHE"
  | "NURSERY"
  | "PRIMARY"
  | "JSS"
  | "SSS"
  | "TERTIARY"
  | "OTHER";

export interface StageMeta {
  key: SchoolStageKey;
  label: string;
  shortLabel: string;
  accentColor: string;
  order: number;
}

export const STAGE_METADATA: Record<SchoolStageKey, StageMeta> = {
  CRECHE: {
    key: "CRECHE",
    label: "Creche / Playgroup",
    shortLabel: "Creche",
    accentColor: "#ec4899",
    order: 1,
  },
  NURSERY: {
    key: "NURSERY",
    label: "Nursery / Kindergarten",
    shortLabel: "Nursery",
    accentColor: "#8b5cf6",
    order: 2,
  },
  PRIMARY: {
    key: "PRIMARY",
    label: "Primary School",
    shortLabel: "Primary",
    accentColor: "#f59e0b",
    order: 3,
  },
  JSS: {
    key: "JSS",
    label: "Junior Secondary (JSS)",
    shortLabel: "JSS",
    accentColor: "#10b981",
    order: 4,
  },
  SSS: {
    key: "SSS",
    label: "Senior Secondary (SSS)",
    shortLabel: "SSS",
    accentColor: "#4f46e5",
    order: 5,
  },
  TERTIARY: {
    key: "TERTIARY",
    label: "Higher Institution Levels",
    shortLabel: "Levels",
    accentColor: "#0ea5e9",
    order: 6,
  },
  OTHER: {
    key: "OTHER",
    label: "Other Classes",
    shortLabel: "Other",
    accentColor: "#64748b",
    order: 7,
  },
};

export function resolveClassStage(
  name: string,
  levelCode?: string | null,
  institutionType?: string | null,
): SchoolStageKey {
  if (institutionType === "UNIVERSITY" || institutionType === "POLYTECHNIC") {
    return "TERTIARY";
  }

  const hay = `${levelCode || ""} ${name || ""}`.trim().toUpperCase();

  if (/\b(CRECHE|CRÈCHE|PLAYGROUP|DAYCARE|PRE[-\s]?NURSERY)\b/.test(hay)) {
    return "CRECHE";
  }
  if (/\b(NURSERY|KG|KINDERGARTEN)\b/.test(hay) || /\bNUR\s*\d/.test(hay)) {
    return "NURSERY";
  }
  if (
    /\b(PRIMARY|PRY|BASIC\s*[1-6]|GRADE\s*[1-6])\b/.test(hay) ||
    /\bPRM\s*\d/.test(hay)
  ) {
    return "PRIMARY";
  }
  if (
    /\b(JSS|JUNIOR\s*SEC|JS\s*[1-3]|BASIC\s*[7-9]|GRADE\s*[7-9])\b/.test(hay) ||
    /\bJSS\s*[1-3]/.test(hay)
  ) {
    return "JSS";
  }
  if (
    /\b(SSS|SS|SENIOR\s*SEC|GRADE\s*(10|11|12))\b/.test(hay) ||
    /\bSS[S]?\s*[1-3]/.test(hay)
  ) {
    return "SSS";
  }

  return "OTHER";
}
