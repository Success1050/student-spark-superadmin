/**
 * Guided feature tours for the website. Keep each tour 3–6 steps, short and plain.
 * Every `target` must match a data-tour="..." attribute on the page.
 */
import type { TourDefinition } from "./types";

const STUDENTS = ["independent", "school_student"] as const;

// ---------------------------------------------------------------- Teachers

const TEACHER_TOURS: TourDefinition[] = [
  {
    id: "teacher-staff-sign-in",
    title: "Daily staff sign-in",
    audiences: ["teacher"],
    routes: ["/teacher"],
    next: "teacher-gradebook",
    steps: [
      {
        target: "staff-signin-card",
        title: "Sign in when you arrive",
        body: "Every school day, sign in here when you get to school. Your school sees the time you came and if you were on time.",
      },
      {
        target: "staff-signin-code",
        title: "Type the code on the board",
        body: "Look at the school's Sign-in Board (on the staff room screen) and type the 4-digit code you see. The code changes often, so type it straight away.",
        interactive: true,
        waitMs: 800,
      },
      {
        target: "staff-signin-submit",
        title: "Then press Sign in",
        body: "Press Sign in. Before you leave, come back and do the same with the new code to sign out.",
        waitMs: 800,
      },
      {
        target: "teacher-open-gradebook",
        title: "Now, your gradebook",
        body: "Click Open Gradebook. We'll show you how to enter scores.",
        type: "action",
      },
    ],
  },
  {
    id: "teacher-gradebook",
    title: "Entering scores",
    audiences: ["teacher"],
    routes: ["/teacher/gradebook"],
    module: { inst: "AUTO_GRADING_REPORT_CARDS" },
    steps: [
      {
        target: "gradebook-filters",
        title: "Pick the class and subject",
        body: "Choose the class, the subject and the term you want to enter scores for.",
      },
      {
        target: "gradebook-table",
        title: "Type each student's scores",
        body: "Type the CA and exam scores in the boxes. A score can't go above the maximum shown at the top of the column.",
      },
      {
        target: "gradebook-ca-slots",
        title: "Change the CA columns",
        body: "Use this to add, remove or rename the CA columns and set the highest score for each.",
      },
      {
        target: "gradebook-import-cbt",
        title: "Bring in CBT scores",
        body: "If your students wrote a CBT test on StudentSpark, click here to copy their scores straight into a column.",
      },
      {
        target: "gradebook-save",
        title: "Save when you're done",
        body: "Click Save & Calculate. The totals, grades and positions are worked out for you.",
      },
    ],
  },
  {
    id: "teacher-lesson-notes",
    title: "Lesson notes",
    audiences: ["teacher"],
    routes: ["/teacher/notes"],
    module: { inst: "CLASS_NOTES" },
    steps: [
      {
        target: "notes-tabs",
        title: "Your notes and schemes",
        body: "See the lesson notes you've shared, and your Scheme of Work with notes for each week.",
      },
      {
        target: "notes-create",
        title: "Write your first lesson note",
        body: "Click Create Lesson Note to start.",
        type: "action",
      },
      {
        target: "notes-ai-topic",
        title: "Let AI draft it",
        body: "Type the topic, e.g. \"Week 4: Osmosis\", then click AI Draft. The AI writes a full note you can change.",
        needsPrevAction: true,
      },
      {
        target: "notes-content",
        title: "Check and edit",
        body: "Read the note here and change anything you want. You can also attach a PDF or handout.",
        needsPrevAction: true,
      },
      {
        target: "notes-publish",
        title: "Share it with your class",
        body: "Click Publish to send the note to your students and the school E-Library.",
        needsPrevAction: true,
      },
    ],
  },
  {
    id: "teacher-exam-papers",
    title: "Exam paper generator",
    audiences: ["teacher"],
    routes: ["/teacher/exam-papers"],
    module: { inst: "EXAM_PAPER_GENERATOR" },
    steps: [
      {
        target: "exam-papers-filters",
        title: "Your papers",
        body: "Papers you've made show here. Use these to see drafts, papers waiting for approval and approved papers.",
      },
      {
        target: "exam-papers-new",
        title: "Make a new paper",
        body: "Click New paper to start.",
        type: "action",
      },
      {
        target: "exam-paper-class",
        title: "Pick the class and subject",
        body: "Choose the class first, then the subject.",
        needsPrevAction: true,
      },
      {
        target: "exam-paper-type",
        title: "Choose the kind of questions",
        body: "Objectives, theory or both. Then set how many questions you want.",
        needsPrevAction: true,
      },
      {
        target: "exam-paper-notes",
        title: "Give your notes",
        body: "Upload a file, tick your lesson notes, or paste the topics you taught. Questions come only from what you give here.",
        needsPrevAction: true,
      },
      {
        target: "exam-paper-generate",
        title: "Let AI write it",
        body: "Click Write my questions. Check the questions, then send the paper to your school admin for approval.",
        needsPrevAction: true,
      },
    ],
  },
];

// ---------------------------------------------------------------- School admins (and bursars for fees)

const ADMIN_TOURS: TourDefinition[] = [
  {
    id: "admin-students",
    title: "Adding students",
    audiences: ["school_admin"],
    routes: ["/school-admin/students"],
    steps: [
      {
        target: "students-sample",
        title: "Get the sample file",
        body: "Adding many students? Download this sample Excel file, fill in one student per row, and save it.",
      },
      {
        target: "students-bulk-import",
        title: "Upload your list",
        body: "Click here to upload the filled file (Excel, CSV or PDF). You'll see the students before anything is saved.",
      },
      {
        target: "students-search",
        title: "Find any student",
        body: "Search by name, ID or email, or pick a class to see only that class.",
      },
      {
        target: "students-enroll",
        title: "Add one student",
        body: "To add just one student, click Enroll Student.",
        type: "action",
      },
      {
        target: "enroll-student-form",
        title: "Fill in the details",
        body: "Type the student's name and class, then save. Their login details are made for you, so print or share the login slip.",
        needsPrevAction: true,
      },
    ],
  },
  {
    id: "admin-classes",
    title: "Classes",
    audiences: ["school_admin"],
    routes: ["/school-admin/classes"],
    steps: [
      {
        target: "classes-search",
        title: "Find a class",
        body: "Search by class name, department or invite code.",
      },
      {
        target: "classes-card",
        title: "Open a class",
        body: "Each card shows how many students and subjects a class has, and its form teacher. Click a card to see its students and subjects.",
        waitMs: 5000,
      },
      {
        target: "classes-manage",
        title: "Add or change classes",
        body: "To add classes, arms or subjects, click Manage Hierarchy.",
      },
    ],
  },
  {
    id: "fees-structures",
    title: "Setting up fees",
    audiences: ["school_admin", "finance"],
    routes: ["/school-finance/structures"],
    module: { inst: "FEE_COLLECTION" },
    steps: [
      {
        target: "fees-filter",
        title: "Your fees by class",
        body: "See all fees, school-wide fees, or the fees for one class.",
      },
      {
        target: "fees-new",
        title: "Create a fee",
        body: "Click New Fee to set up school fees, levies or any other charge.",
        type: "action",
      },
      {
        target: "fees-title",
        title: "Name the fee",
        body: "Give it a clear name, like \"JSS 1 First Term Fees\", and a short code.",
        needsPrevAction: true,
      },
      {
        target: "fees-scope",
        title: "Who pays it",
        body: "Choose the whole school or the classes that should pay this fee.",
        needsPrevAction: true,
      },
      {
        target: "fees-items",
        title: "List what it covers",
        body: "Add each item and its amount, e.g. Tuition ₦50,000, PTA ₦5,000. The total adds up by itself.",
        needsPrevAction: true,
      },
      {
        target: "fees-save",
        title: "Save the fee",
        body: "Save it. Invoices go to the students once the fee is approved.",
        needsPrevAction: true,
      },
    ],
  },
  {
    id: "admin-staff-sign-in",
    title: "Staff daily sign-in",
    audiences: ["school_admin"],
    routes: ["/school-admin/staff-sign-in"],
    steps: [
      {
        target: "staff-signin-board-link",
        title: "Open the Sign-in Board",
        body: "Open this on a computer or TV in the staff room. It shows a 4-digit code that changes often. Teachers type that code in their app to sign in, so they must be in school to see it.",
      },
      {
        target: "staff-signin-summary",
        title: "Today at a glance",
        body: "See how many staff are on time, late or absent. Click a box to show only those staff.",
      },
      {
        target: "staff-signin-list",
        title: "Everyone's sign-in times",
        body: "See when each person signed in and out. You can mark someone present if they couldn't sign in.",
      },
      {
        target: "staff-signin-settings",
        title: "Set the resumption time",
        body: "Set the time staff should arrive and how many minutes late is allowed. You can also set the school's location.",
        waitMs: 5000,
      },
      {
        target: "staff-signin-export",
        title: "Download a report",
        body: "Export the sign-in records to Excel for any period.",
      },
    ],
  },
];

// ---------------------------------------------------------------- Students & independent learners

const STUDENT_TOURS: TourDefinition[] = [
  {
    id: "student-ai-study",
    title: "AI study tools",
    audiences: [...STUDENTS],
    routes: ["/app/academics"],
    module: { inst: "CLASS_NOTES", ind: "AI_STUDY_TOOLS" },
    steps: [
      {
        target: "study-upload",
        title: "Add your notes",
        body: "Upload a PDF or a photo of your notes or textbook. Give it a title if you like.",
      },
      {
        target: "study-upload-submit",
        title: "Let AI study it",
        body: "Click Upload & Summarize. The AI reads it and makes a summary, flashcards and a quiz for you.",
      },
      {
        target: "study-notes-list",
        title: "Your notes",
        body: "Every note you upload shows here. Click one to open it.",
      },
      {
        target: "study-workspace",
        title: "Study it your way",
        body: "Read the summary or listen to it, flip through flashcards, ask the AI questions, or create a quiz.",
      },
      {
        target: "study-tabs",
        title: "Take your quizzes",
        body: "Your quizzes are in the Quizzes tab. Try a timed one to test yourself.",
      },
    ],
  },
  {
    id: "student-exam-tracks",
    title: "JAMB, WAEC & mock CBT",
    audiences: [...STUDENTS],
    routes: ["/app/exam-tracks"],
    module: { ind: "STUDY_PLANNER" },
    steps: [
      {
        target: "exam-tracks-mock",
        title: "Write a mock CBT",
        body: "Practise with a timed mock that feels like the real exam, and see your score straight away.",
        waitMs: 3000,
      },
      {
        target: "exam-tracks-subjects",
        title: "Study each subject",
        body: "Open a subject to see its topics, short AI lessons and practice drills.",
      },
      {
        target: "exam-tracks-add",
        title: "Add your exam",
        body: "Click here to add JAMB, WAEC, NECO or Post-UTME.",
        type: "action",
      },
      {
        target: "exam-tracks-exam-choice",
        title: "Pick the exam",
        body: "Choose the exam you're writing.",
        needsPrevAction: true,
      },
      {
        target: "exam-tracks-save",
        title: "Pick subjects and save",
        body: "Pick your subjects (for JAMB, English plus 3 others), set your target score, then click Save Track.",
        needsPrevAction: true,
      },
    ],
  },
  {
    id: "student-study-plan",
    title: "Study plan",
    audiences: [...STUDENTS],
    routes: ["/app/planner"],
    module: { inst: "AI_STUDY_TOOLS", ind: "STUDY_PLANNER" },
    steps: [
      {
        target: "planner-tabs",
        title: "Planner, drills and report",
        body: "Switch between your study plan, quick daily drills and your weekly report.",
      },
      {
        target: "planner-study-now",
        title: "Not sure what to study?",
        body: "This tells you what to study right now, based on your plan and weak topics.",
      },
      {
        target: "planner-today",
        title: "Today's tasks",
        body: "Your tasks for today. Tick them off as you finish.",
      },
      {
        target: "planner-focus",
        title: "Focus timer",
        body: "Start a focus session and study without distraction for a set time.",
      },
      {
        target: "planner-generate",
        title: "Make a study timetable",
        body: "Pick your subjects or notes and how many hours a day you can study. The AI builds a timetable for you.",
      },
    ],
  },
  {
    id: "student-arcade",
    title: "Games arcade",
    audiences: [...STUDENTS],
    routes: ["/app/arcade"],
    module: { inst: "GAMES_ARCADE", ind: "GAMES_ARCADE" },
    steps: [
      {
        target: "arcade-tabs",
        title: "Learn by playing",
        body: "Play solo brain games, battle friends, check your stats and climb the leaderboard.",
      },
      {
        target: "arcade-tab-battle",
        title: "Try a 1v1 battle",
        body: "Click 1v1 Battle to challenge another student.",
        type: "action",
      },
      {
        target: "battle-settings",
        title: "Set up your game",
        body: "Pick the game, topic, difficulty and number of questions before you start.",
        needsPrevAction: true,
      },
      {
        target: "battle-quick-match",
        title: "Play someone now",
        body: "Find Opponent Now matches you with a student online. If nobody is free, you play the AI.",
        needsPrevAction: true,
      },
      {
        target: "battle-host",
        title: "Or challenge a friend",
        body: "Make a battle PIN and send it to your friend. They type it under Join Duel by PIN, on the website or the app.",
        needsPrevAction: true,
      },
    ],
  },
  {
    id: "student-library",
    title: "E-Library",
    audiences: [...STUDENTS],
    routes: ["/app/elibrary"],
    module: { inst: "ELIBRARY_MARKETPLACE", ind: "ELIBRARY_MARKETPLACE" },
    steps: [
      {
        target: "library-search",
        title: "Search for a book",
        body: "Type a book title, subject or course code.",
      },
      {
        target: "library-shelves",
        title: "Choose a shelf",
        body: "See books for everyone, your school's books, your uploads, and books saved for offline reading.",
      },
      {
        target: "library-types",
        title: "Filter by type",
        body: "Show only textbooks, handouts, past questions and more.",
      },
      {
        target: "library-publish",
        title: "Share your own",
        body: "Have notes or a book to share? Click Publish Book. You can give it free or sell it.",
      },
    ],
  },
  {
    id: "student-opportunities",
    title: "Opportunities",
    audiences: [...STUDENTS],
    routes: ["/app/opportunities"],
    steps: [
      {
        target: "opps-search",
        title: "Search opportunities",
        body: "Look for scholarships, grants, jobs and education news.",
      },
      {
        target: "opps-categories",
        title: "Pick a type",
        body: "Show only scholarships, grants and hackathons, events, news or jobs.",
      },
      {
        target: "opps-list",
        title: "Open one to apply",
        body: "Click any card to see who can apply, the deadline and how to apply.",
        waitMs: 5000,
      },
    ],
  },
  {
    id: "student-plans-credits",
    title: "Plans & credits",
    audiences: [...STUDENTS],
    routes: ["/app/profile"],
    steps: [
      {
        target: "profile-tabs",
        title: "Your plan and wallet",
        body: "Your plan, Spark Credits, referrals and account settings are all here.",
      },
      {
        target: "plans-allowances",
        title: "What your plan covers",
        body: "See the features you have and your daily limits.",
        waitMs: 6000,
      },
      {
        target: "plans-grid",
        title: "Upgrade if you need more",
        body: "Compare plans and pay monthly or yearly to unlock more features and higher limits.",
      },
      {
        target: "profile-tab-credits",
        title: "Spark Credits",
        body: "Click Spark Credits to see your wallet.",
        type: "action",
      },
      {
        target: "credits-balance",
        title: "Your credit balance",
        body: "When a daily free limit runs out, credits can pay for more. Turn Auto-Use ON so they're used for you.",
        needsPrevAction: true,
      },
      {
        target: "credits-packs",
        title: "Buy credits",
        body: "Top up with a credit pack whenever you need.",
        needsPrevAction: true,
      },
    ],
  },
];

export const ALL_TOURS: TourDefinition[] = [...TEACHER_TOURS, ...ADMIN_TOURS, ...STUDENT_TOURS];
