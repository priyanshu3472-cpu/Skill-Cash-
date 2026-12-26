import type { ReferralEventRecord } from '../services/educashRealtime';
import type {
  PurchaseOrderRecord,
  UserAccount,
  WithdrawalRecord,
} from './affiliateEngine';
import {
  COMMISSION_TIERS,
  evaluateUserProgression,
  getTierIndex,
} from './affiliateEngine';
import { normalizeReferralCode } from './referralAttribution';

export type TrendTimeframe = 'W' | 'M' | 'Y';

export interface RevenuePoint {
  label: string;
  amount: number;
}

export interface ReferralTreeNode {
  id: string;
  name: string;
  metaLabel?: string;
  orderId?: string;
  packName?: string;
  commissionAmount?: number;
  overrideType?: 'direct' | 'passive_t1';
  status?: 'Counted' | 'Pending';
  children?: ReferralTreeNode[];
}

export interface PromoResourceSlot {
  id: string;
  slotKey: string;
  category: 'promo_brochure' | 'promo_startup' | 'promo_banners' | 'promo_swipes';
  title: string;
  kind: 'pdf' | 'banners' | 'swipes';
}

export const PROMO_RESOURCE_SLOTS: PromoResourceSlot[] = [
  {
    id: 'slot-brochure',
    slotKey: 'promo_all_brochure',
    category: 'promo_brochure',
    title: 'Download All-in-One Course Brochure',
    kind: 'pdf',
  },
  {
    id: 'slot-startup',
    slotKey: 'promo_startup_overview',
    category: 'promo_startup',
    title: 'Download Startup Pack Overview',
    kind: 'pdf',
  },
  {
    id: 'slot-banners',
    slotKey: 'promo_social_banners',
    category: 'promo_banners',
    title: 'Social Media Graphics & Banners',
    kind: 'banners',
  },
  {
    id: 'slot-swipes',
    slotKey: 'promo_swipe_texts',
    category: 'promo_swipes',
    title: 'WhatsApp & LinkedIn Posts & Swipe Texts',
    kind: 'swipes',
  },
];

export interface AffiliateDashboardMetrics {
  directIncome: number; // Active Direct Referral Income
  passiveIncome: number; // Tier 1 Passive Override (5%) Income
  totalEarnings: number; // directIncome + passiveIncome
  availableBalance: number; // totalEarnings - completedPayout - pendingPayout
  pendingPayout: number; // Sum of Processing withdrawals
  completedPayout: number; // Sum of Completed withdrawals
  thisMonthEarnings: number;
  lastPayout: number;
  totalReferrals: number;
  activeReferrals: number;
  pendingReferrals: number;
  withdrawalUnlocked: boolean;
  referralsForUnlockCount: number; // 0..2
  levelNumber: number;
  levelTitle: string;
  progressPercent: number;
  referralsNeededForNext: number;
  currentCommissionPercent: number;
  nextCommissionPercent: number;
  nextLevelLabel: string;
  affiliateHandle: string;
}

/**
 * Pure real-time computation strictly from the logged-in user, their live attributed orders,
 * referral events (direct + 5% Tier-1 passive overrides), and payout history.
 * Contains ZERO hardcoded/dummy amounts.
 */
export function computeAffiliateDashboardMetrics(
  user: UserAccount,
  orders: PurchaseOrderRecord[],
  referrals: ReferralEventRecord[] = [],
  withdrawals: WithdrawalRecord[] = [],
  nowDate: Date = new Date(),
): AffiliateDashboardMetrics {
  const directOrders = orders.filter(
    (o) => !o.isDirectFounderSale && o.referredBy === user.userId,
  );
  const passiveOrders = orders.filter(
    (o) => !o.isDirectFounderSale && o.passiveReferrerUid === user.userId,
  );

  const directReferrals = referrals.filter(
    (r) => r.referrerUid === user.userId && r.overrideType !== 'passive_t1',
  );
  const passiveReferrals = referrals.filter(
    (r) => r.referrerUid === user.userId && r.overrideType === 'passive_t1',
  );

  const countedDirectRefCount = directReferrals.filter((r) => r.status === 'Counted').length;
  const pendingRefCount = referrals.filter(
    (r) => r.referrerUid === user.userId && r.status === 'Pending',
  ).length;

  const directFromOrders = directOrders.reduce((sum, o) => sum + o.affiliateCommission, 0);
  const directFromRefs = directReferrals
    .filter((r) => r.status === 'Counted')
    .reduce((sum, r) => sum + r.commissionAmount, 0);
  const directIncome = Math.max(directFromOrders, directFromRefs);

  const passiveFromOrders = passiveOrders.reduce(
    (sum, o) => sum + (o.passiveOverrideCommission ?? 0),
    0,
  );
  const passiveFromRefs = passiveReferrals
    .filter((r) => r.status === 'Counted')
    .reduce((sum, r) => sum + r.commissionAmount, 0);
  const passiveIncome = Math.max(passiveFromOrders, passiveFromRefs);

  const totalEarnings = directIncome + passiveIncome;

  const userWithdrawals = withdrawals.filter((w) => w.userId === user.userId);
  const pendingPayout = userWithdrawals
    .filter((w) => w.status === 'Processing')
    .reduce((sum, w) => sum + Math.floor(w.amount), 0);
  const completedPayout = userWithdrawals
    .filter((w) => w.status === 'Completed')
    .reduce((sum, w) => sum + Math.floor(w.amount), 0);
  const availableBalance = Math.max(0, totalEarnings - completedPayout - pendingPayout);

  const currentYear = nowDate.getUTCFullYear();
  const currentMonth = nowDate.getUTCMonth();

  const thisMonthDirect = directOrders
    .filter((o) => {
      const d = new Date(o.createdAt);
      return d.getUTCFullYear() === currentYear && d.getUTCMonth() === currentMonth;
    })
    .reduce((sum, o) => sum + o.affiliateCommission, 0);

  const thisMonthPassive = passiveOrders
    .filter((o) => {
      const d = new Date(o.createdAt);
      return d.getUTCFullYear() === currentYear && d.getUTCMonth() === currentMonth;
    })
    .reduce((sum, o) => sum + (o.passiveOverrideCommission ?? 0), 0);

  const thisMonthEarnings = thisMonthDirect + thisMonthPassive;

  const sortedWithdrawals = [...userWithdrawals]
    .filter((w) => w.status === 'Completed')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sortedOrders = [...directOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const lastPayout = sortedWithdrawals[0]?.amount ?? sortedOrders[0]?.affiliateCommission ?? 0;

  const effectiveTotalReferrals = Math.max(
    user.totalReferrals,
    directReferrals.length,
    directOrders.length,
  );
  const activeReferrals =
    directReferrals.length > 0 ? countedDirectRefCount : directOrders.length;

  const prog = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: effectiveTotalReferrals,
    previouslyUnlocked: user.withdrawalUnlocked,
  });

  const levelNumber = getTierIndex(prog.activeTier.id) + 1;
  const progressPercent =
    prog.nextTier && prog.stepRequirement > 0
      ? Math.min(100, Math.round((prog.referralsInCurrentStep / prog.stepRequirement) * 100))
      : 100;

  const nextLevelIdx = Math.min(COMMISSION_TIERS.length - 1, levelNumber);
  const nextLevelLabel = prog.nextTier
    ? `Level ${nextLevelIdx + 1}: ${prog.nextTier.name}`
    : 'Max Level (71% Active)';

  return {
    directIncome,
    passiveIncome,
    totalEarnings,
    availableBalance,
    pendingPayout,
    completedPayout,
    thisMonthEarnings,
    lastPayout,
    totalReferrals: effectiveTotalReferrals,
    activeReferrals,
    pendingReferrals: pendingRefCount,
    withdrawalUnlocked: prog.withdrawalUnlocked,
    referralsForUnlockCount: prog.referralsForUnlockCount,
    levelNumber,
    levelTitle: prog.activeTier.shortName,
    progressPercent,
    referralsNeededForNext: prog.referralsNeededForNextTier,
    currentCommissionPercent: prog.activeTier.commissionPercent,
    nextCommissionPercent: prog.nextTier
      ? prog.nextTier.commissionPercent
      : prog.activeTier.commissionPercent,
    nextLevelLabel,
    affiliateHandle: normalizeReferralCode(user.referralCode),
  };
}

/**
 * Builds live direct vs passive revenue points strictly from real attributed orders.
 */
export function buildRevenueTrendSeries(
  orders: PurchaseOrderRecord[],
  userId: string,
  timeframe: TrendTimeframe,
  nowDate: Date = new Date(),
  mode: 'combined' | 'direct' | 'passive' = 'combined',
): RevenuePoint[] {
  const orderAmountForUser = (o: PurchaseOrderRecord): number => {
    if (o.isDirectFounderSale) return 0;
    const direct = o.referredBy === userId ? o.affiliateCommission : 0;
    const passive = o.passiveReferrerUid === userId ? (o.passiveOverrideCommission ?? 0) : 0;
    if (mode === 'direct') return direct;
    if (mode === 'passive') return passive;
    return direct + passive;
  };

  if (timeframe === 'W') {
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const points: RevenuePoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(nowDate);
      d.setUTCDate(nowDate.getUTCDate() - offset);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      const amount = orders
        .filter((o) => {
          const od = new Date(o.createdAt);
          return od.getUTCFullYear() === y && od.getUTCMonth() === m && od.getUTCDate() === day;
        })
        .reduce((sum, o) => sum + orderAmountForUser(o), 0);
      points.push({ label: dayLabels[d.getUTCDay()], amount });
    }
    return points;
  }

  if (timeframe === 'M') {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = nowDate.getUTCFullYear();
    return monthNames.map((label, idx) => {
      const amount = orders
        .filter((o) => {
          const od = new Date(o.createdAt);
          return od.getUTCFullYear() === currentYear && od.getUTCMonth() === idx;
        })
        .reduce((sum, o) => sum + orderAmountForUser(o), 0);
      return { label, amount };
    });
  }

  const currentYear = nowDate.getUTCFullYear();
  const years = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];
  return years.map((yr) => {
    const amount = orders
      .filter((o) => new Date(o.createdAt).getUTCFullYear() === yr)
      .reduce((sum, o) => sum + orderAmountForUser(o), 0);
    return { label: String(yr), amount };
  });
}

/**
 * Builds the logged-in user's live Referrals Tree from attributed Firestore referral records / orders.
 */
export function buildReferralTreeForUser(
  user: UserAccount,
  referrals: ReferralEventRecord[],
  orders: PurchaseOrderRecord[],
): ReferralTreeNode {
  const userDirectRefs = referrals.filter(
    (r) => r.referrerUid === user.userId && r.overrideType !== 'passive_t1',
  );
  const userPassiveRefs = referrals.filter(
    (r) => r.referrerUid === user.userId && r.overrideType === 'passive_t1',
  );

  const directOrders = orders.filter(
    (o) => !o.isDirectFounderSale && o.referredBy === user.userId,
  );

  const prog = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: Math.max(user.totalReferrals, userDirectRefs.length, directOrders.length),
    previouslyUnlocked: user.withdrawalUnlocked,
  });
  const levelNum = getTierIndex(prog.activeTier.id) + 1;

  let children: ReferralTreeNode[] = [];

  if (userDirectRefs.length > 0) {
    children = userDirectRefs.map((ref) => {
      const subNodes: ReferralTreeNode[] = userPassiveRefs
        .filter((p) => p.directSellerUid === ref.referredUid)
        .map((p) => ({
          id: p.id,
          name: p.referredName,
          orderId: p.orderId,
          packName: p.packageName,
          commissionAmount: p.commissionAmount,
          overrideType: 'passive_t1' as const,
          status: p.status,
        }));

      return {
        id: ref.id,
        name: ref.referredName,
        orderId: ref.orderId,
        packName: ref.packageName,
        commissionAmount: ref.commissionAmount,
        overrideType: 'direct' as const,
        status: ref.status,
        children: subNodes.length > 0 ? subNodes : undefined,
      };
    });
  } else {
    children = directOrders.map((ord) => {
      const passiveKids = orders
        .filter(
          (po) =>
            !po.isDirectFounderSale &&
            po.passiveReferrerUid === user.userId &&
            po.referredBy === ord.userId,
        )
        .map((po) => ({
          id: `${po.orderId}-t1`,
          name: po.buyerName,
          orderId: po.orderId,
          packName: po.packageName,
          commissionAmount: po.passiveOverrideCommission ?? 0,
          overrideType: 'passive_t1' as const,
          status: 'Counted' as const,
        }));

      return {
        id: ord.orderId,
        name: ord.buyerName,
        orderId: ord.orderId,
        packName: ord.packageName,
        commissionAmount: ord.affiliateCommission,
        overrideType: 'direct' as const,
        status: 'Counted' as const,
        children: passiveKids.length > 0 ? passiveKids : undefined,
      };
    });
  }

  return {
    id: `root-${user.userId}`,
    name: user.fullName,
    metaLabel: `Level ${levelNum} • ${children.length} Direct Referral${children.length === 1 ? '' : 's'}`,
    children,
  };
}

/**
 * Filters a hierarchical referral tree by name, order ID, pack name, or status while preserving matching parent branches.
 */
export function filterReferralTree(
  node: ReferralTreeNode,
  rawQuery: string,
): ReferralTreeNode | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return node;

  const selfMatches =
    node.name.toLowerCase().includes(q) ||
    (node.orderId?.toLowerCase().includes(q) ?? false) ||
    (node.packName?.toLowerCase().includes(q) ?? false) ||
    (node.status?.toLowerCase().includes(q) ?? false);

  const filteredChildren = (node.children ?? [])
    .map((child) => filterReferralTree(child, q))
    .filter((c): c is ReferralTreeNode => c !== null);

  if (selfMatches || filteredChildren.length > 0) {
    return {
      ...node,
      children: selfMatches && filteredChildren.length === 0 ? node.children : filteredChildren,
    };
  }
  return null;
}

/**
 * Computes normalized SVG coordinates and smooth cubic Bezier path for the revenue trend chart.
 */
export function buildChartGeometry(
  points: RevenuePoint[],
  width: number,
  height: number,
  padX = 28,
  padTop = 28,
  padBottom = 28,
): {
  coords: Array<{ x: number; y: number; label: string; amount: number }>;
  linePath: string;
  areaPath: string;
  peakIndex: number;
} {
  if (points.length === 0) {
    return { coords: [], linePath: '', areaPath: '', peakIndex: -1 };
  }

  const maxAmount = Math.max(...points.map((p) => p.amount), 1);
  const usableW = Math.max(10, width - padX * 2);
  const usableH = Math.max(10, height - padTop - padBottom);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * usableW;
    const hasPositive = points.some((pt) => pt.amount > 0);
    const ratio = hasPositive ? p.amount / maxAmount : 0;
    const y = padTop + usableH - ratio * usableH * 0.88;
    return { x, y, label: p.label, amount: p.amount };
  });

  let peakIndex = 0;
  for (let i = 1; i < coords.length; i++) {
    if (coords[i].amount > coords[peakIndex].amount) peakIndex = i;
  }

  let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const curr = coords[i];
    const next = coords[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    linePath += ` C ${midX} ${curr.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }

  const baseY = (height - padBottom + 6).toFixed(1);
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseY} L ${coords[0].x.toFixed(1)} ${baseY} Z`;

  return { coords, linePath, areaPath, peakIndex };
}
