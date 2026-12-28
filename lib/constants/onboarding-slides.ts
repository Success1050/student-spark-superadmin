export interface OnboardingChip {
  label: string;
  color: string;
}

export interface OnboardingSlideItem {
  id: string;
  stepLabel: string;
  eyebrow: string;
  title: string;
  description: string;
  accent: string;
  accent2: string;
  image: string;
  chips: OnboardingChip[];
  guideSteps: string[];
}

export const ONBOARDING_SLIDES: OnboardingSlideItem[] = [
  {
    id: "welcome",
    stepLabel: "01 / 06",
    eyebrow: "WELCOME TO STUDENTSPARK",
    title: "One platform for your whole school life",
    description:
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // "Built for students, teachers & lecturers, school admins, bursars, and parents — learning, teaching, and running a school, all in one fast web & mobile experience.",
      "Built for teachers, school admins, bursars, parents, and students — learning, teaching, and running a school, all in one fast web & mobile experience.",
    accent: "#6366f1",
    accent2: "#a855f7",
    image: "/images/onboarding/slide-1.jpg",
    chips: [
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // { label: "Teachers & Lecturers", color: "#0ea5e9" },
      { label: "Teachers", color: "#0ea5e9" },
      { label: "School Admins", color: "#8b5cf6" },
      { label: "Parents", color: "#ec4899" },
      { label: "Students", color: "#6366f1" },
    ],
    guideSteps: [
      // Outdated — sign-in is now a single form for everyone:
      // "Sign in as an Independent Scholar, Institutional Member (with School Code), or Parent.",
      "Everyone signs in on one screen with their email, phone number or login ID from the school.",
      "Install StudentSpark on your iPhone Home Screen via Safari Share -> Add to Home Screen.",
      "Every role opens its own dedicated workspace automatically after login.",
    ],
  },
  {
    id: "ai-studio",
    stepLabel: "02 / 06",
    eyebrow: "AI STUDY STUDIO",
    title: "Turn any note into a study pack",
    description:
      "Upload PDFs, class notes, or photos of textbooks. AI summarizes them in the background, builds flashcards and quizzes, and explains tough topics with your personal AI Tutor.",
    accent: "#8b5cf6",
    accent2: "#6366f1",
    image: "/images/onboarding/slide-2.svg",
    chips: [
      { label: "Summaries", color: "#8b5cf6" },
      { label: "Quizzes", color: "#f59e0b" },
      { label: "AI Tutor", color: "#10b981" },
      { label: "Textbooks", color: "#0ea5e9" },
    ],
    guideSteps: [
      "Open Academics -> Upload Note (PDF, image, or text) and track background AI processing.",
      "Review multi-format summaries, flip AI flashcards, or listen via built-in audio playback.",
      "Ask the Note AI Tutor follow-up questions or generate targeted practice quizzes.",
    ],
  },
  {
    id: "plan",
    stepLabel: "03 / 06",
    eyebrow: "PLAN & PREDICT",
    title: "Walk into every exam prepared",
    description:
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // "Smart adaptive study plans around your exam dates (JAMB, WAEC, NECO, Post-UTME, University), a past-question predictor, 10-year departmental PQs, and daily streak tracking.",
      "Smart adaptive study plans around your exam dates (Common Entrance, BECE, WAEC, NECO, JAMB), a past-question predictor, 10-year past questions, and daily streak tracking.",
    accent: "#06b6d4",
    accent2: "#3b82f6",
    image: "/images/onboarding/slide-3.svg",
    chips: [
      { label: "PQ Predictor", color: "#8b5cf6" },
      { label: "Focus Timer", color: "#ef4444" },
      { label: "Exam Tracks", color: "#10b981" },
      { label: "Daily Streaks", color: "#f97316" },
    ],
    guideSteps: [
      "Pick your Exam Track or upload your timetable to generate an adaptive study plan.",
      "Scan or browse Past Questions to spot high-frequency exam topics and AI model answers.",
      "Run timed Mock CBTs and track your projected score & daily fix-weak-topic drills.",
    ],
  },
  {
    id: "play",
    stepLabel: "04 / 06",
    eyebrow: "PLAY, COMPETE, CONNECT",
    title: "Learning that feels like a game",
    description:
      "Brain games, live 1v1 and group quiz battles, and inter-school Olympiads with real-time rankings — plus school and nationwide study communities with voice notes and DMs.",
    accent: "#ec4899",
    accent2: "#f43f5e",
    image: "/images/onboarding/slide-4.jpg",
    chips: [
      { label: "Quiz Battles", color: "#ef4444" },
      { label: "Tournaments", color: "#f59e0b" },
      { label: "Live Rankings", color: "#6366f1" },
      { label: "Communities", color: "#10b981" },
    ],
    guideSteps: [
      "Launch solo games (Speed Math, Memory Match, Concept Scramble, Order It, True/False) from Arcade.",
      "Create or join a 1v1 or Group Quiz Battle PIN with classmates in real time.",
      "Join verified school channels, share notes, and compete in Inter-School Tournaments.",
    ],
  },
  {
    id: "campus",
    stepLabel: "05 / 06",
    // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
    // eyebrow: "CAMPUS IN YOUR POCKET",
    eyebrow: "SCHOOL IN YOUR POCKET",
    title: "Results, fees & books in seconds",
    description:
      // "Check term results and PDF report cards, mark lecture attendance with a PIN or Course Rep slip, pay school fees securely via Paystack, and read DRM e-books from the E-Library.",
      "Check term results and PDF report cards, see attendance records, pay school fees securely via Paystack, and read DRM e-books from the E-Library.",
    accent: "#10b981",
    accent2: "#14b8a6",
    image: "/images/onboarding/slide-5.jpg",
    chips: [
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // { label: "Results & CGPA", color: "#6366f1" },
      { label: "Results & Report Cards", color: "#6366f1" },
      { label: "Paystack Fees", color: "#10b981" },
      { label: "E-Library", color: "#0ea5e9" },
      // { label: "SUG & Course Rep", color: "#f59e0b" },
      { label: "Attendance", color: "#f59e0b" },
    ],
    guideSteps: [
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // "Enter a lecturer's live PIN or Course Rep attendance slip code to stay exam-eligible (75%+).",
      "View term results, download PDF report cards, and follow your attendance record.",
      "Pay school invoices online with Paystack or upload bank transfer evidence for bursar clearance.",
      // "Read purchased E-Library textbooks offline and catch scholarships & SUG updates.",
      "Read purchased E-Library textbooks offline and catch scholarship updates.",
    ],
  },
  {
    id: "schools",
    stepLabel: "06 / 06",
    eyebrow: "FOR TEACHERS, ADMINS & PARENTS",
    title: "Run your school without the paperwork",
    description:
      "Teachers grade, run CBT tests, and export attendance. Admins manage students, staff, broadsheets, and promotions. Bursars reconcile fees. Parents track every child's progress.",
    accent: "#f59e0b",
    accent2: "#f97316",
    image: "/images/onboarding/slide-6.svg",
    chips: [
      { label: "Teacher CBT & Gradebook", color: "#0ea5e9" },
      { label: "Admin Broadsheets", color: "#8b5cf6" },
      { label: "Bursar Reconciliation", color: "#10b981" },
      { label: "Parent Portal", color: "#ec4899" },
    ],
    guideSteps: [
      // Tertiary (universities/polytechnics) — hidden while we focus on primary & secondary schools
      // "Teachers: generate live lecture PINs, publish AI-assisted CBTs, and enter CA/Exam scores.",
      "Teachers: take class attendance, publish AI-assisted CBTs, and enter CA/Exam scores.",
      "School Admins & Bursars: bulk-import rosters, run session promotions, and reconcile Paystack fees.",
      "Parents: sign in with your Parent ID or email to monitor grades, attendance, circulars, and fees.",
    ],
  },
];
