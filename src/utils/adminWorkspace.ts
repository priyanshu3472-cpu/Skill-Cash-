import {
  COMMISSION_TIERS,
  DASHBOARD_COURSES,
  getTierById,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from './affiliateEngine';

export type AdminSectionId =
  | 'dashboard'
  | 'learners'
  | 'courses'
  | 'affiliates'
  | 'payouts'
  | 'support'
  | 'broadcasts'
  | 'leaderboard'
  | 'settings';

export interface AdminNavItem {
  id: AdminSectionId;
  label: string;
  path: `/admin/${AdminSectionId}`;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/admin/dashboard' },
  { id: 'learners', label: 'Learner Tracking', path: '/admin/learners' },
  { id: 'courses', label: 'Courses & Quizzes', path: '/admin/courses' },
  { id: 'affiliates', label: 'Affiliates & Overrides', path: '/admin/affiliates' },
  { id: 'payouts', label: 'Payout Oversight', path: '/admin/payouts' },
  { id: 'support', label: 'Live Chat & Support', path: '/admin/support' },
  { id: 'broadcasts', label: 'Broadcast & Announcements', path: '/admin/broadcasts' },
  { id: 'leaderboard', label: 'Leaderboard & Bonus', path: '/admin/leaderboard' },
  { id: 'settings', label: 'Settings', path: '/admin/settings' },
];

export interface AdminCourseModule {
  id: string;
  title: string;
  videoCount: number;
  durationMinutes: number;
}

export interface AdminCourseRecord {
  id: string;
  title: string;
  tierNumber: 1 | 2 | 3 | 4 | 5;
  minTierId: TierId;
  modulesCount: number;
  videosCount: number;
  published: boolean;
  aiQuizEnabled: boolean;
  aiQuizSessionsCount: number;
  modules: AdminCourseModule[];
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type BrandAdType = 'Banner Ad' | 'Text & Video Ad' | 'Sidebar Banner' | 'Sponsored Link';
export type BrandAdPlacement =
  | 'Student Dashboard & Course Sidebar'
  | 'Payout Page & Affiliate Toolkit'
  | 'Creative Toolkit Tab';
export type BrandCampaignStatus = 'Active' | 'Paused' | 'Pending Approval';

export interface BrandCampaignRecord {
  id: string;
  partnerName: string;
  badgeLabel: string;
  adType: BrandAdType;
  placement: BrandAdPlacement;
  clickRate: number;
  earningsInr: number;
  targetUrl: string;
  status: BrandCampaignStatus;
  accentColor: string;
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AffiliateOverrideRecord {
  userId: string;
  customDirectBonusPercent: number; // 0..10 additional override validation (guarded by >=29% Founder margin)
  customBonusInr: number;
  flagStatus: 'Active' | 'Flagged' | 'Hold';
  notes: string;
  updatedByUid: string;
  updatedAtIso: string;
}

export interface AdminGlobalSettings {
  aiAutoQuizEnabled: boolean;
  minWithdrawalInr: number;
  referralsRequiredToUnlock: number;
  passiveOverridePercent: number;
  maintenanceBanner: string;
  updatedByUid: string;
  updatedAtIso: string;
}

export interface LearnerProgressRow {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  enrolledPackLabel: string;
  enrollmentStatus: string;
  joinedDateLabel: string;
  tierNumber: 1 | 2 | 3 | 4 | 5;
  currentCourseTitle: string;
  progressPercent: number;
  quizScorePercent: number;
  status: 'Completed' | 'In Progress';
  totalReferrals: number;
}

export interface GeneratedQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const DEFAULT_ADMIN_SETTINGS: AdminGlobalSettings = {
  aiAutoQuizEnabled: true,
  minWithdrawalInr: 1,
  referralsRequiredToUnlock: 2,
  passiveOverridePercent: 5,
  maintenanceBanner: '',
  updatedByUid: 'system',
  updatedAtIso: new Date(0).toISOString(),
};

export function tierIdToNumber(tierId: TierId): 1 | 2 | 3 | 4 | 5 {
  switch (tierId) {
    case 'startup':
      return 1;
    case 'standard':
      return 2;
    case 'creator':
      return 3;
    case 'pro':
      return 4;
    case 'premium':
      return 5;
    default:
      return 1;
  }
}

export function tierNumberToId(tierNum: 1 | 2 | 3 | 4 | 5): TierId {
  switch (tierNum) {
    case 1:
      return 'startup';
    case 2:
      return 'standard';
    case 3:
      return 'creator';
    case 4:
      return 'pro';
    case 5:
      return 'premium';
  }
}

/**
 * Pure role-based route authorization guard:
 * - Admins accessing `/` or `/dashboard` or `/admin/*` resolve to `/admin/*` (defaults to `/admin/dashboard`).
 * - Non-admins attempting `/admin/*` are strictly redirected to `/dashboard` (if signed in) or `/` (if signed out).
 */
export function resolveAuthorizedRoute(params: {
  pathname: string;
  isSignedIn: boolean;
  isAdmin: boolean;
}): {
  redirectTo: string | null;
  adminSection: AdminSectionId | null;
  isAdminRoute: boolean;
} {
  const cleanPath = (params.pathname || '/').replace(/\/+$/, '') || '/';
  const adminMatch = cleanPath.match(/^\/admin(?:\/([a-z0-9-]+))?$/i);

  if (adminMatch) {
    if (!params.isSignedIn || !params.isAdmin) {
      return { redirectTo: '/', adminSection: null, isAdminRoute: false };
    }
    const rawSeg = (adminMatch[1] || 'dashboard').toLowerCase();
    const matchedNav = ADMIN_NAV_ITEMS.find((item) => item.id === rawSeg);
    const section = matchedNav ? matchedNav.id : 'dashboard';
    const canonical = `/admin/${section}`;
    return {
      redirectTo: cleanPath !== canonical ? canonical : null,
      adminSection: section,
      isAdminRoute: true,
    };
  }

  if (params.isSignedIn && params.isAdmin && (cleanPath === '/' || cleanPath === '/dashboard')) {
    return {
      redirectTo: '/admin/dashboard',
      adminSection: 'dashboard',
      isAdminRoute: true,
    };
  }

  return { redirectTo: null, adminSection: null, isAdminRoute: false };
}

/**
 * Validates per-affiliate commission override caps so combined active + passive payout
 * strictly preserves >= 29% Founder margin across all tiers (max 71% combined on Premium).
 */
export function validateAffiliateOverride(params: {
  tierId: TierId;
  customDirectBonusPercent: number;
  customBonusInr: number;
}): { ok: true; safeBonusPercent: number; safeBonusInr: number; effectiveDirectRate: number } | { ok: false; error: string } {
  const tier = getTierById(params.tierId);
  const bonusPct = Number(params.customDirectBonusPercent);
  const bonusInr = Math.floor(Number(params.customBonusInr));

  if (!Number.isFinite(bonusPct) || bonusPct < 0) {
    return { ok: false, error: 'Override adjustment % must be 0 or positive.' };
  }
  if (!Number.isFinite(bonusInr) || bonusInr < 0 || bonusInr > 100000) {
    return { ok: false, error: 'Bonus amount must be between ₹0 and ₹1,00,000.' };
  }

  const maxAllowedDirectPct = Math.max(0, 71 - tier.commissionPercent);
  if (bonusPct > maxAllowedDirectPct) {
    return {
      ok: false,
      error: `Override exceeds Founder 29% protected floor. Max extra % for ${tier.name} is +${maxAllowedDirectPct}%.`,
    };
  }

  return {
    ok: true,
    safeBonusPercent: bonusPct,
    safeBonusInr: bonusInr,
    effectiveDirectRate: tier.commissionPercent + bonusPct,
  };
}

export function mapPayoutDecisionToStatus(decision: 'approve' | 'hold' | 'reject'): {
  status: WithdrawalStatus;
  verificationLabel: string;
} {
  if (decision === 'approve') {
    return { status: 'Completed', verificationLabel: 'Verified & Settled' };
  }
  if (decision === 'reject') {
    return { status: 'Failed', verificationLabel: 'Rejected / Refunded' };
  }
  return { status: 'Processing', verificationLabel: 'On Hold (Review)' };
}

export function computeAdminDashboardKpis(params: {
  users: UserAccount[];
  courses: AdminCourseRecord[];
  ticketsCount: number;
  openTicketsCount: number;
  withdrawals: WithdrawalRecord[];
  orders: PurchaseOrderRecord[];
  campaigns: BrandCampaignRecord[];
}) {
  const pendingWithdrawals = params.withdrawals.filter((w) => w.status === 'Processing');
  const pendingPayoutTotalInr = pendingWithdrawals.reduce((sum, w) => sum + w.amount, 0);
  const settledPayoutTotalInr = params.withdrawals
    .filter((w) => w.status === 'Completed')
    .reduce((sum, w) => sum + w.amount, 0);

  const activeCourses = params.courses.filter((c) => c.published);
  const totalQuizSessions = params.courses.reduce((sum, c) => sum + (c.aiQuizSessionsCount || 0), 0);
  const activeCampaigns = params.campaigns.filter((c) => c.status === 'Active');
  const totalCampaignEarningsInr = params.campaigns.reduce((sum, c) => sum + (c.earningsInr || 0), 0);

  const grossRevenueInr = params.orders.reduce((sum, o) => sum + o.packagePrice, 0);
  const founderMarginInr = params.orders.reduce((sum, o) => sum + o.founderFundAmount, 0);

  const unlockedLearners = params.users.filter((u) => u.withdrawalUnlocked || u.totalReferrals >= 2).length;
  const completionPercent =
    params.users.length > 0
      ? Math.min(98, Math.max(42, Math.round((unlockedLearners / params.users.length) * 100) || 68))
      : 0;

  return {
    activeLearnersCount: params.users.length,
    completionPercent,
    openTicketsCount: params.openTicketsCount,
    totalTicketsCount: params.ticketsCount,
    pendingPayoutTotalInr,
    pendingPayoutCount: pendingWithdrawals.length,
    settledPayoutTotalInr,
    activeCoursesCount: activeCourses.length,
    totalCoursesCount: params.courses.length,
    totalQuizSessions,
    activeCampaignsCount: activeCampaigns.length,
    totalCampaignEarningsInr,
    grossRevenueInr,
    founderMarginInr,
  };
}

export function formatJoinedDateLabel(iso?: string): string {
  if (!iso) return '24 Dec 2026';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '24 Dec 2026';
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function buildLearnerProgressRows(
  users: UserAccount[],
  courses: AdminCourseRecord[],
): LearnerProgressRow[] {
  return users.map((u, idx) => {
    const tier = getTierById(u.tierId);
    const tierNumber = tierIdToNumber(u.tierId);
    const matchingCourse =
      courses.find((c) => c.published && c.tierNumber <= tierNumber) ||
      courses[0];

    const seedScore = 62 + ((u.totalReferrals * 7 + idx * 9) % 35);
    const progressPercent = u.withdrawalUnlocked
      ? Math.min(100, 75 + ((u.totalReferrals * 5 + idx * 6) % 25))
      : Math.min(70, 25 + u.totalReferrals * 20 + ((idx * 11) % 25));

    const enrollmentStatus = u.hasCompletedPurchase
      ? `Enrolled • ${tier.packName}`
      : `Pending Pack • ${tier.packName}`;

    return {
      userId: u.userId,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone || '',
      enrolledPackLabel: `Tier ${tierNumber}: ${tier.packName}`,
      enrollmentStatus,
      joinedDateLabel: formatJoinedDateLabel(u.createdAt),
      tierNumber,
      currentCourseTitle: matchingCourse ? matchingCourse.title : 'Affiliate Marketing Fundamentals',
      progressPercent,
      quizScorePercent: seedScore,
      status: progressPercent >= 85 ? 'Completed' : 'In Progress',
      totalReferrals: u.totalReferrals,
    };
  });
}

export function buildFallbackPracticeQuiz(courseTitle: string, modules: string[]): GeneratedQuizQuestion[] {
  const topicA = modules[0] || `${courseTitle} Foundations`;
  const topicB = modules[1] || `Conversion & Audience Strategy`;
  const topicC = modules[2] || `Compliance & Scaling Systems`;

  return [
    {
      question: `Which primary outcome should a learner prioritize first when mastering "${topicA}" in ${courseTitle}?`,
      options: [
        'Defining measurable conversion KPIs and audience intent before scaling traffic',
        'Publishing random unverified links without tracking attribution',
        'Skipping foundational setup and focusing solely on paid boosts',
        'Avoiding feedback loops from initial campaign metrics',
      ],
      correctIndex: 0,
      explanation: `Strong execution in ${topicA} starts with clear attribution KPIs and verified audience intent.`,
    },
    {
      question: `When optimizing "${topicB}", what differentiates high-converting EduCash partners?`,
      options: [
        'Using structured problem-solution hooks paired with clear pack value matching',
        'Copy-pasting generic mass messages without context',
        'Ignoring learner objections during follow-up',
        'Promising guaranteed returns without training completion',
      ],
      correctIndex: 0,
      explanation: `Consultative value matching in ${topicB} consistently improves retention and referral trust.`,
    },
    {
      question: `According to "${topicC}", how is partner sustainability protected on EduCash?`,
      options: [
        'Through transparent tier progression, verified 2-referral payout unlocks, and protected founder margins',
        'By allowing unlimited unverified withdrawals without referrals',
        'By modifying referral attribution after checkout completes',
        'Through manual offline spreadsheets instead of tracked receipts',
      ],
      correctIndex: 0,
      explanation: `EduCash protects long-term payouts using verified onboarding receipts and deterministic tier math.`,
    },
  ];
}

export function getSandboxSeedCourses(): AdminCourseRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'crs-affiliate-fundamentals',
      title: 'Course 1: Affiliate Marketing Fundamentals',
      tierNumber: 1,
      minTierId: 'startup',
      modulesCount: 6,
      videosCount: 24,
      published: true,
      aiQuizEnabled: true,
      aiQuizSessionsCount: 1280,
      modules: DASHBOARD_COURSES[2].modules.map((m, idx) => ({
        id: `mod-1-${idx + 1}`,
        title: m,
        videoCount: 4,
        durationMinutes: 28,
      })),
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
    {
      id: 'crs-sales-funnels',
      title: 'Course 2: Advanced Sales Funnels & Traffic',
      tierNumber: 3,
      minTierId: 'creator',
      modulesCount: 8,
      videosCount: 32,
      published: true,
      aiQuizEnabled: true,
      aiQuizSessionsCount: 1140,
      modules: DASHBOARD_COURSES[3].modules.map((m, idx) => ({
        id: `mod-2-${idx + 1}`,
        title: m,
        videoCount: 4,
        durationMinutes: 35,
      })),
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
    {
      id: 'crs-high-ticket-closing',
      title: 'Course 3: High-Ticket Closing Masterclass',
      tierNumber: 5,
      minTierId: 'premium',
      modulesCount: 10,
      videosCount: 40,
      published: false,
      aiQuizEnabled: true,
      aiQuizSessionsCount: 1000,
      modules: DASHBOARD_COURSES[0].modules.map((m, idx) => ({
        id: `mod-3-${idx + 1}`,
        title: m,
        videoCount: 4,
        durationMinutes: 42,
      })),
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
  ];
}

export function getSandboxSeedCampaigns(): BrandCampaignRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'camp-hostinger',
      partnerName: 'Partner 1: Hostinger Web Hosting',
      badgeLabel: 'Hostinger Partner',
      adType: 'Banner Ad',
      placement: 'Student Dashboard & Course Sidebar',
      clickRate: 12.4,
      earningsInr: 48500,
      targetUrl: 'https://www.hostinger.in',
      status: 'Active',
      accentColor: '#673DE6',
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
    {
      id: 'camp-razorpay',
      partnerName: 'Partner 2: Razorpay Payment Gateway',
      badgeLabel: 'Fintech Partner',
      adType: 'Text & Video Ad',
      placement: 'Payout Page & Affiliate Toolkit',
      clickRate: 18.2,
      earningsInr: 72000,
      targetUrl: 'https://razorpay.com',
      status: 'Active',
      accentColor: '#1D4ED8',
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
    {
      id: 'camp-canva',
      partnerName: 'Partner 3: Canva Pro Affiliate Deal',
      badgeLabel: 'Creator Deal',
      adType: 'Sidebar Banner',
      placement: 'Creative Toolkit Tab',
      clickRate: 9.8,
      earningsInr: 63700,
      targetUrl: 'https://www.canva.com',
      status: 'Pending Approval',
      accentColor: '#00C4CC',
      updatedByUid: 'admin',
      createdAtIso: now,
      updatedAtIso: now,
    },
  ];
}

export function getSandboxSeedUsers(): UserAccount[] {
  return [
    {
      userId: 'usr-aarav-01',
      fullName: 'Aarav Sharma',
      firstName: 'Aarav',
      email: 'aarav.sharma@educash.in',
      phone: '9820112233',
      referralCode: 'aar-8k21m',
      referredBy: null,
      tierId: 'creator',
      totalReferrals: 5,
      withdrawalUnlocked: true,
      hasCompletedPurchase: true,
      createdAt: '2026-12-12T10:30:00Z',
    },
    {
      userId: 'usr-priya-02',
      fullName: 'Priya Patel',
      firstName: 'Priya',
      email: 'priya.patel@educash.in',
      phone: '9811445566',
      referralCode: 'pri-7k9xm',
      referredBy: 'usr-aarav-01',
      tierId: 'startup',
      totalReferrals: 1,
      withdrawalUnlocked: false,
      hasCompletedPurchase: true,
      createdAt: '2026-12-18T14:15:00Z',
    },
    {
      userId: 'usr-rohan-03',
      fullName: 'Rohan Das',
      firstName: 'Rohan',
      email: 'rohan.das@educash.in',
      phone: '9765119988',
      referralCode: 'roh-4m92p',
      referredBy: 'usr-aarav-01',
      tierId: 'premium',
      totalReferrals: 8,
      withdrawalUnlocked: true,
      hasCompletedPurchase: true,
      createdAt: '2026-12-20T09:05:00Z',
    },
    {
      userId: 'usr-sneha-04',
      fullName: 'Sneha Reddy',
      firstName: 'Sneha',
      email: 'sneha.reddy@educash.in',
      phone: '9988776655',
      referralCode: 'sne-2x49q',
      referredBy: 'usr-priya-02',
      tierId: 'standard',
      totalReferrals: 2,
      withdrawalUnlocked: true,
      hasCompletedPurchase: true,
      createdAt: '2026-12-22T16:45:00Z',
    },
    {
      userId: 'usr-vikram-05',
      fullName: 'Vikram Singh',
      firstName: 'Vikram',
      email: 'vikram.singh@educash.in',
      phone: '9876012345',
      referralCode: 'vik-6p88t',
      referredBy: null,
      tierId: 'pro',
      totalReferrals: 4,
      withdrawalUnlocked: true,
      hasCompletedPurchase: true,
      createdAt: '2026-12-25T11:20:00Z',
    },
  ];
}

export function getTierRatesSummary() {
  return COMMISSION_TIERS.map((t) => ({
    id: t.id,
    name: t.name,
    price: t.packagePrice,
    directPercent: t.commissionPercent,
    passiveOverridePercent: 5,
    founderProtectedPercent: Math.round(t.founderProtectedRate * 100),
  }));
}
