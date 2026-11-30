export const EDUCATION_LEVEL_OPTIONS = [
  "NCE",
  "OND",
  "HND",
  "B.Ed",
  "B.Sc",
  "B.A",
  "PGDE",
  "M.Ed",
  "M.Sc",
  "M.A",
  "Ph.D",
] as const;

export const TERTIARY_DEGREE_OPTIONS = [
  "Ph.D",
  "M.Sc",
  "M.Eng",
  "M.Tech",
  "M.Phil",
  "B.Sc / B.Eng",
  "PGD / HND",
  "Fellow",
] as const;

export const EMPLOYMENT_TYPE_OPTIONS = [
  "Full-Time",
  "Part-Time",
  "Contract",
  "NYSC / Intern",
  "Visiting",
] as const;

export const GENDER_OPTIONS = ["Female", "Male", "Other"] as const;

export const K12_TITLE_OPTIONS = [
  "Mr.",
  "Mrs.",
  "Miss",
  "Teacher",
  "Senior Master",
  "HOD",
  "VP Academic",
] as const;

export const TERTIARY_TITLE_OPTIONS = [
  "Prof.",
  "Assoc. Prof.",
  "Dr.",
  "Engr.",
  "Arc.",
  "Senior Lecturer",
  "Lecturer I",
  "Lecturer II",
  "Assistant Lecturer",
  "Lecturer",
  "Mr.",
  "Mrs.",
] as const;

export function formatShortDate(iso?: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not recorded";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
