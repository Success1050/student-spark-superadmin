export type InstitutionType = "UNIVERSITY" | "POLYTECHNIC" | "SECONDARY" | "OTHER";
export type InstitutionCategory = "ALL" | "TERTIARY" | "NON_TERTIARY";
export type AnalyticsRange = "30d" | "90d" | "12m";
export type OnboardingScope =
  | "ALL"
  | "TERTIARY"
  | "NON_TERTIARY"
  | "UNIVERSITY"
  | "POLYTECHNIC"
  | "SECONDARY"
  | "OTHER";
export type UsersGrowthScope = OnboardingScope | "INDEPENDENT";

export interface TopInstitutionRow {
  id: string;
  name: string;
  schoolCode: string;
  logoUrl?: string | null;
  institutionType: InstitutionType;
  tierName: string;
  isActive: boolean;
  studentsCount: number;
  teachersCount: number;
  totalUsers: number;
  avgGrade: number;
  avgCbt: number;
  attendanceRate: number;
  engagementRate: number;
  academicScore: number;
  ratingScore: number;
  joinedAt: string;
}

export interface SchoolsOnboardingSummary {
  total: number;
  active: number;
  suspended: number;
  newInRange: number;
  growthDeltaPercent: number;
}

export interface SchoolsOnboardingBucket {
  label: string;
  totalNew: number;
  cumulativeTotal: number;
  tertiaryNew: number;
  tertiaryCumulative: number;
  nonTertiaryNew: number;
  nonTertiaryCumulative: number;
  universityNew: number;
  universityCumulative: number;
  polytechnicNew: number;
  polytechnicCumulative: number;
  secondaryNew: number;
  secondaryCumulative: number;
  otherNew: number;
  otherCumulative: number;
  suspended: number;
}

export interface UsersGrowthSummary {
  total: number;
  newInRange: number;
  active30d: number;
  inactive30d: number;
  retentionRatePercent: number;
  growthDeltaPercent: number;
}

export interface UsersGrowthBucket {
  label: string;
  newUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  totalUsers: number;
}

export interface SchoolUsersGrowthResponse {
  success: boolean;
  range: AnalyticsRange;
  school: {
    id: string;
    name: string;
    schoolCode: string;
    institutionType: InstitutionType;
    logoUrl?: string | null;
  };
  summary: UsersGrowthSummary;
  series: UsersGrowthBucket[];
}

export interface SuperAdminUser {
  id: string;
  email: string;
  fullName: string;
  username: string;
  avatarUrl?: string | null;
  role: "SUPER_ADMIN";
  isSuperAdminActive: boolean;
  superAdminPermissionTier: "ROOT" | "OPERATIONS" | "FINANCE" | "CONTENT" | string;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface ModuleCatalogItem {
  key: string;
  label: string;
  description: string;
  category: "SHARED" | "TERTIARY_ONLY" | "NON_TERTIARY_ONLY";
}

export interface SubscriptionTier {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  institutionCategory: InstitutionCategory;
  isDefaultFree: boolean;
  monthlyPriceNaira: number;
  yearlyPriceNaira: number;
  maxStudentSeats: number;
  maxStaffSeats: number;
  trialDays: number;
  enabledModules: string[];
  isActive: boolean;
  /** FLAT = monthly / yearly price; PER_STUDENT_TERM = price per student per term. */
  pricingModel?: TierPricingModel;
  pricePerStudentPerTermNaira?: number;
  minBillableStudents?: number;
  _count?: { schools: number };
  createdAt?: string;
}

export type TierPricingModel = "FLAT" | "PER_STUDENT_TERM";

export type InstitutionBillingCycle = "free" | "monthly" | "yearly" | "termly";

/** GET /super-admin/subscriptions/tiers/:id/quote */
export interface TierQuote {
  pricingModel: TierPricingModel | string;
  students: number;
  billableStudents: number;
  terms: number;
  amountNaira: number;
  durationDays?: number;
  breakdown: string;
  pricePerStudentPerTermNaira?: number;
}

/** POST /super-admin/subscriptions/recommended-setup */
export interface RecommendedSetupResponse {
  success: boolean;
  dryRun: boolean;
  changes: string[];
}

export type CreditActionKey =
  | "note_upload"
  | "study_plan_generate"
  | "quiz_generate"
  | "pq_generate"
  | "past_question_upload"
  | "ai_tutor"
  | "game_play"
  | "game_hint"
  | "group_host"
  | "group_join"
  | PremiumStudyFeatureKey;

/** Premium study features: personal plan or Spark Credits only, never school plans. */
export type PremiumStudyFeatureKey =
  | "exam_practice"
  | "timed_exam"
  | "spark_drill"
  | "topic_fix"
  | "ask_note"
  | "study_pack"
  | "model_answer"
  | "pq_scan"
  | "smart_reschedule"
  | "pq_find"
  | "focus_check"
  | "smart_plan";

/** Daily uses per tier. -1 = unlimited. */
export interface PremiumStudyRule {
  freeDaily: number;
  premiumDaily: number;
  proDaily: number;
}

/** GET/PUT /super-admin/premium-study/rules */
export interface PremiumStudyRulesResponse {
  success?: boolean;
  rules: Record<string, PremiumStudyRule>;
  features: { key: PremiumStudyFeatureKey; label: string }[];
  note?: string;
}

export interface CreditPack {
  id: string;
  credits: number;
  priceNaira: number;
  label: string;
  badge?: string | null;
}

export interface CreditSettings {
  enabled: boolean;
  packs: CreditPack[];
  costs: Record<CreditActionKey, number>;
  actions: { key: CreditActionKey; label: string }[];
}

export interface CreditPurchaseRow {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  credits: number;
  amountKobo: number;
  amountNaira: number;
  packId: string | null;
  reference: string | null;
  note: string | null;
  createdAt: string;
}

export interface CreditSummary {
  purchases: number;
  revenueNaira: number;
  creditsSold: number;
  creditsSpent: number;
  creditsOutstanding: number;
  spentByAction: { action: string; label: string; credits: number }[];
  recentPurchases?: CreditPurchaseRow[];
}

export type IndependentFeatureKey =
  | "AI_STUDY_TOOLS"
  | "STUDY_PLANNER"
  | "PQ_PREDICTOR"
  | "VISION_OCR"
  | "STUDY_COMMUNITIES"
  | "ELIBRARY_MARKETPLACE"
  | "GAMES_ARCADE"
  | "INTER_SCHOOL_OLYMPIADS";

export interface IndependentFeatureMeta {
  key: IndependentFeatureKey;
  label: string;
  description: string;
}

export interface IndependentPlan {
  id: string;
  code: "free" | "premium" | "pro" | string;
  name: string;
  description?: string | null;
  price: number;
  yearlyPriceNaira: number;
  isDefaultFree: boolean;
  isActive: boolean;
  enabledModules: string[];
  dailyNoteLimit: number;
  dailyStudyPlanLimit: number;
  dailyQuizLimit: number;
  dailyPqLimit: number;
  dailyAiTutorLimit: number;
  featuresList: string[];
  subscribersCount: number;
}

export interface BillingEnforcementConfig {
  enforceInstitutionSubscriptions: boolean;
  enforceIndependentSubscriptions: boolean;
}

export interface IndependentEntitlementSnapshot {
  userId: string;
  planCode: string;
  planName: string;
  isFreeTier: boolean;
  billingCycle?: string | null;
  subscriptionStart?: string | null;
  subscriptionEnd?: string | null;
  isPlanExpired: boolean;
  billingEnforced: boolean;
  launchFreeMode: boolean;
  customFreeFeatures: string[];
  customFreeFeaturesExpiresAt?: string | null;
  enabledModules: string[];
  lockedModules: string[];
  dailyLimits: {
    noteUpload: number;
    studyPlan: number;
    quizGenerate: number;
    pqGenerate: number;
    aiTutor: number;
  };
}

export interface TopIndependentScholarRow {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  plan: string;
  xpPoints: number;
  streak: number;
  isSuspended: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

export interface IndependentStats {
  total: number;
  activeLast7d: number;
  activeLast30d: number;
  inactive30d: number;
  suspended: number;
  newInRange: number;
  paidCount: number;
  freeCount: number;
  estimatedMrrNaira: number;
  retentionRatePercent: number;
  growthDeltaPercent: number;
  planBreakdown: Array<{
    code: string;
    name: string;
    count: number;
    isFree: boolean;
    price?: number;
  }>;
}

export interface SchoolEntitlementSnapshot {
  schoolId: string;
  schoolName: string;
  institutionType: InstitutionType;
  isTertiary: boolean;
  isSuspended: boolean;
  suspensionReason: string | null;
  suspendedAt: string | null;
  subscriptionStatus: string;
  billingCycle: string;
  isPlanExpired: boolean;
  isFreeTier: boolean;
  billingEnforced?: boolean;
  launchFreeMode?: boolean;
  tierId: string | null;
  tierCode: string | null;
  tierName: string;
  maxSeats: number;
  subscriptionStart: string | null;
  subscriptionEnd: string | null;
  customFreeModules: string[];
  customFreeModulesExpiresAt: string | null;
  enabledModules: string[];
  lockedModules: string[];
}

export interface DashboardAnalyticsResponse {
  success: boolean;
  range: AnalyticsRange;
  kpis: {
    institutions: {
      total: number;
      active: number;
      suspended: number;
      tertiaryCount: number;
      nonTertiaryCount: number;
      paidInstitutionsCount: number;
      freeInstitutionsCount: number;
    };
    users: {
      total: number;
      students: number;
      teachers: number;
      schoolAdmins: number;
      schoolFinance: number;
      superAdmins: number;
      independentUsers: number;
      suspendedUsersCount?: number;
      activeLast7d: number;
      activeLast30d: number;
      inactive30d: number;
      growthDeltaPercent: number;
      retentionRatePercent: number;
    };
    independents?: IndependentStats;
    billingEnforcement?: BillingEnforcementConfig;
    financials: {
      estimatedMrrNaira: number;
      institutionMrrNaira?: number;
      independentMrrNaira?: number;
      subscriptionRevenueNaira: number;
      marketplaceGmvKobo: number;
      marketplaceCommissionKobo: number;
      marketplaceSalesCount: number;
      paystackConvenienceFeeKobo: number;
      pendingWithdrawalsKobo: number;
    };
    badges: {
      pendingOpportunities: number;
      pendingBooks: number;
      pendingWithdrawals: number;
      openWelfareTickets: number;
    };
  };
  growthAndDeclineSeries: Array<{
    label: string;
    newUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    newSchools: number;
    suspendedSchools: number;
  }>;
  schoolsOnboarding: {
    summaryByScope: Record<OnboardingScope, SchoolsOnboardingSummary>;
    series: SchoolsOnboardingBucket[];
  };
  usersGrowth: {
    summaryByScope: Record<UsersGrowthScope, UsersGrowthSummary>;
    seriesByScope: Record<UsersGrowthScope, UsersGrowthBucket[]>;
    schoolsList: Array<{
      id: string;
      name: string;
      schoolCode: string;
      logoUrl?: string | null;
      institutionType: InstitutionType;
      isTertiary: boolean;
      totalUsers: number;
    }>;
  };
  topInstitutions: TopInstitutionRow[];
  topTertiaryInstitutions: TopInstitutionRow[];
  topNonTertiaryInstitutions: TopInstitutionRow[];
  topIndependentScholars?: TopIndependentScholarRow[];
  distributions: {
    institutionsByType: Array<{ name: string; count: number }>;
    usersByRole: Array<{ role: string; label: string; count: number }>;
    planAdoption: Array<{
      name: string;
      count: number;
      isFree: boolean;
      institutionCategory?: InstitutionCategory;
    }>;
    independentPlanAdoption?: Array<{
      code: string;
      name: string;
      count: number;
      isFree: boolean;
      price?: number;
    }>;
  };
  recentActivity: AuditLogRow[];
}

export interface InstitutionSummary {
  id: string;
  name: string;
  slug: string;
  schoolCode: string;
  logoUrl?: string | null;
  institutionType: InstitutionType;
  primaryColor: string;
  secondaryColor: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  tierId?: string | null;
  tier?: {
    id: string;
    code: string;
    name: string;
    isDefaultFree: boolean;
    monthlyPriceNaira: number;
    yearlyPriceNaira: number;
    institutionCategory: InstitutionCategory;
  } | null;
  subscriptionStatus: string;
  billingCycle: string;
  maxSeats: number;
  subscriptionStart?: string | null;
  subscriptionEnd?: string | null;
  customFreeModules: string[];
  isActive: boolean;
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  ratingScore: number;
  createdAt: string;
  _count?: {
    users: number;
    studentProfiles: number;
    teacherProfiles: number;
    classes: number;
    departments: number;
  };
  entitlements?: SchoolEntitlementSnapshot | null;
}

export interface OnboardInstitutionPayload {
  name: string;
  institutionType: InstitutionType;
  schoolCode?: string;
  address?: string;
  contactEmail?: string;
  contactPhone?: string;
  primaryColor?: string;
  secondaryColor?: string;
  /** Hosted URL returned by POST /super-admin/uploads/image?kind=logo */
  logoUrl?: string;
  tierId?: string;
  billingCycle?: "free" | "monthly" | "yearly";
  subscriptionStart?: string;
  subscriptionEnd?: string;
  customFreeModules?: string[];
  initialSessionName?: string;
  initialTermName?: string;
  adminFullName: string;
  adminEmail: string;
  adminPassword?: string;
  /** Hosted URL returned by POST /super-admin/uploads/image?kind=avatar */
  adminAvatarUrl?: string;
  includeFinanceOfficer?: boolean;
  financeFullName?: string;
  financeEmail?: string;
  financePassword?: string;
}

export interface CredentialsHandoverPack {
  schoolName: string;
  schoolCode: string;
  slug?: string;
  institutionType?: string;
  masterSecretKey?: string | null;
  tierName?: string;
  admin: {
    id: string;
    fullName?: string | null;
    email: string;
    loginId: string;
    temporaryPassword?: string | null;
    role: string;
  };
  financeOfficer?: {
    id: string;
    fullName?: string | null;
    email?: string;
    loginId: string;
    temporaryPassword?: string | null;
    role: string;
  } | null;
  emailDispatched?: boolean;
}

export interface InstitutionDetailsResponse {
  success: boolean;
  school: InstitutionSummary & { masterSecretKey?: string | null };
  entitlements: SchoolEntitlementSnapshot | null;
  counts: {
    unitsCount: number;
    departmentsCount: number;
    classesCount: number;
    subjectsCount: number;
    teachersCount: number;
    studentsCount: number;
    adminsCount: number;
    marketplaceCount: number;
    vacanciesCount: number;
  };
  topStudents: Array<{
    profileId: string;
    userId: string;
    fullName: string;
    email: string;
    matricOrAdmissionNo: string;
    avatarUrl?: string | null;
    level?: string | null;
    cgpa: number;
    avgScore?: number | null;
    subjectsGraded: number;
    xpPoints: number;
    streak: number;
    department?: { name: string } | null;
    schoolClass?: { name: string } | null;
    lastLoginAt?: string | null;
  }>;
  adminsAndFinance: Array<{
    membershipId: string;
    userId: string;
    role: string;
    status: string;
    loginId?: string | null;
    fullName?: string | null;
    email: string;
    mustChangePassword: boolean;
    avatarUrl?: string | null;
    lastLoginAt?: string | null;
    createdAt: string;
  }>;
  staff: Array<{
    profileId: string;
    userId: string;
    fullName: string;
    email: string;
    staffId: string;
    avatarUrl?: string | null;
    title?: string | null;
    specialization?: string | null;
    department?: { name: string } | null;
    assignedClassesCount: number;
    assignedSubjectsCount: number;
    lastLoginAt?: string | null;
  }>;
  students: InstitutionDetailsResponse["topStudents"];
  subscriptionHistory: Array<{
    id: string;
    action: string;
    amountPaidNaira: number;
    startDate?: string | null;
    endDate?: string | null;
    notes?: string | null;
    createdAt: string;
    previousTier?: { name: string; code: string } | null;
    newTier?: { name: string; code: string } | null;
  }>;
  recentAuditLogs: AuditLogRow[];
}

export interface GlobalUserRow {
  id: string;
  email: string;
  fullName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  role: string;
  loginId?: string | null;
  schoolId?: string | null;
  plan: string;
  billingCycle?: string | null;
  subscriptionEnd?: string | null;
  customFreeFeatures?: string[];
  isSuspended?: boolean;
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  xpPoints: number;
  streak: number;
  lastLoginAt?: string | null;
  createdAt: string;
  school?: {
    id: string;
    name: string;
    schoolCode: string;
    institutionType: InstitutionType;
    isActive: boolean;
    logoUrl?: string | null;
  } | null;
  studentProfile?: {
    matricOrAdmissionNo?: string | null;
    level?: string | null;
    cgpa: number;
    department?: { name: string } | null;
    schoolClass?: { name: string } | null;
  } | null;
  teacherProfile?: {
    staffId?: string | null;
    title?: string | null;
    department?: { name: string } | null;
  } | null;
  memberships?: Array<{ status: string }>;
}

export interface UserFullDetailsResponse {
  success: boolean;
  user: any;
  independentEntitlements?: IndependentEntitlementSnapshot | null;
  metrics: {
    notesCount: number;
    quizzesCount: number;
    cbtSubmissionsCount: number;
    gradesCount: number;
    avgGradeScore: number | null;
    attendanceTotal: number;
    attendanceRate: number | null;
    communitiesCount: number;
    referralsCount: number;
  };
  grades: Array<{
    id: string;
    totalScore: number;
    letterGrade: string;
    subject?: { name: string; courseCode: string };
    term?: { name: string };
  }>;
  usageRows: Array<{
    id: string;
    actionType: string;
    actionDate: string;
    count: number;
  }>;
  recentAuditLogs: AuditLogRow[];
}

export interface RevenueLedgerResponse {
  success: boolean;
  range: string;
  summary: {
    totalPlatformRevenueKobo: number;
    subscriptionRevenueKobo: number;
    institutionSubscriptionRevenueKobo?: number;
    personalSubscriptionRevenueKobo?: number;
    sparkCreditsRevenueKobo?: number;
    sparkCreditsPurchaseCount?: number;
    marketplaceGmvKobo: number;
    marketplacePlatformRevenueKobo: number;
    platformDirectBookRevenueKobo: number;
    paystackConvenienceFeeKobo: number;
  };
  chartSeries: Array<{
    label: string;
    subscriptionsNaira: number;
    sparkCreditsNaira?: number;
    marketplaceNaira: number;
    convenienceFeesNaira: number;
  }>;
  recentTransactions: Array<{
    id: string;
    stream: string;
    title: string;
    reference: string;
    amountKobo: number;
    date: string;
  }>;
}

export interface WithdrawalRow {
  id: string;
  userId: string;
  amountKobo: number;
  status: "PENDING" | "APPROVED" | "PAID" | "REJECTED";
  bankDetailsJson: {
    bankName?: string;
    bankCode?: string;
    accountNumber?: string;
    accountName?: string;
  };
  paystackRecipientCode?: string | null;
  paystackTransferCode?: string | null;
  paystackTransferRef?: string | null;
  paystackTransferStatus?: string | null;
  rejectionReason?: string | null;
  processedAt?: string | null;
  createdAt: string;
  user: {
    id: string;
    fullName?: string | null;
    email: string;
    role: string;
    avatarUrl?: string | null;
    school?: { id: string; name: string; schoolCode: string; logoUrl?: string | null } | null;
  };
  wallet?: {
    availableBalanceKobo: number;
    pendingBalanceKobo: number;
    totalWithdrawnKobo: number;
    paystackRecipientCode?: string | null;
  };
}

export interface MarketplaceBookRow {
  id: string;
  title: string;
  description: string;
  authorName?: string | null;
  courseCode: string;
  institutionType: InstitutionType;
  visibilityScope: string;
  facultyName?: string | null;
  departmentName?: string | null;
  levelName?: string | null;
  priceKobo: number;
  isFree: boolean;
  coverUrl?: string | null;
  encryptedFileUrl: string;
  pageCount: number;
  format?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REMOVED";
  isPlatformOwned: boolean;
  isAiFetched: boolean;
  sourceProvider?: string | null;
  originalSourceUrl?: string | null;
  licenseType?: string | null;
  aiQualityScore?: number | null;
  aiReviewNotes?: string | null;
  moderationReason?: string | null;
  salesCount: number;
  downloadCount: number;
  customPlatformCommissionPercent?: number | null;
  seller?: { id: string; fullName?: string | null; email: string; role: string; avatarUrl?: string | null } | null;
  school?: { id: string; name: string; schoolCode: string; logoUrl?: string | null } | null;
  createdAt: string;
}

export interface AuditLogRow {
  id: string;
  schoolId?: string | null;
  school?: { id: string; name: string; schoolCode: string; logoUrl?: string | null } | null;
  userId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  actor?: { id: string; fullName?: string | null; email: string; avatarUrl?: string | null } | null;
  user?: { id: string; fullName?: string | null; email: string; avatarUrl?: string | null } | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  amountKobo?: number | null;
  metadata?: any;
  diffJson?: any;
  ipAddress?: string | null;
  createdAt: string;
}

export interface OlympiadRow {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  subjectArea: string;
  status: string;
  targetInstitutionTypes: string[];
  allowIndependentLearners: boolean;
  maxParticipantsPerSchool: number;
  prizePoolText?: string | null;
  hostSchool?: { id: string; name: string; schoolCode: string; logoUrl?: string | null } | null;
  createdBy?: { id: string; fullName?: string | null; role: string; avatarUrl?: string | null } | null;
  _count?: { entries: number; questions: number; spectatorEvents: number };
  createdAt: string;
}

export interface WelfareTicketRow {
  id: string;
  category: string;
  title: string;
  description: string;
  status: string;
  resolutionNote?: string | null;
  school?: { id: string; name: string; schoolCode: string; logoUrl?: string | null } | null;
  reporter?: { id: string; fullName?: string | null; email: string; avatarUrl?: string | null } | null;
  createdAt: string;
}

export interface SystemHealthResponse {
  success: boolean;
  health: {
    status: string;
    dbLatencyMs: number;
    uptimeSeconds: number;
    memoryMb: { rss: number; heapUsed: number; heapTotal: number };
    activeAi: { provider: string; researchModel: string };
    integrations: {
      openaiConfigured: boolean;
      geminiConfigured: boolean;
      paystackConfigured: boolean;
      cloudinaryConfigured: boolean;
      smtpConfigured: boolean;
    };
    tableCounts: {
      schools: number;
      users: number;
      curatedOpportunities: number;
      marketplaceBooks: number;
    };
    recentAiRuns: AiResearchRunRow[];
  };
}

export interface CuratedOpportunityRow {
  id: string;
  category:
    | "SCHOLARSHIP"
    | "NEWS"
    | "JOB_VACANCY"
    | "ACADEMIC_EVENT"
    | "GRANT_HACKATHON";
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "ARCHIVED";
  title: string;
  summary: string;
  fullContent?: string | null;
  organizationName?: string | null;
  locationOrCountry?: string | null;
  benefitOrSalary?: string | null;
  eligibilitySummary?: string | null;
  tags: string[];
  applyUrl: string;
  sourceName?: string | null;
  sourceDomain?: string | null;
  imageUrl?: string | null;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  deadlineAt?: string | null;
  eventStartAt?: string | null;
  isPinned: boolean;
  isAiResearched: boolean;
  aiConfidenceScore: number;
  aiVerificationNotes?: string | null;
  targetScope:
    | "ALL"
    | "TERTIARY_ONLY"
    | "NON_TERTIARY_ONLY"
    | "INDEPENDENT_ONLY"
    | "SPECIFIC_SCHOOLS";
  targetSchoolIds: string[];
  rejectionReason?: string | null;
  viewsCount: number;
  applyClicksCount: number;
  publishedAt?: string | null;
  /** Set while the post waits in the schedule (status stays PENDING_REVIEW). */
  scheduledFor?: string | null;
  scheduledNotify?: boolean;
  createdAt: string;
}

export interface AiResearchRunRow {
  id: string;
  runType: string;
  categories: string[];
  customQuery?: string | null;
  sourcesScanned: number;
  itemsFound: number;
  itemsQueued: number;
  duplicatesSkipped: number;
  status: string;
  errorLog?: string | null;
  providerUsed?: string | null;
  modelUsed?: string | null;
  triggeredBy?: { id: string; fullName?: string | null; email: string; avatarUrl?: string | null } | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface AdminBroadcastRow {
  id: string;
  subject: string;
  body: string;
  priority: "NORMAL" | "IMPORTANT" | "URGENT";
  targetScope: string;
  targetSchoolIds: string[];
  targetRoles?: string[];
  newWithinDays?: number | null;
  openTarget?: string | null;
  recipientCount: number;
  deliveredChannels: string[];
  sender?: { id: string; fullName?: string | null; email: string; avatarUrl?: string | null } | null;
  createdAt: string;
}

export interface PlatformSettingsResponse {
  success: boolean;
  config: {
    id: string;
    marketplacePlatformPercent: number;
    studentReferralCommissionPercent: number;
    schoolReferralBountyPercent: number;
    schoolFeeTransactionFeePercent: number;
    minimumWithdrawalKobo: number;
    paystackConvenienceFeeKobo: number;
    aiProvider: "OPENAI" | "GEMINI";
    aiTutorModel: string;
    aiSummarizerModel: string;
    aiQuizModel: string;
    aiResearchModel: string;
    hasGeminiKeyOverride: boolean;
    hasEnvOpenAiKey: boolean;
    hasEnvGeminiKey: boolean;
    aiResearchSourcesJson: any[];
    aiBookSourcesJson: any[];
    aiResearchAutoEnabled: boolean;
    aiResearchIntervalHours: number;
    maintenanceMode: boolean;
    maintenanceMessage?: string | null;
    allowPublicSignups: boolean;
    requireSuperAdminOtp: boolean;
    enforceInstitutionSubscriptions?: boolean;
    enforceIndependentSubscriptions?: boolean;
    /** Free-plan students need a subscription for AI summaries of docs above the page threshold. */
    requireSubscriptionForLargeNotes?: boolean;
    /** Page count above which a document is "large" (1–5000, default 60). */
    largeNotePageThreshold?: number;
    /** Free-plan students need a subscription for scanned PDFs / photos that require OCR. */
    requireSubscriptionForOcr?: boolean;
    /** Per-game locks: { [gameKey]: { enabled, subscribersOnly, freeDailyPlays } }. Missing = open. */
    gameAccessJson?: Record<string, { enabled?: boolean; subscribersOnly?: boolean; freeDailyPlays?: number }> | null;
    /** Live group battles (Arcade). Daily limits: 0 = unlimited. */
    groupBattleEnabled?: boolean;
    /** Off (launch): everyone gets the standard limits. On: free-plan students get the free limits. */
    groupBattleTieToSubscription?: boolean;
    groupBattleMinPlayers?: number;
    groupBattleMaxPlayers?: number;
    groupBattleDailyHosts?: number;
    groupBattleDailyPlays?: number;
    groupBattleFreeCanHost?: boolean;
    groupBattleJoinRequiresSubscription?: boolean;
    groupBattleFreeMaxPlayers?: number;
    groupBattleFreeDailyHosts?: number;
    groupBattleFreeDailyPlays?: number;
  };
  supportedAiModels: {
    OPENAI: string[];
    GEMINI: string[];
  };
}

export interface SuperAdminOperatorRow {
  id: string;
  email: string;
  fullName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  isSuperAdminActive: boolean;
  superAdminPermissionTier?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Background admin jobs (onboarding, AI research) shown in the header indicator
// ---------------------------------------------------------------------------
export type AdminJobType = "ONBOARD_INSTITUTION" | "AI_RESEARCH";
export type AdminJobStatus = "RUNNING" | "DONE" | "FAILED";

export interface AdminJob {
  id: string;
  type: AdminJobType;
  title: string;
  status: AdminJobStatus;
  summary: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  viewedAt: string | null;
  /** True while one-time credentials are waiting to be viewed. */
  hasSecret: boolean;
}

export interface AdminJobsResponse {
  jobs: AdminJob[];
  running: number;
}

export interface AdminJobDetail extends Omit<AdminJob, "hasSecret"> {
  /** One-time payload (credentials handover for onboarding). Null once viewed. */
  secret: CredentialsHandoverPack | null;
  secretAlreadyViewed: boolean;
}

export interface EnqueuedAdminJob {
  jobId: string;
  status: AdminJobStatus;
  title: string;
}
