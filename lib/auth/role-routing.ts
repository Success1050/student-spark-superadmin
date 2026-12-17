const TERTIARY_TYPES = new Set([
  "UNIVERSITY",
  "POLYTECHNIC",
  "COLLEGE_OF_EDUCATION",
  "TECHNICAL",
]);

export function isTertiaryInstitution(institutionType?: string | null): boolean {
  return Boolean(
    institutionType &&
      TERTIARY_TYPES.has(String(institutionType).toUpperCase()),
  );
}

/**
 * Returns the canonical portal home path for a given authenticated user role.
 * SUPER_ADMIN is intentionally kept out of user portals and isolated under /superadmin.
 */
export function getRoleHomeRoute(role?: string | null): string {
  switch (String(role || "").toUpperCase()) {
    case "SCHOOL_ADMIN":
      return "/school-admin";
    case "TEACHER":
      return "/teacher";
    case "SCHOOL_FINANCE":
      return "/school-finance";
    case "PARENT":
      return "/parent";
    case "SUPER_ADMIN":
      return "/superadmin/dashboard";
    case "STUDENT":
    default:
      return "/app";
  }
}

export function getRoleDisplayName(role?: string | null, isTertiary?: boolean): string {
  switch (String(role || "").toUpperCase()) {
    case "SCHOOL_ADMIN":
      return "School Administrator";
    case "TEACHER":
      return isTertiary === true
        ? "Lecturer"
        : isTertiary === false
          ? "Teacher"
          : "Teacher / Lecturer";
    case "SCHOOL_FINANCE":
      return "School Bursar / Finance";
    case "PARENT":
      return "Parent / Guardian";
    case "SUPER_ADMIN":
      return "SuperAdmin Operator";
    case "STUDENT":
    default:
      return "Student & Scholar";
  }
}

export interface NotificationRouteInput {
  deepLink?: string | null;
  deep_link?: string | null;
  route?: string | null;
  title?: string | null;
  body?: string | null;
  category?: string | null;
  data?: Record<string, any> | null;
  dataJson?: Record<string, any> | null;
}

/**
 * Translates mobile Expo Router deep-link strings OR full notification payloads
 * into exact, role-compatible web portal URLs (preserving chat dmId / channelId params).
 */
export function mapNotificationDeepLink(
  input?: string | NotificationRouteInput | null,
  role?: string | null,
): string {
  const upperRole = String(role || "").toUpperCase();
  const isAdmin = upperRole === "SCHOOL_ADMIN";
  const isTeacher = upperRole === "TEACHER";
  const commBase = isAdmin
    ? "/school-admin/communities"
    : isTeacher
      ? "/teacher/communities"
      : "/app/communities";
  const tourneyBase = isAdmin
    ? "/school-admin/tournaments"
    : isTeacher
      ? "/teacher/tournaments"
      : "/app/tournaments";
  const oppBase = isAdmin
    ? "/school-admin/opportunities"
    : isTeacher
      ? "/teacher/opportunities"
      : upperRole === "PARENT"
        ? "/parent/opportunities"
        : upperRole === "SCHOOL_FINANCE"
          ? "/school-finance/opportunities"
          : "/app/opportunities";

  if (!input) return getRoleHomeRoute(role);

  const obj: NotificationRouteInput =
    typeof input === "string" ? { deepLink: input } : input;

  const dataObj = obj.data || obj.dataJson || {};

  // Prefer structured IDs first so notifications open the exact source thread or detail item
  if (dataObj.conversationId) {
    return `${commBase}?tab=DMS&dmId=${encodeURIComponent(String(dataObj.conversationId))}`;
  }
  if (dataObj.channelId) {
    return `${commBase}?tab=CAMPUS&channelId=${encodeURIComponent(String(dataObj.channelId))}`;
  }
  if (dataObj.opportunityId) {
    return `${oppBase}?id=${encodeURIComponent(String(dataObj.opportunityId))}`;
  }
  if (dataObj.tournamentId) {
    return `${tourneyBase}?id=${encodeURIComponent(String(dataObj.tournamentId))}`;
  }

  let rawLink = String(
    dataObj.route ||
      dataObj.deepLink ||
      obj.route ||
      obj.deepLink ||
      obj.deep_link ||
      "",
  ).trim();

  if (rawLink.startsWith("studentspark://")) {
    rawLink = "/" + rawLink.slice("studentspark://".length);
  }

  // Already a web route? Still adapt /app/* if user is non-student so RoleGuard permits it and params stay intact
  if (rawLink.startsWith("/app/communities")) {
    return isAdmin || isTeacher ? rawLink.replace("/app/communities", commBase) : rawLink;
  }
  if (rawLink.startsWith("/app/opportunities")) {
    return rawLink.replace("/app/opportunities", oppBase);
  }
  if (rawLink.startsWith("/app/tournaments")) {
    return isAdmin || isTeacher ? rawLink.replace("/app/tournaments", tourneyBase) : rawLink;
  }
  // Mobile exam paper screens → web pages (keeps ?id= so the right paper opens).
  {
    const qIdx = rawLink.indexOf("?");
    const examPath = (qIdx >= 0 ? rawLink.slice(0, qIdx) : rawLink).toLowerCase().replace(/\/+$/, "");
    const examQuery = qIdx >= 0 ? rawLink.slice(qIdx) : "";
    if (examPath === "/teacher/exampapers") return `/teacher/exam-papers${examQuery}`;
    if (examPath === "/schooladmin/exampapers") return `/school-admin/exam-papers${examQuery}`;
    // Bulk import finished: keeps ?importJob= so the job's status modal opens.
    if (examPath === "/schooladmin/students") return `/school-admin/students${examQuery}`;
    if (examPath === "/schooladmin/staff") return `/school-admin/staff${examQuery}`;
  }
  if (
    rawLink.startsWith("/app") ||
    rawLink.startsWith("/teacher") ||
    rawLink.startsWith("/school-") ||
    rawLink.startsWith("/parent")
  ) {
    return rawLink;
  }

  const queryIndex = rawLink.indexOf("?");
  const querySuffix = queryIndex >= 0 ? rawLink.slice(queryIndex) : "";
  const lowerPath = (queryIndex >= 0 ? rawLink.slice(0, queryIndex) : rawLink).toLowerCase();

  const params = new URLSearchParams(querySuffix.replace(/^\?/, ""));
  const qp = (key: string) => params.get(key) || "";
  const withQuery = (base: string, query: Record<string, string>) => {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
    return qs ? `${base}?${qs}` : base;
  };
  const isStudent = !isAdmin && !isTeacher && upperRole !== "PARENT" && upperRole !== "SCHOOL_FINANCE";
  const libraryBase = isTeacher ? "/teacher/elibrary" : isAdmin ? "/school-admin/elibrary" : "/app/elibrary";
  const notesBase = isTeacher ? "/teacher/notes" : "/app/academics";

  // Exact mobile screens → web pages (keeps the item id so the right note / quiz / book opens).
  const path = lowerPath.replace(/^\/?\(main\)\//, "/").replace(/\/+$/, "");
  if (path === "/home" || path === "" || path === "/") return getRoleHomeRoute(role);
  // Web has no notifications page (the bell shows the full message), so open the home page.
  if (path === "/notifications") return getRoleHomeRoute(role);
  if (path.includes("study-partners")) return "/app/study-partners";
  if (path.includes("quizdetails")) return withQuery(notesBase, { quizId: qp("quizId") || qp("id") });
  if (path.includes("notesdetails")) return withQuery(notesBase, { noteId: qp("id") || qp("noteId") });
  if (path.includes("ebookreader")) return withQuery(libraryBase, { bookId: qp("bookId") || qp("id") });
  if (path.includes("weekly-report")) return withQuery("/app/weekly-report", { week: qp("week") });
  if (path === "/drill" || path.includes("tracker")) return "/app/planner?tab=DRILLS";
  if (path.includes("exam-tracks")) return "/app/exam-tracks";
  if (path.includes("subject-detail") || path === "/subjects") return "/app/subjects";
  if (path.includes("study-hub") || path.includes("focus")) return "/app/planner";
  if (path === "/plans" || path.includes("credits")) return `/app/profile?tab=${path.includes("credits") ? "CREDITS" : "PLANS"}`;
  if (path.includes("games/battle") || path.includes("battle")) {
    return withQuery(isStudent ? "/app/arcade" : isAdmin ? "/school-admin/arcade" : "/app/arcade", {
      tab: "BATTLE",
      pin: qp("pin"),
    });
  }
  if (path.includes("schoolsdirectory")) return "/schools";
  if (path.includes("adminportaltab")) return "/school-admin";
  if (path.includes("schooladmin/settings")) return "/school-admin/settings";
  if (path.includes("parentcirculars")) return withQuery("/school-admin/parent-circulars", { tab: qp("tab") });

  if (lowerPath.includes("communities")) {
    return `${commBase}${querySuffix}`;
  }
  if (lowerPath.includes("tournaments")) {
    return `${tourneyBase}${querySuffix}`;
  }
  if (lowerPath.includes("opportunities")) {
    return `${oppBase}${querySuffix}`;
  }
  if (lowerPath.includes("notesquizes")) return isTeacher ? "/teacher/notes" : "/app/academics";
  if (lowerPath.includes("studyplan")) return "/app/planner";
  if (lowerPath.includes("arcade") || lowerPath.includes("games")) return "/app/arcade";
  if (lowerPath.includes("studentfees")) return "/app/campus?tab=fees";
  if (lowerPath.includes("results")) {
    return isAdmin ? "/school-admin/broadsheet" : isTeacher ? "/teacher/gradebook" : "/app/campus?tab=results";
  }
  if (lowerPath.includes("attendance")) {
    return isTeacher ? "/teacher/attendance" : "/app/campus?tab=attendance";
  }
  if (lowerPath.includes("courserep")) return isTeacher ? "/teacher/course-rep" : "/app/campus?tab=course-rep";
  if (lowerPath.includes("pqstudy")) {
    // "Find a paper online" results (and other personal past-question links).
    const base = isAdmin
      ? "/school-admin/past-papers"
      : isTeacher
        ? "/teacher/past-papers"
        : "/app/past-questions";
    return `${base}${querySuffix}`;
  }
  if (lowerPath.includes("departmentalpq")) return isTeacher ? "/teacher/departmental-pq" : "/app/past-questions";
  if (lowerPath.includes("sughub")) {
    return isAdmin ? "/school-admin/sug-hub" : isTeacher ? "/teacher/sug-hub" : "/app/campus?tab=sug";
  }
  if (lowerPath.includes("marketplace") || lowerPath.includes("elibrary")) {
    return isTeacher ? "/teacher/elibrary" : "/app/elibrary";
  }
  if (lowerPath.includes("referrals")) return "/app/referrals";
  if (lowerPath.includes("schooladmin/promotions")) {
    return isTeacher ? "/teacher/promotions" : "/school-admin/promotions";
  }
  if (lowerPath.includes("schooladmin")) return "/school-admin";
  if (lowerPath.includes("schoolfinance")) return "/school-finance";
  if (lowerPath.includes("teacher")) return "/teacher";
  if (lowerPath.includes("parent")) return "/parent";
  if (lowerPath.includes("profile")) return "/app/profile";

  // Legacy text inference fallback
  const haystack = `${obj.title || ""} ${obj.body || ""}`.toLowerCase();
  if (
    haystack.includes("new message from") ||
    haystack.includes("direct message") ||
    haystack.includes("sent you a message")
  ) {
    return `${commBase}?tab=DMS`;
  }
  if (haystack.includes("replied in #") || haystack.includes("channel") || haystack.includes("community")) {
    return commBase;
  }
  if (haystack.includes("olympiad") || haystack.includes("tournament")) return tourneyBase;
  if (haystack.includes("scholarship") || haystack.includes("opportunity") || haystack.includes("vacancy")) {
    return oppBase;
  }
  if (haystack.includes("result") || haystack.includes("report card")) {
    return upperRole === "PARENT"
      ? "/parent"
      : isAdmin
        ? "/school-admin/broadsheet"
        : "/app/campus?tab=results";
  }
  if (haystack.includes("handout") || haystack.includes("class note")) {
    return "/app/academics";
  }
  if (haystack.includes("fee") || haystack.includes("invoice") || haystack.includes("receipt")) {
    return upperRole === "SCHOOL_FINANCE"
      ? "/school-finance/transfers"
      : upperRole === "PARENT"
        ? "/parent"
        : "/app/campus?tab=fees";
  }

  return getRoleHomeRoute(role);
}
