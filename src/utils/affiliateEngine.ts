export type TierId = 'startup' | 'standard' | 'creator' | 'pro' | 'premium';

export type PayoutMethod = 'UPI' | 'Bank Transfer';
export type WithdrawalStatus = 'Completed' | 'Processing' | 'Failed';

export interface WithdrawalRecord {
  id: string;
  userId: string;
  userName?: string;
  amount: number;
  method: PayoutMethod;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankHolderName?: string;
  destinationLabel: string;
  status: WithdrawalStatus;
  verificationStatus?: 'Verified' | 'Pending Verification' | 'Flagged' | 'On Hold';
  holdReason?: string;
  transactionId: string;
  createdAt: string;
}

export interface CommissionTier {
  id: TierId;
  name: string;
  shortName: string;
  packName: string;
  packagePrice: number;
  commissionRate: number; // 0.55 .. 0.71
  commissionPercent: number; // 55 .. 71
  perReferralAmount: number; // Math.floor(packagePrice * commissionRate)
  founderProtectedRate: number;
  founderProtectedAmount: number;
}

/**
 * Founder-Protected Whole-Rupee Commission Scale (55% -> 71%):
 * Direct Pool = Math.floor(packagePrice * commissionRate)
 * Founder Margin Protected = packagePrice - Direct Pool
 * Tier 1 Passive Override (5%) is deducted from the Direct Pool, NEVER from Founder Margin.
 */
export const COMMISSION_TIERS: CommissionTier[] = [
  {
    id: 'startup',
    name: 'Startup Tier',
    shortName: 'Startup',
    packName: 'Startup Pack',
    packagePrice: 499,
    commissionRate: 0.55,
    commissionPercent: 55,
    perReferralAmount: 274,
    founderProtectedRate: 0.45,
    founderProtectedAmount: 225,
  },
  {
    id: 'standard',
    name: 'Standard Tier',
    shortName: 'Standard',
    packName: 'Standard Pack',
    packagePrice: 2999,
    commissionRate: 0.59,
    commissionPercent: 59,
    perReferralAmount: 1769,
    founderProtectedRate: 0.41,
    founderProtectedAmount: 1230,
  },
  {
    id: 'creator',
    name: 'Creator Wave',
    shortName: 'Creator Wave',
    packName: 'Creator Wave',
    packagePrice: 5999,
    commissionRate: 0.63,
    commissionPercent: 63,
    perReferralAmount: 3779,
    founderProtectedRate: 0.37,
    founderProtectedAmount: 2220,
  },
  {
    id: 'pro',
    name: 'Pro Tier',
    shortName: 'Pro',
    packName: 'Pro Pack',
    packagePrice: 9999,
    commissionRate: 0.67,
    commissionPercent: 67,
    perReferralAmount: 6699,
    founderProtectedRate: 0.33,
    founderProtectedAmount: 3300,
  },
  {
    id: 'premium',
    name: 'Premium Tier',
    shortName: 'Premium',
    packName: 'Premium Pack',
    packagePrice: 19999,
    commissionRate: 0.71,
    commissionPercent: 71,
    perReferralAmount: 14199,
    founderProtectedRate: 0.29,
    founderProtectedAmount: 5800,
  },
];

export const PASSIVE_OVERRIDE_RATE = 0.05; // 5% Tier-1 Passive Override
export const REQUIRED_REFERRALS_FOR_WITHDRAWAL = 2;

export interface DashboardCourse {
  id: string;
  title: string;
  durationHours: number;
  rating: string;
  certificateLabel: string;
  iconType: 'megaphone' | 'ai' | 'figma' | 'handshake' | 'code';
  progressPercent: number;
  minTierId: TierId;
  modules: string[];
}

export const DASHBOARD_COURSES: DashboardCourse[] = [
  {
    id: 'sales-business',
    title: 'Sales & Business',
    durationHours: 3,
    rating: '4.9',
    certificateLabel: 'Verified Certificate',
    iconType: 'handshake',
    progressPercent: 0,
    minTierId: 'premium',
    modules: [
      'Business Fundamentals For Entrepreneurs (NPTEL IIT Bombay)',
      'Startup Masterclass Full Course in Hindi (Keshav Dimri)',
      'Marketing & Sales Full Course in Hindi (Marketing Fundas)',
      'Fundamentals of Marketing & Simplilearn Guide (Umar Tazkeer)',
    ],
  },
  {
    id: 'full-stack-web',
    title: 'Full Stack Web Development',
    durationHours: 8,
    rating: '4.9',
    certificateLabel: 'Verified Certificate',
    iconType: 'code',
    progressPercent: 0,
    minTierId: 'pro',
    modules: [
      'Sigma Web Development Course (CodeWithHarry)',
      'Complete Web Dev using MERN Stack (CodeHelp / Babbar)',
      'Web Development Full Course 2026 (Coder Army)',
      'Apna College Full Stack Web Development & Odin JS Path',
    ],
  },
  {
    id: 'digital-marketing',
    title: 'Digital Marketing & Meta Ads',
    durationHours: 4,
    rating: '4.8',
    certificateLabel: 'Verified Certificate',
    iconType: 'megaphone',
    progressPercent: 42,
    minTierId: 'startup',
    modules: [
      'Meta Ads Course 2026 — Beginner to Advanced (D2C Decoded)',
      'Learn Meta Ads in 25 Minutes (WsCube Tech)',
      'Meta Ads Full Course with AI 2026 (Marketing Fundas)',
      'LinkedIn Outreach, OLX Ads & Meta Blueprint Study Guide',
    ],
  },
  {
    id: 'ui-ux-figma',
    title: 'UI/UX Design & Figma',
    durationHours: 5,
    rating: '4.9',
    certificateLabel: 'Verified Certificate',
    iconType: 'figma',
    progressPercent: 0,
    minTierId: 'creator',
    modules: [
      'Complete UI/UX Design Course 2026 (Welldux)',
      'Figma UI/UX Designing Tool (College Wallah)',
      'UI/UX Design For Beginners with Projects (Ali Hassan)',
      'Master Figma in 15m (Website Learners) & Figma Learn 33 Chapters',
    ],
  },
  {
    id: 'ai-content',
    title: 'AI & Content Creation',
    durationHours: 7,
    rating: '4.7',
    certificateLabel: 'Verified Certificate',
    iconType: 'ai',
    progressPercent: 0,
    minTierId: 'standard',
    modules: [
      'Content Strategy & Scripting (Study Guide)',
      'Video Editing Workflows (Study Guide)',
      'AI Visuals & Thumbnails (Study Guide)',
      'Prompt Engineering Foundations (Study Guide)',
      'Advanced Prompt Systems & Workflows (Study Guide)',
    ],
  },
];

export interface UserAccount {
  userId: string;
  fullName: string;
  firstName: string;
  email: string;
  phone: string;
  referralCode: string;
  referredBy: string | null;
  tierId: TierId;
  totalReferrals: number;
  withdrawalUnlocked: boolean;
  hasCompletedPurchase: boolean;
  paidOrderId?: string;
  createdAt?: string;
}

export interface PurchaseOrderRecord {
  orderId: string;
  userId: string;
  buyerName: string;
  packageName: string;
  packagePrice: number;
  referredBy: string | null;
  passiveReferrerUid?: string | null;
  isDirectFounderSale: boolean;
  affiliateCommission: number; // Seller's net active commission (after 5% override if upline exists)
  passiveOverrideCommission: number; // 5% Tier-1 Passive Override to seller's immediate upline (0 if no upline)
  founderFundAmount: number; // Protected Founder margin (100% if non-referred, else price - directPool)
  referrerTierAtSale: string | null;
  paymentOrderId?: string;
  utrNumber?: string;
  paymentProvider?: 'FamGateway';
  paymentVerified?: boolean;
  createdAt: string;
}

export function getTierById(tierId: TierId): CommissionTier {
  return COMMISSION_TIERS.find((t) => t.id === tierId) ?? COMMISSION_TIERS[0];
}

export function getTierIndex(tierId: TierId): number {
  const idx = COMMISSION_TIERS.findIndex((t) => t.id === tierId);
  return idx >= 0 ? idx : 0;
}

/**
 * Tier Gap Protection: checks whether a course is unlocked for the user's active tier.
 */
export function isCourseUnlockedForTier(course: DashboardCourse, activeTierId: TierId): boolean {
  return getTierIndex(activeTierId) >= getTierIndex(course.minTierId);
}

/**
 * Selects the learner's primary default course based on their tier
 * (e.g. Startup -> Digital Marketing & Meta Ads, Standard -> AI & Content Creation).
 */
export function getDefaultCourseIdForTier(
  tierId: TierId,
  courses: DashboardCourse[] = DASHBOARD_COURSES,
): string {
  const exactMatch = courses.find((c) => c.minTierId === tierId);
  if (exactMatch) return exactMatch.id;
  const highestUnlocked = [...courses]
    .reverse()
    .find((c) => isCourseUnlockedForTier(c, tierId));
  return highestUnlocked?.id ?? courses[0]?.id ?? 'digital-marketing';
}

/**
 * Computes whole-rupee (zero decimals) commission for a pack at a given rate.
 */
export function calculatePerReferralRupees(packagePrice: number, commissionRate: number): number {
  return Math.floor(packagePrice * commissionRate);
}

/**
 * Income Calculator estimate strictly in whole rupees (zero decimals).
 * Supports both Direct Active Referral income and optional Tier-1 Team Passive Override (5%).
 */
export function calculateEstimatedEarnings(params: {
  tierId: TierId;
  packId: TierId;
  referralCount: number;
  passiveTeamSales?: number;
}): {
  perReferral: number;
  activeTotalEarnings: number;
  perPassiveOverride: number;
  passiveTotalEarnings: number;
  totalEarnings: number;
  tier: CommissionTier;
  pack: CommissionTier;
  safeCount: number;
  safePassiveCount: number;
} {
  const tier = getTierById(params.tierId);
  const pack = getTierById(params.packId);
  const safeCount = Math.max(1, Math.min(50, Math.floor(params.referralCount)));
  const safePassiveCount = Math.max(0, Math.min(100, Math.floor(params.passiveTeamSales ?? 0)));

  const perReferral = calculatePerReferralRupees(pack.packagePrice, tier.commissionRate);
  const activeTotalEarnings = perReferral * safeCount;
  const perPassiveOverride = calculatePerReferralRupees(pack.packagePrice, PASSIVE_OVERRIDE_RATE);
  const passiveTotalEarnings = perPassiveOverride * safePassiveCount;
  const totalEarnings = activeTotalEarnings + passiveTotalEarnings;

  return {
    perReferral,
    activeTotalEarnings,
    perPassiveOverride,
    passiveTotalEarnings,
    totalEarnings,
    tier,
    pack,
    safeCount,
    safePassiveCount,
  };
}

function getLevelUpStepCost(tierIndex: number): number {
  if (tierIndex < 2) return 2;
  if (tierIndex === 2) return 3;
  return 5;
}

/**
 * Applies EduCash level-up and strict 2-referral withdrawal unlock rules:
 * - Level 1 -> 2 (Startup -> Standard) and Level 2 -> 3 (Standard -> Creator Wave): 2 referrals per level-up.
 * - Level 3 -> 4 (Creator Wave -> Pro): 3 referrals.
 * - Level 4 -> 5 (Pro -> Premium): 5 referrals.
 * - Withdrawal Unlock Gate: strictly requires 2 direct referrals (`totalReferrals >= 2`) to unlock withdrawals;
 *   once unlocked, withdrawals remain permanently unlocked.
 */
export function evaluateUserProgression(params: {
  startingTierId: TierId;
  totalReferrals: number;
  previouslyUnlocked: boolean;
}): {
  activeTier: CommissionTier;
  withdrawalUnlocked: boolean;
  referralsForUnlockCount: number;
  referralsInCurrentStep: number;
  stepRequirement: number;
  referralsNeededForNextTier: number;
  nextTier: CommissionTier | null;
} {
  let activeIdx = getTierIndex(params.startingTierId);
  const safeTotal = Math.max(0, Math.floor(params.totalReferrals));
  let remaining = safeTotal;

  while (activeIdx < COMMISSION_TIERS.length - 1) {
    const stepCost = getLevelUpStepCost(activeIdx);
    if (remaining >= stepCost) {
      remaining -= stepCost;
      activeIdx += 1;
    } else {
      break;
    }
  }

  const activeTier = COMMISSION_TIERS[activeIdx];
  const nextTier = activeIdx < COMMISSION_TIERS.length - 1 ? COMMISSION_TIERS[activeIdx + 1] : null;
  const stepRequirement = nextTier ? getLevelUpStepCost(activeIdx) : 0;
  const referralsInCurrentStep = nextTier ? remaining : 0;
  const referralsNeededForNextTier = nextTier ? Math.max(0, stepRequirement - remaining) : 0;

  const withdrawalUnlocked =
    params.previouslyUnlocked || safeTotal >= REQUIRED_REFERRALS_FOR_WITHDRAWAL;

  return {
    activeTier,
    withdrawalUnlocked,
    referralsForUnlockCount: Math.min(REQUIRED_REFERRALS_FOR_WITHDRAWAL, safeTotal),
    referralsInCurrentStep,
    stepRequirement,
    referralsNeededForNextTier,
    nextTier,
  };
}

/**
 * Strict Referral Attribution validation:
 * - Blocks self-referrals (cannot enter own referral code)
 * - Blocks adding/changing a referral code after a purchase is completed
 * - Returns null when empty (Direct Organic User)
 */
export function resolveReferralAttribution(params: {
  inputCode: string;
  userOwnReferralCode: string;
  hasCompletedPurchase: boolean;
  existingReferredBy: string | null;
  knownReferrers: Record<string, { userId: string; name: string }>;
}): { ok: true; referredBy: string | null } | { ok: false; error: string } {
  if (params.hasCompletedPurchase) {
    return {
      ok: false,
      error: 'Referral attribution cannot be added or modified after a purchase is completed.',
    };
  }

  const trimmed = params.inputCode.trim().toUpperCase();
  if (!trimmed) {
    return { ok: true, referredBy: null };
  }

  if (trimmed === params.userOwnReferralCode.trim().toUpperCase()) {
    return {
      ok: false,
      error: 'Self-referrals are not allowed. You cannot use your own referral code.',
    };
  }

  const matched = params.knownReferrers[trimmed];
  if (!matched) {
    if (/^[A-Z0-9]{4,16}$/.test(trimmed)) {
      return { ok: true, referredBy: `USR-${trimmed}` };
    }
    return {
      ok: false,
      error: 'Enter a valid alphanumeric referral code (4–16 characters).',
    };
  }

  return { ok: true, referredBy: matched.userId };
}

/**
 * Fund Routing on every purchase (100% Money-Safe Whole ₹, Zero Leakage):
 * - Cross-tier referrals allowed for all tiers (no tier lock).
 * - CASE A (referredBy === null):
 *     100% goes to Founder / Admin Fund; affiliateCommission = 0; passiveOverrideCommission = 0.
 * - CASE B (referredBy !== null):
 *     directPool = Math.floor(packagePrice * activeReferrerTier.commissionRate)
 *     founderFundAmount = packagePrice - directPool   (Founder margin ALWAYS protected)
 *     If passiveReferrerUid !== null && passiveReferrerUid !== referredBy (Seller has an immediate Tier-1 upline):
 *       passiveOverrideCommission = Math.floor(packagePrice * 0.05)  (credited 1 level up ONLY)
 *       affiliateCommission = Math.max(0, directPool - passiveOverrideCommission) (deducted STRICTLY from directPool)
 *     Else:
 *       passiveOverrideCommission = 0
 *       affiliateCommission = directPool
 *     Invariant: founderFundAmount + affiliateCommission + passiveOverrideCommission === packagePrice
 */
export function routePurchaseFunds(params: {
  orderId: string;
  userId: string;
  buyerName: string;
  packId: TierId;
  referredBy: string | null;
  referrerTierId: TierId | null;
  passiveReferrerUid?: string | null;
  createdAt?: string;
}): PurchaseOrderRecord {
  const pack = getTierById(params.packId);
  const packagePrice = Math.floor(pack.packagePrice);
  const isDirectFounderSale = params.referredBy === null;

  if (isDirectFounderSale) {
    return {
      orderId: params.orderId,
      userId: params.userId,
      buyerName: params.buyerName,
      packageName: pack.packName,
      packagePrice,
      referredBy: null,
      passiveReferrerUid: null,
      isDirectFounderSale: true,
      affiliateCommission: 0,
      passiveOverrideCommission: 0,
      founderFundAmount: packagePrice,
      referrerTierAtSale: null,
      createdAt: params.createdAt ?? new Date().toISOString(),
    };
  }

  const activeReferrerTier = getTierById(params.referrerTierId ?? 'startup');
  const directPool = calculatePerReferralRupees(packagePrice, activeReferrerTier.commissionRate);
  const founderFundAmount = packagePrice - directPool;

  const validUplineUid =
    params.passiveReferrerUid &&
    params.passiveReferrerUid !== params.referredBy &&
    params.passiveReferrerUid !== params.userId
      ? params.passiveReferrerUid
      : null;

  const passiveOverrideCommission = validUplineUid
    ? Math.min(directPool, calculatePerReferralRupees(packagePrice, PASSIVE_OVERRIDE_RATE))
    : 0;
  const affiliateCommission = directPool - passiveOverrideCommission;

  return {
    orderId: params.orderId,
    userId: params.userId,
    buyerName: params.buyerName,
    packageName: pack.packName,
    packagePrice,
    referredBy: params.referredBy,
    passiveReferrerUid: validUplineUid,
    isDirectFounderSale: false,
    affiliateCommission,
    passiveOverrideCommission,
    founderFundAmount,
    referrerTierAtSale: activeReferrerTier.name,
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}

/**
 * Validates INR withdrawal inputs for UPI ID or Bank Transfer (IMPS/NEFT).
 * PayPal, USD ($), and Naira (₦) are never permitted.
 */
export function validateWithdrawalInput(params: {
  amount: number;
  availableBalance: number;
  withdrawalUnlocked: boolean;
  method: PayoutMethod;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankHolderName?: string;
}): { ok: true; wholeAmount: number; destinationLabel: string } | { ok: false; error: string } {
  if (!params.withdrawalUnlocked) {
    return {
      ok: false,
      error: 'Complete 2 direct referrals to unlock withdrawals.',
    };
  }

  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return { ok: false, error: 'Enter a valid withdrawal amount in ₹.' };
  }

  const wholeAmount = Math.floor(params.amount);
  if (wholeAmount < 1) {
    return { ok: false, error: 'Minimum withdrawal amount is ₹1.' };
  }

  if (wholeAmount > params.availableBalance) {
    return {
      ok: false,
      error: `Amount exceeds your available balance (${formatWholeRupees(params.availableBalance)}).`,
    };
  }

  if (params.method === 'UPI') {
    const cleanUpi = (params.upiId ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,64}@[a-z0-9]{2,32}$/.test(cleanUpi)) {
      return { ok: false, error: 'Enter a valid UPI ID (e.g. rahul@okicici).' };
    }
    return { ok: true, wholeAmount, destinationLabel: `UPI (${cleanUpi})` };
  }

  const cleanAcct = (params.bankAccountNumber ?? '').replace(/\s+/g, '');
  const cleanIfsc = (params.bankIfsc ?? '').trim().toUpperCase();
  const cleanHolder = (params.bankHolderName ?? '').trim();
  if (cleanHolder.length < 2) {
    return { ok: false, error: 'Enter the bank account holder name.' };
  }
  if (!/^\d{9,18}$/.test(cleanAcct)) {
    return { ok: false, error: 'Enter a valid 9–18 digit bank account number.' };
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
    return { ok: false, error: 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).' };
  }
  const maskedAcct = `••••${cleanAcct.slice(-4)}`;
  return {
    ok: true,
    wholeAmount,
    destinationLabel: `Bank IMPS/NEFT (${maskedAcct} • ${cleanIfsc})`,
  };
}

export function formatWholeRupees(amount: number): string {
  const whole = Math.floor(amount);
  return `₹${whole.toLocaleString('en-IN')}`;
}

export const KNOWN_REFERRERS: Record<string, { userId: string; name: string }> = {
  EDU2026: { userId: 'USR-ANANYA-01', name: 'Ananya Verma' },
  RAHUL65: { userId: 'USR-RAHUL-02', name: 'Rahul Sharma' },
  ARJUN80: { userId: 'USR-ARJUN-03', name: 'Arjun Mehta' },
};

export const INITIAL_DEMO_USER: UserAccount = {
  userId: 'USR-RAHUL-02',
  fullName: 'Rahul Sharma',
  firstName: 'Rahul',
  email: 'rahul@educash.in',
  phone: '9876543210',
  referralCode: 'RAHUL65',
  referredBy: 'USR-ANANYA-01',
  tierId: 'startup',
  totalReferrals: 2,
  withdrawalUnlocked: true,
  hasCompletedPurchase: true,
};

export const INITIAL_ORDER_LEDGER: PurchaseOrderRecord[] = [
  routePurchaseFunds({
    orderId: 'ORD-2026-1041',
    userId: 'USR-SNEHA-18',
    buyerName: 'Sneha Patel',
    packId: 'standard',
    referredBy: 'USR-RAHUL-02',
    referrerTierId: 'standard',
    passiveReferrerUid: 'USR-ANANYA-01',
    createdAt: '2026-12-24T14:20:00Z',
  }),
  routePurchaseFunds({
    orderId: 'ORD-2026-1042',
    userId: 'USR-KABIR-22',
    buyerName: 'Kabir Nair',
    packId: 'creator',
    referredBy: null,
    referrerTierId: null,
    createdAt: '2026-12-25T07:15:00Z',
  }),
  routePurchaseFunds({
    orderId: 'ORD-2026-1043',
    userId: 'USR-DEV-31',
    buyerName: 'Devansh Joshi',
    packId: 'pro',
    referredBy: 'USR-RAHUL-02',
    referrerTierId: 'standard',
    passiveReferrerUid: 'USR-ANANYA-01',
    createdAt: '2026-12-25T09:40:00Z',
  }),
];
