/**
 * In-app feature guides (same files on web and mobile: keep this folder identical in both repos).
 * Plain words, short sentences: written for first-time users.
 */
export type HelpAudience =
  | "independent" // student/learner with no school
  | "school_student" // student under a school
  | "parent"
  | "teacher"
  | "school_admin"
  | "finance"; // bursar / school finance officer

export interface HelpGuide {
  /** Unique, kebab-case, e.g. "student-ai-tutor". */
  id: string;
  /** Short screen name, e.g. "AI Tutor". */
  title: string;
  /** Help Center group, e.g. "Study", "Games & Social", "Fees & Payments", "Classroom", "School Setup". */
  area: string;
  audiences: HelpAudience[];
  /** Web path prefixes this guide belongs to (longest match wins), e.g. ["/app/ai-tutor"]. */
  web: string[];
  /** Mobile expo-router pathnames (route groups removed), e.g. ["/Home", "/schoolAdmin/students"]. */
  app: string[];
  /** One sentence: what this is. */
  what: string;
  /** One or two sentences: why/when you'd use it. */
  why: string;
  /** 3 to 6 numbered steps, each one short action. */
  steps: string[];
  /** Limits, costs, who can see it, tips. */
  notes?: string[];
  /** Extra search words. */
  keywords?: string[];
}
