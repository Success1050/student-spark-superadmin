"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Compass,
  CreditCard,
  Crown,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  GraduationCap,
  Handshake,
  HelpCircle,
  Home,
  KeyRound,
  Landmark,
  Layers,
  Library,
  LifeBuoy,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  QrCode,
  Receipt,
  Settings,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useWebAuthStore } from "@/store/web-auth.store";
import { DeleteAccountDialog } from "@/components/account/DeleteAccountDialog";
import { FirstVisitTip, HelpDrawer, HelpHeaderButton, openHelp } from "@/components/help/HelpCenter";
import { TourProvider } from "@/components/tour";
import {
  logoutWebSession,
  subscribeCreditSync,
  WEB_WS_BASE_URL,
  webApiClient,
} from "@/lib/api/web-client";
import {
  getRoleDisplayName,
  isTertiaryInstitution,
  mapNotificationDeepLink,
} from "@/lib/auth/role-routing";
import { SchoolLogo, UserAvatar } from "@/components/ui/Avatars";
import { cn } from "@/lib/utils/format";
import { EnforcementModals } from "@/components/entitlements/EnforcementModals";
import { useCreditWallet, useModuleGate } from "@/hooks/useEntitlements";
import { startGlobalNavigation } from "@/components/ui/GlobalLoader";
import { walletAndPlansApi } from "@/lib/api/student-social-campus.api";
import { useFocusModeStore } from "@/store/focus-mode.store";
import { NO_ADMIN_ACCESS_MESSAGE, useAdminAccess } from "@/lib/auth/admin-access";
import {
  BulkImportJobsTracker,
  bulkImportJobDetailQueryKey,
  bulkImportJobsQueryKey,
  openBulkImportJob,
} from "@/components/school-admin/BulkImportJobsTracker";

const CREDIT_ELIGIBLE_IND_KEYS = new Set([
  "AI_STUDY_TOOLS",
  "STUDY_PLANNER",
  "PQ_PREDICTOR",
  "GAMES_ARCADE",
]);

export interface PortalNavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  section?: string;
  instModuleKey?: string;
  indModuleKey?: string;
}

const PORTAL_ROOTS = new Set([
  "/app",
  "/school-admin",
  "/teacher",
  "/school-finance",
  "/parent",
  "/schools",
]);

const STUDENT_NAV: PortalNavItem[] = [
  { section: "Study Core", href: "/app", label: "Home & Overview", shortLabel: "Home", icon: Home },
  { section: "Study Core", href: "/app/ai-tutor", label: "Personal AI Tutor", shortLabel: "AI Tutor", icon: Sparkles, instModuleKey: "AI_STUDY_TOOLS", indModuleKey: "AI_STUDY_TOOLS" },
  { section: "Study Core", href: "/app/academics", label: "Notes, Studio & Quizzes", shortLabel: "Academics", icon: BookOpen, instModuleKey: "CLASS_NOTES", indModuleKey: "AI_STUDY_TOOLS" },
  { section: "Study Core", href: "/app/exam-tracks", label: "Exam Tracks & Mocks", shortLabel: "Exams", icon: GraduationCap, indModuleKey: "STUDY_PLANNER" },
  { section: "Study Core", href: "/app/planner", label: "Planner & Drills", shortLabel: "Planner", icon: Calendar, instModuleKey: "AI_STUDY_TOOLS", indModuleKey: "STUDY_PLANNER" },
  { section: "Study Core", href: "/app/subjects", label: "My Subjects", shortLabel: "Subjects", icon: Library },
  { section: "Study Core", href: "/app/past-questions", label: "Past Questions & AI", shortLabel: "PQs", icon: Compass, indModuleKey: "PQ_PREDICTOR" },
  { section: "Study Core", href: "/app/weekly-report", label: "Weekly Study Report", shortLabel: "Report", icon: BarChart3, indModuleKey: "STUDY_PLANNER" },
  { section: "Social & Arena", href: "/app/study-partners", label: "Study Partners", shortLabel: "Partners", icon: Handshake },
  { section: "Social & Arena", href: "/app/arcade", label: "Games Arcade", shortLabel: "Arcade", icon: Gamepad2, instModuleKey: "GAMES_ARCADE", indModuleKey: "GAMES_ARCADE" },
  { section: "Social & Arena", href: "/app/tournaments", label: "School Olympiads", shortLabel: "Olympiad", icon: Trophy, instModuleKey: "INTER_SCHOOL_OLYMPIADS", indModuleKey: "INTER_SCHOOL_OLYMPIADS" },
  { section: "Social & Arena", href: "/app/communities", label: "Communities & DMs", shortLabel: "Chat", icon: Users, instModuleKey: "STUDY_COMMUNITIES", indModuleKey: "STUDY_COMMUNITIES" },
  { section: "Social & Arena", href: "/app/elibrary", label: "E-Library & Bookstore", shortLabel: "Library", icon: Layers, instModuleKey: "ELIBRARY_MARKETPLACE", indModuleKey: "ELIBRARY_MARKETPLACE" },
  { section: "Campus & Account", href: "/app/campus", label: "Campus, SUG & Fees", shortLabel: "Campus", icon: Landmark },
  { section: "Campus & Account", href: "/app/opportunities", label: "Scholarships & Jobs", shortLabel: "Opps", icon: Award },
  { section: "Campus & Account", href: "/schools", label: "Schools Directory", shortLabel: "Schools", icon: Building2 },
  { section: "Campus & Account", href: "/app/referrals", label: "Wallet & Credits", shortLabel: "Wallet", icon: Wallet },
  { section: "Campus & Account", href: "/app/profile", label: "Profile & Plans", shortLabel: "Account", icon: CreditCard },
  { section: "Campus & Account", href: "/app/support", label: "Help & Support", shortLabel: "Help", icon: LifeBuoy },
];

const TEACHER_NAV: PortalNavItem[] = [
  { section: "School Activity", href: "/teacher", label: "Educator Overview", shortLabel: "Home", icon: Home },
  { section: "School Activity", href: "/teacher/roster", label: "Class Roster & Records", shortLabel: "Roster", icon: Users },
  { section: "School Activity", href: "/teacher/attendance", label: "Attendance & PINs", shortLabel: "Attendance", icon: KeyRound, instModuleKey: "ATTENDANCE" },
  { section: "School Activity", href: "/teacher/gradebook", label: "Subject Gradebook", shortLabel: "Grades", icon: FileSpreadsheet, instModuleKey: "AUTO_GRADING_REPORT_CARDS" },
  { section: "School Activity", href: "/teacher/notes", label: "Notes & Royalties", shortLabel: "Notes", icon: BookOpen, instModuleKey: "CLASS_NOTES" },
  { section: "School Activity", href: "/teacher/traits", label: "Behavioral Traits", shortLabel: "Traits", icon: UserCheck, instModuleKey: "PARENT_TERMINAL_REPORTS" },
  { section: "School Activity", href: "/teacher/cbt", label: "CBT Quiz Builder", shortLabel: "CBT", icon: GraduationCap, instModuleKey: "CBT_ASSESSMENTS" },
  { section: "School Activity", href: "/teacher/exam-papers", label: "Exam Papers", shortLabel: "Exams", icon: FileText, instModuleKey: "EXAM_PAPER_GENERATOR" },
  { section: "School Activity", href: "/teacher/live-rankings", label: "Live Rankings", shortLabel: "Rankings", icon: Trophy },
  { section: "School Activity", href: "/teacher/promotions", label: "Promotion Review", shortLabel: "Promotions", icon: ArrowUpRight, instModuleKey: "PROMOTIONS_ENGINE" },
  { section: "School Activity", href: "/teacher/past-papers", label: "Past Paper Finder", shortLabel: "Past Papers", icon: FileSearch },
  { section: "School Activity", href: "/teacher/academic-calendar", label: "Academic Calendar", shortLabel: "Calendar", icon: CalendarDays },
  { section: "School Activity", href: "/teacher/communities", label: "Campus Channels & DMs", shortLabel: "Chats", icon: Users, instModuleKey: "STUDY_COMMUNITIES" },
  { section: "School Activity", href: "/teacher/course-rep", label: "Course Rep & Venue Hub", shortLabel: "Course Rep", icon: Megaphone, instModuleKey: "COURSE_REP_PORTAL" },
  { section: "School Activity", href: "/teacher/departmental-pq", label: "Departmental PQs", shortLabel: "Dept PQs", icon: Compass, instModuleKey: "COURSE_REP_PORTAL" },
  { section: "School Activity", href: "/teacher/sug-hub", label: "SUG Hub & Elections", shortLabel: "SUG Hub", icon: Shield, instModuleKey: "SUG_GOVERNANCE" },
  { section: "Student Core", href: "/teacher/elibrary", label: "E-Library Course Shelf", shortLabel: "Library", icon: Layers, instModuleKey: "ELIBRARY_MARKETPLACE" },
  { section: "Student Core", href: "/teacher/tournaments", label: "Inter-School Olympiads", shortLabel: "Olympiads", icon: Trophy, instModuleKey: "INTER_SCHOOL_OLYMPIADS" },
  { section: "Student Core", href: "/teacher/opportunities", label: "Opportunities & Vacancies", shortLabel: "Opps", icon: Award, instModuleKey: "INSTITUTION_VACANCIES" },
  { section: "Student Core", href: "/schools", label: "Schools Directory", shortLabel: "Schools", icon: Building2 },
  { section: "Account & Settings", href: "/teacher/referrals", label: "Refer & Earn", shortLabel: "Refer", icon: Wallet },
  { section: "Account & Settings", href: "/teacher/support", label: "Help & Support", shortLabel: "Help", icon: LifeBuoy },
];

const ADMIN_NAV: PortalNavItem[] = [
  { section: "School Activity", href: "/school-admin", label: "Admin Overview", shortLabel: "Home", icon: Home },
  { section: "School Activity", href: "/school-admin/students", label: "Students & Bulk Import", shortLabel: "Students", icon: Users },
  { section: "School Activity", href: "/school-admin/staff", label: "Staff & Faculty", shortLabel: "Staff", icon: UserCheck },
  { section: "School Activity", href: "/school-admin/staff-sign-in", label: "Staff Daily Sign-in", shortLabel: "Sign-in", icon: ClipboardCheck },
  { section: "School Activity", href: "/school-admin/parent-circulars", label: "Parents & Circulars", shortLabel: "Parents", icon: Megaphone, instModuleKey: "PARENT_TERMINAL_REPORTS" },
  { section: "School Activity", href: "/school-admin/classes", label: "Classes & Arms", shortLabel: "Classes", icon: Layers },
  { section: "School Activity", href: "/school-admin/hierarchy", label: "Units, Depts & Subjects", shortLabel: "Hierarchy", icon: Building2 },
  { section: "School Activity", href: "/school-admin/sessions", label: "Sessions & Terms", shortLabel: "Sessions", icon: Calendar },
  { section: "School Activity", href: "/school-admin/academic-calendar", label: "Academic Calendar", shortLabel: "Calendar", icon: CalendarDays },
  { section: "School Activity", href: "/school-admin/broadsheet", label: "Terminal Broadsheet", shortLabel: "Broadsheet", icon: FileSpreadsheet, instModuleKey: "AUTO_GRADING_REPORT_CARDS" },
  { section: "School Activity", href: "/school-admin/live-rankings", label: "Live Rankings", shortLabel: "Rankings", icon: Trophy },
  { section: "School Activity", href: "/school-admin/session-stats", label: "Session Analytics", shortLabel: "Stats", icon: BarChart3 },
  { section: "School Activity", href: "/school-admin/lesson-notes", label: "Lesson Notes History", shortLabel: "Lesson Notes", icon: BookOpen, instModuleKey: "CLASS_NOTES" },
  { section: "School Activity", href: "/school-admin/exam-papers", label: "Exam Papers", shortLabel: "Exams", icon: FileText, instModuleKey: "EXAM_PAPER_GENERATOR" },
  { section: "School Activity", href: "/school-admin/promotions", label: "Class Promotions", shortLabel: "Promotions", icon: ArrowUpRight, instModuleKey: "PROMOTIONS_ENGINE" },
  { section: "School Activity", href: "/school-admin/past-papers", label: "Past Paper Finder", shortLabel: "Past Papers", icon: FileSearch },
  { section: "School Activity", href: "/school-admin/broadcasts", label: "Broadcasts, Ads & Admissions", shortLabel: "Broadcasts", icon: Compass },
  { section: "School Activity", href: "/school-finance", label: "School Finance & Bursary", shortLabel: "Finance", icon: CreditCard, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-admin/communities", label: "Study Communities", shortLabel: "Communities", icon: Users, instModuleKey: "STUDY_COMMUNITIES" },
  { section: "School Activity", href: "/school-admin/vacancies", label: "Job Vacancies", shortLabel: "Vacancies", icon: Landmark, instModuleKey: "INSTITUTION_VACANCIES" },
  { section: "School Activity", href: "/school-admin/sug-hub", label: "SUG Roles & Elections", shortLabel: "SUG Hub", icon: Shield, instModuleKey: "SUG_GOVERNANCE" },
  { section: "School Activity", href: "/school-admin/sug-continuity", label: "SUG & Continuity", shortLabel: "Continuity", icon: Shield, instModuleKey: "SUG_GOVERNANCE" },
  { section: "Student Core", href: "/school-admin/elibrary", label: "E-Library & Bookstore", shortLabel: "E-Library", icon: Layers, instModuleKey: "ELIBRARY_MARKETPLACE" },
  { section: "Student Core", href: "/school-admin/arcade", label: "Games Arcade", shortLabel: "Arcade", icon: Gamepad2, instModuleKey: "GAMES_ARCADE" },
  { section: "Student Core", href: "/school-admin/tournaments", label: "Inter-School Olympiads", shortLabel: "Olympiads", icon: Trophy, instModuleKey: "INTER_SCHOOL_OLYMPIADS" },
  { section: "Student Core", href: "/school-admin/opportunities", label: "Opportunities & Grants", shortLabel: "Opps", icon: Award },
  { section: "Account & Settings", href: "/school-admin/grading-settings", label: "Grading & Traits Config", shortLabel: "Grading", icon: SlidersHorizontal, instModuleKey: "AUTO_GRADING_REPORT_CARDS" },
  { section: "Account & Settings", href: "/school-admin/settings", label: "School Settings & Secret", shortLabel: "Settings", icon: Settings },
  { section: "Account & Settings", href: "/school-admin/admins", label: "Admins & Access", shortLabel: "Admins", icon: KeyRound },
  { section: "Account & Settings", href: "/school-admin/referrals", label: "Refer & Earn", shortLabel: "Refer", icon: Wallet },
  { section: "Account & Settings", href: "/school-admin/support-tickets", label: "Support Tickets", shortLabel: "Tickets", icon: LifeBuoy },
  { section: "Account & Settings", href: "/school-admin/help", label: "Contact StudentSpark", shortLabel: "Help", icon: HelpCircle },
];

const FINANCE_NAV: PortalNavItem[] = [
  { section: "School Activity", href: "/school-finance", label: "Finance Overview", shortLabel: "Overview", icon: Landmark, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-finance/transfers", label: "Transfers & CSV Reconcile", shortLabel: "Transfers", icon: CheckCircle2, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-finance/invoices", label: "Invoices, Walk-In & Receipts", shortLabel: "Invoices", icon: Receipt, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-finance/structures", label: "Fee Structures", shortLabel: "Fees", icon: CreditCard, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-finance/accounts", label: "Bank Accounts & QR Verify", shortLabel: "Accounts", icon: QrCode, instModuleKey: "FEE_COLLECTION" },
  { section: "School Activity", href: "/school-finance/broadcasts", label: "HQ Broadcasts", shortLabel: "Broadcasts", icon: Megaphone },
  { section: "Student Core", href: "/school-finance/opportunities", label: "Opportunities & Events", shortLabel: "Opportunities", icon: Compass },
  { section: "Account & Settings", href: "/school-finance/support", label: "Help & Support", shortLabel: "Help", icon: LifeBuoy },
];

const PARENT_NAV: PortalNavItem[] = [
  { section: "Family Hub", href: "/parent", label: "Linked Wards", shortLabel: "Wards", icon: Users },
  { section: "Family Hub", href: "/parent/circulars", label: "Circulars & Admissions", shortLabel: "Notices", icon: Bell },
  { section: "Family Hub", href: "/parent/opportunities", label: "Scholarships & News", shortLabel: "Opps", icon: Award },
  { section: "Family Hub", href: "/schools", label: "Schools Directory", shortLabel: "Schools", icon: Building2 },
  { section: "Family Hub", href: "/parent/support", label: "Help & Support", shortLabel: "Help", icon: LifeBuoy },
];

function getNavForRole(
  role?: string | null,
  institutionType?: string | null,
  isIndependent?: boolean,
): PortalNavItem[] {
  const isTertiary = isTertiaryInstitution(institutionType);
  switch (String(role || "").toUpperCase()) {
    case "TEACHER":
      return TEACHER_NAV.filter((i) => {
        if (!isIndependent && i.href === "/schools") return false;
        if (isTertiary && i.href === "/teacher/traits") return false;
        if (
          !isTertiary &&
          (i.href === "/teacher/course-rep" ||
            i.href === "/teacher/departmental-pq" ||
            i.href === "/teacher/sug-hub")
        ) {
          return false;
        }
        return true;
      }).map((i) => {
        const nextSection = i.section;
        // PIN check-in is tertiary-only; primary & secondary teachers take the class register.
        if (!isTertiary && i.href === "/teacher/attendance") {
          return { ...i, section: nextSection, label: "Class Attendance" };
        }
        if (!isTertiary && i.href === "/teacher/notes") {
          return { ...i, section: nextSection, label: "Lesson Notes & Schemes" };
        }
        if (!isTertiary && i.href === "/teacher/elibrary") {
          return { ...i, section: nextSection, label: "E-Library & Textbooks" };
        }
        if (!isTertiary && i.href === "/teacher/communities") {
          return { ...i, section: nextSection, label: "School Channels & DMs" };
        }
        if (isTertiary && i.href === "/teacher/gradebook") {
          return { ...i, section: nextSection, label: "Course Gradebook" };
        }
        if (isTertiary && i.href === "/teacher/roster") {
          return { ...i, section: nextSection, label: "Course Roster & Records" };
        }
        return { ...i, section: nextSection };
      });
    case "SCHOOL_ADMIN":
      return (
        isTertiary
          ? ADMIN_NAV
          : ADMIN_NAV.filter(
              (i) => i.href !== "/school-admin/sug-hub" && i.href !== "/school-admin/sug-continuity",
            )
      ).map((i) => {
        if (!isTertiary) {
          if (i.href === "/school-admin/staff") return { ...i, label: "Teachers & Staff" };
          if (i.href === "/school-admin/hierarchy") return { ...i, label: "Sections, Depts & Subjects" };
          if (i.href === "/school-admin/sessions") return { ...i, label: "Sessions & Terms" };
          if (i.href === "/school-admin/grading-settings") return { ...i, label: "Grading & Traits Config" };
        } else {
          if (i.href === "/school-admin/staff") return { ...i, label: "Lecturers & Faculty" };
          if (i.href === "/school-admin/hierarchy") return { ...i, label: "Faculties, Depts & Courses" };
          if (i.href === "/school-admin/classes") return { ...i, label: "Levels & Advisors" };
          if (i.href === "/school-admin/sessions") return { ...i, label: "Sessions & Semesters" };
          if (i.href === "/school-admin/grading-settings") return { ...i, label: "Grading & GPA Config" };
        }
        return i;
      });
    case "SCHOOL_FINANCE":
      return FINANCE_NAV;
    case "PARENT":
      return PARENT_NAV.filter((i) => {
        if (!isIndependent && i.href === "/schools") return false;
        return true;
      });
    default: {
      const baseStudentNav = STUDENT_NAV.filter((i) => {
        if (!isIndependent && i.href === "/schools") return false;
        if (isIndependent && i.href === "/app/campus") return false;
        return true;
      });
      if (isIndependent) {
        return baseStudentNav.map((i) => {
          const nextSection =
            i.section === "Campus & Account" ? "Explore & Account" : i.section;
          if (i.href === "/app/tournaments") {
            return {
              ...i,
              section: nextSection,
              label: "National Olympiads",
              shortLabel: "Olympiads",
            };
          }
          if (i.href === "/app/opportunities") {
            return {
              ...i,
              section: nextSection,
              label: "Opportunities, Jobs & News",
              shortLabel: "Explore",
            };
          }
          if (i.href === "/app/referrals") {
            return {
              ...i,
              section: nextSection,
              label: "Refer & Earn",
              shortLabel: "Refer",
            };
          }
          if (i.href === "/app/profile") {
            return {
              ...i,
              section: nextSection,
              label: "Profile, Credits & Plans",
              shortLabel: "Account",
            };
          }
          return { ...i, section: nextSection };
        });
      }
      if (!isTertiary) {
        return baseStudentNav.map((i) => {
          const nextSection =
            i.section === "Campus & Account" ? "School & Account" : i.section;
          if (i.href === "/app/campus") {
            return {
              ...i,
              section: nextSection,
              label: "School Hub & Fees",
              shortLabel: "School",
            };
          }
          if (i.href === "/app/opportunities") {
            return {
              ...i,
              section: nextSection,
              label: "Opportunities, Jobs & News",
            };
          }
          return { ...i, section: nextSection };
        });
      }
      return baseStudentNav.map((i) =>
        i.href === "/app/opportunities"
          ? { ...i, label: "Opportunities, Jobs & News" }
          : i,
      );
    }
  }
}

function isNavItemActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (PORTAL_ROOTS.has(href)) return false;
  return pathname.startsWith(`${href}/`);
}

export function WebPortalShell({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const router = useRouter();
  const { accessToken, user, entitlements, darkMode, toggleDarkMode, logout } =
    useWebAuthStore();
  const { isInstitutional, isModuleLocked, isPersonalFeature, guardModule, launchFreeMode } = useModuleGate();
  const { wallet } = useCreditWallet(
    Boolean(accessToken && user && String(user.role || "").toUpperCase() === "STUDENT"),
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seenFinishedImportIdsRef = useRef<Set<string>>(new Set());
  const [recentNotifications, setRecentNotifications] = useState<
    Array<{
      id: string;
      title: string;
      body?: string;
      deepLink?: string | null;
      route?: string | null;
      category?: string | null;
      isRead?: boolean;
      data?: Record<string, any> | null;
      dataJson?: Record<string, any> | null;
      createdAt?: string;
    }>
  >([]);

  const resolvedInstitutionType =
    user?.institutionType ||
    (entitlements?.isTertiary
      ? "UNIVERSITY"
      : entitlements?.schoolType || null);
  const isTertiary = isTertiaryInstitution(resolvedInstitutionType);
  const isIndependent = !user?.schoolId;
  const adminAccess = useAdminAccess();
  const helpHref =
    (
      {
        SCHOOL_ADMIN: "/school-admin/help",
        TEACHER: "/teacher/support",
        PARENT: "/parent/support",
        SCHOOL_FINANCE: "/school-finance/support",
        STUDENT: "/app/support",
      } as Record<string, string>
    )[String(user?.role || "").toUpperCase()] || "/support";
  // Restricted admins never see "Admins & Access"; other areas they lack show as locked.
  const navItems = getNavForRole(user?.role, resolvedInstitutionType, isIndependent).filter(
    (i) => i.href !== "/school-admin/admins" || adminAccess.canManageAdmins,
  );

  const userId = user?.id;
  const userRole = user?.role;
  useEffect(() => {
    if (!accessToken || !userId || userRole === "SUPER_ADMIN") return;

    const refreshNotifications = () => {
      webApiClient
        .get<{ count?: number; unreadCount?: number }>("/notifications/unread-count")
        .then((res) => {
          setUnreadCount(Number(res?.unreadCount ?? res?.count ?? 0));
        })
        .catch(() => undefined);

      webApiClient
        .get<any>("/notifications?limit=15")
        .then((res) => {
          const list = Array.isArray(res) ? res : res?.items || res?.notifications || [];
          seenNotifIdsRef.current = new Set(list.map((n: any) => n?.id).filter(Boolean));
          setRecentNotifications(list);
        })
        .catch(() => undefined);
    };

    refreshNotifications();

    const socket = io(`${WEB_WS_BASE_URL}/notifications`, {
      auth: { token: accessToken },
      transports: ["websocket", "polling"],
    });

    socket.on("notification:new", (raw: any) => {
      // The server sends { notification, unreadCount }; older builds sent the notification itself.
      const payload: any = raw?.notification && typeof raw.notification === "object" ? raw.notification : raw;
      if (payload?.id) {
        if (seenNotifIdsRef.current.has(payload.id)) return;
        seenNotifIdsRef.current.add(payload.id);
      }
      setRecentNotifications((prev) => [payload, ...prev].slice(0, 20));
      if (typeof raw?.unreadCount === "number") setUnreadCount(raw.unreadCount);
      else setUnreadCount((c) => c + 1);

      // Live screens: refresh what this notification is about (e.g. partner accepted your invite).
      const link = String(payload?.deepLink || payload?.route || "").toLowerCase();
      if (link.includes("study-partners")) {
        void queryClient.invalidateQueries({ queryKey: ["web", "study-hub", "partners"] });
      }

      const targetUrl = mapNotificationDeepLink(payload, userRole);
      // Focus timer "Deep focus": keep the notification, skip the toast.
      if (!useFocusModeStore.getState().deepFocus) toast(payload?.title || "New StudentSpark Notification", {
        description: payload?.body,
        duration: 6000,
        action: {
          label: "View",
          onClick: () => {
            if (payload?.id && !payload?.isRead && userId) {
              setUnreadCount((c) => Math.max(0, c - 1));
              setRecentNotifications((prev) =>
                prev.map((x) => (x.id === payload.id ? { ...x, isRead: true } : x)),
              );
              void webApiClient
                .patch(`/notifications/${encodeURIComponent(payload.id)}/read`, {
                  userId,
                })
                .catch(() => undefined);
            }
            router.push(targetUrl);
          },
        },
      });

      // Refresh only the cached views this notification is about; the bell list always refreshes.
      void queryClient.invalidateQueries({ queryKey: ["web", "notifications"] });
      const notifCategory = String(payload?.category || "").toUpperCase();
      const targetPath = targetUrl.toLowerCase().split(/[?#]/)[0];
      if (
        targetPath.endsWith("/opportunities") ||
        ["OPPORTUNITY", "SCHOLARSHIP", "GRANT_HACKATHON", "JOB_VACANCY"].includes(notifCategory)
      ) {
        void queryClient.invalidateQueries({ queryKey: ["web", "opportunities"] });
      }
      if (targetPath.endsWith("/tournaments") || ["TOURNAMENT", "OLYMPIAD"].includes(notifCategory)) {
        void queryClient.invalidateQueries({ queryKey: ["web", "tournaments"] });
      }
      if (targetPath === "/teacher/exam-papers") {
        void queryClient.invalidateQueries({ queryKey: ["web", "teacher", "exam-papers"] });
      }
      if (targetPath.startsWith("/school-admin/")) {
        const adminKeys: Record<string, string[]> = {
          "exam-papers": ["exam-papers", "exam-paper"],
          students: ["students", "students-all"],
          staff: ["staff"],
          broadsheet: ["broadsheet"],
          "lesson-notes": ["lesson-notes", "lesson-note"],
          "parent-circulars": ["circulars", "applications"],
          broadcasts: ["broadcasts", "applications"],
          promotions: ["promotions", "promotion-batches"],
          vacancies: ["vacancies"],
        };
        for (const key of adminKeys[targetPath.split("/")[2]] || []) {
          void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", key] });
        }
      } else if (targetPath === "/school-admin") {
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "dashboard"] });
      }

      // "Find a paper online" finished in the background: refresh past-question views.
      const pqData = payload?.dataJson || payload?.data || {};
      if (pqData?.type === "PQ_FIND") {
        void queryClient.invalidateQueries({ queryKey: ["web", "pq", "papers"] });
        void queryClient.invalidateQueries({ queryKey: ["web", "pq", "detail"] });
        void queryClient.invalidateQueries({ queryKey: ["web", "pq", "frequency"] });
      }
      if (pqData?.type === "BULK_IMPORT" && pqData?.schoolId) {
        const sid = String(pqData.schoolId);
        void queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(sid) });
        if (pqData?.jobId) {
          void queryClient.invalidateQueries({
            queryKey: bulkImportJobDetailQueryKey(sid, String(pqData.jobId)),
          });
        }
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "students", sid] });
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "staff", sid] });
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "dashboard", sid] });
      }
    });

    socket.on("bulk-import:progress", (payload: any) => {
      const jobId = payload?.id;
      const sid = payload?.schoolId || useWebAuthStore.getState().user?.schoolId;
      if (!sid) return;
      void queryClient.invalidateQueries({ queryKey: bulkImportJobsQueryKey(String(sid)) });
      if (jobId) {
        void queryClient.invalidateQueries({
          queryKey: bulkImportJobDetailQueryKey(String(sid), String(jobId)),
        });
      }
      const st = String(payload?.status || "").toUpperCase();
      if (
        jobId &&
        ["COMPLETED", "PARTIAL", "FAILED"].includes(st) &&
        !seenFinishedImportIdsRef.current.has(String(jobId))
      ) {
        seenFinishedImportIdsRef.current.add(String(jobId));
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "students", String(sid)] });
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "staff", String(sid)] });
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "dashboard", String(sid)] });
        void queryClient.invalidateQueries({ queryKey: ["web", "school-admin", "seat-usage", String(sid)] });
        const noun = payload?.kind === "STAFF" ? "teachers" : "students";
        const created = Number(payload?.createdCount || 0);
        const failed = Number(payload?.failedCount || 0);
        const action = {
          label: failed > 0 ? "Review & retry" : "View slips",
          onClick: () => openBulkImportJob(String(jobId)),
        };
        if (st === "COMPLETED") {
          toast.success(`Imported ${created} ${noun}!`, { duration: 10_000, action });
        } else if (st === "PARTIAL") {
          toast.warning(`Imported ${created} ${noun} · ${failed} failed`, {
            duration: 12_000,
            action,
          });
        } else {
          toast.error(payload?.errorMessage || `Bulk import failed (${failed} row error(s))`, {
            duration: 12_000,
            action,
          });
        }
      }
    });

    socket.on("notification:unread_count", (payload: any) => {
      const next = payload?.unreadCount ?? payload?.count;
      if (typeof next === "number") setUnreadCount(next);
    });

    socket.on("credits:balance", (payload: any) => {
      if (typeof payload?.balance === "number") {
        queryClient.setQueryData(["web", "credits", "wallet"], (prev: any) =>
          prev ? { ...prev, balance: payload.balance } : prev,
        );
        queryClient.setQueryData(["web", "learning", "access"], (prev: any) =>
          prev ? { ...prev, creditBalance: payload.balance } : prev,
        );
        if (payload?.kind === "SPEND" && Number(payload?.delta) < 0) {
          const spentAbs = Math.abs(Number(payload.delta));
          toast.info(
            `-${spentAbs} Spark Credit${spentAbs === 1 ? "" : "s"} · ${payload.balance} left`,
            { duration: 2800 },
          );
        }
      }
      void queryClient.invalidateQueries({ queryKey: ["web", "credits"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"], refetchType: "all" });
    });

    socket.on("note:progress", (payload: any) => {
      const targetId = payload?.noteId || payload?.id;
      const nextStatus = String(payload?.status || "").toUpperCase();
      if (targetId && userId) {
        queryClient.setQueryData(["web", "notes", userId], (prev: any) => {
          if (!Array.isArray(prev)) return prev;
          return prev.map((n: any) => {
            if (n?.id !== targetId) return n;
            return {
              ...n,
              status: payload.status ?? n.status,
              processingStatus: payload.status ?? n.processingStatus,
              processing_status: payload.status ?? n.processing_status,
              processingStage: payload.stage ?? n.processingStage,
              processingProgress: payload.progress ?? n.processingProgress,
              processingError: payload.error ?? n.processingError,
              processing: {
                ...(n.processing || {}),
                status: payload.status ?? n.processing?.status,
                stage: payload.stage ?? n.processing?.stage,
                progress: payload.progress ?? n.processing?.progress,
                error: payload.error ?? n.processing?.error,
                errorCode: payload.errorCode ?? n.processing?.errorCode,
                pageCount: payload.pageCount ?? n.processing?.pageCount,
                pagesProcessed: payload.pagesProcessed ?? n.processing?.pagesProcessed,
                chunksTotal: payload.chunksTotal ?? n.processing?.chunksTotal,
                chunksDone: payload.chunksDone ?? n.processing?.chunksDone,
              },
            };
          });
        });
        if (nextStatus === "READY") {
          void queryClient.invalidateQueries({ queryKey: ["web", "notes", userId], refetchType: "all" });
          toast.success(
            payload?.title
              ? `"${payload.title}" AI summary is ready!`
              : "Your note AI summary is ready!",
          );
        } else if (nextStatus === "FAILED") {
          void queryClient.invalidateQueries({ queryKey: ["web", "notes", userId], refetchType: "all" });
          if (payload?.error) toast.error(payload.error);
        }
      }
    });

    const socketToken = accessToken;
    socket.on("session:revoked", () => {
      // A connection still using an older sign-in must not log out the current one.
      if (useWebAuthStore.getState().accessToken !== socketToken) {
        socket.disconnect();
        return;
      }
      logout();
      toast.error("Signed out because this account logged in on another device.");
      router.replace("/auth/login");
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken, userId, userRole, logout, router, queryClient]);

  useEffect(() => {
    return subscribeCreditSync((info) => {
      if (typeof info?.balance === "number") {
        queryClient.setQueryData(["web", "credits", "wallet"], (prev: any) =>
          prev ? { ...prev, balance: info.balance } : prev,
        );
        queryClient.setQueryData(["web", "learning", "access"], (prev: any) =>
          prev ? { ...prev, creditBalance: info.balance } : prev,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["web", "credits"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"], refetchType: "all" });
      void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"], refetchType: "all" });
    });
  }, [queryClient]);

  const handleOpenNotifications = () => {
    setNotifOpen((v) => !v);
    if (!notifOpen) {
      webApiClient
        .get<any>("/notifications?limit=10")
        .then((res) => {
          const list = Array.isArray(res) ? res : res?.items || res?.notifications || [];
          setRecentNotifications(list);
        })
        .catch(() => undefined);
    }
  };

  const handleSignOut = async () => {
    await logoutWebSession();
    router.replace("/auth/login");
  };

  const displayName = user?.fullName || user?.full_name || user?.email || "Scholar";
  const schoolLabel =
    entitlements?.schoolName || user?.schoolName || "Independent Workspace";

  // Group nav items by section for cleaner visual scannability
  const sections = navItems.reduce<Array<{ title: string; items: PortalNavItem[] }>>(
    (acc, item) => {
      const secTitle = item.section || "Navigation";
      let group = acc.find((g) => g.title === secTitle);
      if (!group) {
        group = { title: secTitle, items: [] };
        acc.push(group);
      }
      group.items.push(item);
      return acc;
    },
    [],
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc] dark:bg-[#060B16] text-slate-900 dark:text-slate-100 pb-20 lg:pb-0">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B1120] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 px-4">
          <Link href={navItems[0]?.href || "/app"} className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo/adaptive-icon.png"
              alt="StudentSpark"
              className="h-9 w-9 shrink-0 rounded-xl shadow-xs ring-1 ring-indigo-500/20"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                StudentSpark
              </p>
              <p className="truncate text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                {getRoleDisplayName(user?.role, isTertiary)}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {sections.map((sec) => (
            <div key={sec.title} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {sec.title}
              </p>
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(pathname, item.href);
                const gateKey = isInstitutional ? item.instModuleKey : item.indModuleKey;
                const locked = isModuleLocked(gateKey);
                const adminLocked = !adminAccess.canPath(item.href);
                const isCreditEligible = Boolean(
                  (!isInstitutional || isPersonalFeature(gateKey)) && gateKey && CREDIT_ELIGIBLE_IND_KEYS.has(gateKey),
                );
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={adminLocked ? NO_ADMIN_ACCESS_MESSAGE : undefined}
                    onClick={(e) => {
                      if (adminLocked) {
                        e.preventDefault();
                        toast.info(`You don't have access to ${item.label}. ${NO_ADMIN_ACCESS_MESSAGE}`, { id: "admin-nav-locked" });
                        return;
                      }
                      if (item.href !== pathname) {
                        startGlobalNavigation(item.label);
                      }
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      "group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-all",
                      active
                        ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/25"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-colors",
                        active
                          ? "text-white"
                          : "text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400",
                      )}
                    />
                    <span className="truncate flex-1">{item.label}</span>
                    {adminLocked && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                        <Lock className="h-2.5 w-2.5" />
                        No access
                      </span>
                    )}
                    {!adminLocked && locked && !active && (
                      isCreditEligible ? (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-700 dark:text-amber-300">
                          Credits
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                          <Lock className="h-2.5 w-2.5" />
                          {isInstitutional && !isPersonalFeature(gateKey) ? "Locked" : "Pro"}
                        </span>
                      )
                    )}
                  </Link>
                );
              })}
            </div>
          ))}

          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                openHelp("all");
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4 text-amber-500" />
              Help &amp; Guides
            </button>
            <Link
              href="/guide"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
            >
              <HelpCircle className="h-4 w-4 text-indigo-500" />
              Interactive Onboarding Guide
            </Link>
            <Link
              href={helpHref}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70"
            >
              <HelpCircle className="h-4 w-4 text-emerald-500" />
              Help &amp; Support Center
            </Link>
            <div className="flex items-center gap-3 px-3 pt-1 text-[11px] text-slate-400">
              <Link href="/terms" className="hover:text-slate-700 dark:hover:text-slate-200">
                Terms
              </Link>
              <span>·</span>
              <Link href="/privacy" className="hover:text-slate-700 dark:hover:text-slate-200">
                Privacy
              </Link>
            </div>
          </div>
        </nav>

        <div className="border-t border-slate-200/80 dark:border-slate-800/80 p-3 space-y-2.5 bg-slate-50/60 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5 rounded-xl bg-white dark:bg-slate-900 p-2.5 border border-slate-200/80 dark:border-slate-800">
            <UserAvatar
              avatarUrl={user?.avatarUrl}
              name={displayName}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                {displayName}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {schoolLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 py-2 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 cursor-pointer transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
          <button
            type="button"
            onClick={() => setDeleteAccountOpen(true)}
            className="w-full text-center text-[10px] font-semibold text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
          >
            Delete account
          </button>
        </div>
      </aside>
      {/* Outside the sidebar: its transform would trap a fixed-position dialog. */}
      <DeleteAccountDialog open={deleteAccountOpen} onClose={() => setDeleteAccountOpen(false)} />
      <HelpDrawer supportHref={helpHref} />
      <TourProvider />

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0B1120]/90 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-600 dark:text-slate-300 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <SchoolLogo
              name={schoolLabel}
              size="sm"
              className="hidden sm:inline-flex"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {schoolLabel}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {getRoleDisplayName(user?.role, isTertiary)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {String(user?.role || "").toUpperCase() === "STUDENT" && (
              <>
                <Link
                  href="/app/profile?tab=CREDITS"
                  title="Spark Credits Wallet"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 hover:bg-amber-100"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-500" />
                  <span>{wallet?.balance ?? 0} Credits</span>
                </Link>
                <Link
                  href="/app/profile?tab=PLANS"
                  title="Subscription Plan & Coverage"
                  className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 px-2.5 py-1.5 text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>
                    {launchFreeMode
                      ? "Free Launch"
                      : entitlements?.tierName || user?.plan || "Free"}
                  </span>
                </Link>
              </>
            )}
            {String(user?.role || "").toUpperCase() === "SCHOOL_ADMIN" && user?.schoolId && (
              <BulkImportJobsTracker
                schoolId={user.schoolId}
                schoolCode={user?.schoolCode ?? undefined}
                schoolName={schoolLabel}
              />
            )}
            <HelpHeaderButton />
            <div className="relative">
              <button
                type="button"
                onClick={handleOpenNotifications}
                className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xl z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-bold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-slate-700"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {recentNotifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        No recent alerts.
                      </p>
                    ) : (
                      recentNotifications.map((n, idx) => (
                        <button
                          key={n.id || idx}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.id && !n.isRead && user?.id) {
                              setUnreadCount((c) => Math.max(0, c - 1));
                              setRecentNotifications((prev) =>
                                prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
                              );
                              void webApiClient
                                .patch(`/notifications/${encodeURIComponent(n.id)}/read`, {
                                  userId: user.id,
                                })
                                .catch(() => undefined);
                            }
                            router.push(mapNotificationDeepLink(n, user?.role));
                          }}
                          className={`w-full py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg px-2 cursor-pointer ${
                            !n.isRead ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
                          }`}
                        >
                          <p className={`text-xs ${!n.isRead ? "font-extrabold" : "font-semibold"} text-slate-900 dark:text-white`}>
                            {n.title}
                          </p>
                          {n.body && (
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                              {n.body}
                            </p>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Toggle color theme"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8 space-y-6">
          <FirstVisitTip />
          {(() => {
            const activeNavItem = navItems.find((i) => isNavItemActive(pathname, i.href));
            const activeGateKey = isInstitutional
              ? activeNavItem?.instModuleKey
              : activeNavItem?.indModuleKey;
            const activeRouteLocked = isModuleLocked(activeGateKey);
            if (!activeNavItem || !activeRouteLocked) return null;
            const isCreditEligible = Boolean(
              (!isInstitutional || isPersonalFeature(activeGateKey)) &&
                activeGateKey &&
                CREDIT_ELIGIBLE_IND_KEYS.has(activeGateKey),
            );
            const balance = wallet?.balance ?? 0;
            const autoUseOff = Boolean(wallet && !wallet.autoUse && balance > 0);
            if (isCreditEligible) {
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5 text-indigo-900 dark:text-indigo-200">
                    <Coins className="h-4 w-4 shrink-0 text-amber-500" />
                    <span>
                      <strong>{activeNavItem.label}</strong> is outside your base plan, but you can run actions using{" "}
                      <strong>Spark Credits</strong> ({balance} credit{balance === 1 ? "" : "s"} available) or upgrade.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {autoUseOff && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await walletAndPlansApi.setCreditAutoUse(true);
                            toast.success("Auto-Use Spark Credits turned ON!");
                            void queryClient.invalidateQueries({ queryKey: ["web", "credits"], refetchType: "all" });
                            void queryClient.invalidateQueries({ queryKey: ["web", "learning", "access"], refetchType: "all" });
                            void queryClient.invalidateQueries({ queryKey: ["web", "games", "access"], refetchType: "all" });
                          } catch {
                            toast.error("Could not update Auto-Use setting.");
                          }
                        }}
                        className="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 font-bold text-white cursor-pointer"
                      >
                        Turn ON Auto-Use
                      </button>
                    )}
                    <Link
                      href="/app/profile?tab=CREDITS"
                      className="rounded-xl bg-amber-500 hover:bg-amber-400 px-3 py-1.5 font-bold text-slate-950"
                    >
                      Spark Credits
                    </Link>
                    <Link
                      href="/app/profile?tab=PLANS"
                      className="rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold text-indigo-600 dark:text-indigo-300"
                    >
                      Upgrade Plan
                    </Link>
                  </div>
                </div>
              );
            }
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                  <Lock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    <strong>{activeNavItem.label}</strong> is in view-only preview on your current plan — actions require upgrading or renewing.
                  </span>
                </div>
                {isInstitutional && !isPersonalFeature(activeGateKey) ? (
                  <button
                    type="button"
                    onClick={() => guardModule(activeGateKey, activeNavItem.label)}
                    className="rounded-xl bg-amber-600 hover:bg-amber-500 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Unlock Module
                  </button>
                ) : (
                  <Link
                    href="/app/profile?tab=PLANS"
                    className="rounded-xl bg-amber-600 hover:bg-amber-500 px-3 py-1.5 font-bold text-white"
                  >
                    Upgrade Plan
                  </Link>
                )}
              </div>
            );
          })()}
          {adminAccess.isRestricted && !adminAccess.canPath(pathname) ? (
            <div className="mx-auto max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center shadow-xs">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                <Lock className="h-5 w-5 text-slate-500" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">You don&apos;t have access to this page</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{NO_ADMIN_ACCESS_MESSAGE}</p>
              <Link
                href="/school-admin"
                className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500"
              >
                Back to overview
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile / iPhone PWA Bottom Nav */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1120]/95 px-2 py-2 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => {
                if (item.href !== pathname) {
                  startGlobalNavigation(item.label);
                }
              }}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-semibold",
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-slate-500 dark:text-slate-400",
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>

      <EnforcementModals />
    </div>
  );
}
