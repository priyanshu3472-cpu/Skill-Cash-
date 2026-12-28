import React, { useState } from 'react';
import {
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Lock,
  LogOut,
  Play,
  ShieldCheck,
  Star,
  TrendingUp,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { LegalTermsModal } from '../LegalTermsModal';
import {
  COMMISSION_TIERS,
  evaluateUserProgression,
  formatWholeRupees,
  getTierById,
  isCourseUnlockedForTier,
  type DashboardCourse,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
} from '../../utils/affiliateEngine';
import { CourseLuxuryIcon } from './DashboardIcons';

/* -------------------------------------------------------------------------- */
/* All Courses Subview                                                         */
/* -------------------------------------------------------------------------- */
interface AllCoursesViewProps {
  courses: DashboardCourse[];
  activeTierId: TierId;
  selectedCourseId: string | null;
  onSelectCourse: (id: string) => void;
  onAdvanceCourse: (id: string) => void;
}

export const AllCoursesView: React.FC<AllCoursesViewProps> = ({
  courses,
  activeTierId,
  selectedCourseId,
  onSelectCourse,
  onAdvanceCourse,
}) => {
  const activeCourse =
    courses.find((c) => c.id === selectedCourseId) ?? courses[0];
  const isActiveUnlocked = isCourseUnlockedForTier(activeCourse, activeTierId);
  const requiredTier = getTierById(activeCourse.minTierId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          All 5 High-Income Courses
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Complete unlocked lessons to track progress, or level up via referrals to unlock flagship courses.
        </p>
      </div>

      {/* Active Course Player Card */}
      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/35 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-[#161A21] border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
              <CourseLuxuryIcon type={activeCourse.iconType} size="md" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A740D] dark:text-[#D4AF37]">
                {isActiveUnlocked
                  ? 'Unlocked Course Module'
                  : `Tier-Gated • Requires ${requiredTier.name} (${formatWholeRupees(requiredTier.packagePrice)})`}
              </span>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {activeCourse.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeCourse.certificateLabel} &bull; {activeCourse.durationHours} Hours &bull;{' '}
                <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                  {activeCourse.progressPercent}% Completed
                </span>
              </p>
            </div>
          </div>

          {isActiveUnlocked ? (
            <button
              type="button"
              onClick={() => onAdvanceCourse(activeCourse.id)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {activeCourse.progressPercent >= 100
                  ? 'Course Completed'
                  : 'Complete Next Lesson (+15%)'}
              </span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-[#171B22] border border-slate-200 dark:border-[#2A303C] text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Locked — Upgrade or Refer to Unlock</span>
            </span>
          )}
        </div>

        <div className="mt-4 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1E232B] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#2B8A88] transition-all duration-300"
            style={{ width: `${activeCourse.progressPercent}%` }}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activeCourse.modules.map((mod, idx) => {
            const done = isActiveUnlocked && activeCourse.progressPercent >= (idx + 1) * 25;
            return (
              <div
                key={mod}
                className="rounded-xl px-3.5 py-2.5 bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] flex items-center gap-2.5 text-xs"
              >
                {isActiveUnlocked ? (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      done ? 'text-[#D4AF37]' : 'text-slate-400 dark:text-slate-600'
                    }`}
                  />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                )}
                <span className="text-slate-800 dark:text-slate-200 font-medium">{mod}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* All 5 Courses Selection List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {courses.map((course) => {
          const isCurrent = course.id === activeCourse.id;
          const unlocked = isCourseUnlockedForTier(course, activeTierId);
          const minTier = getTierById(course.minTierId);
          return (
            <div
              key={course.id}
              className={`rounded-2xl bg-white dark:bg-[#111419] border p-4 flex flex-col justify-between transition-colors ${
                isCurrent
                  ? 'border-[#D4AF37]/60'
                  : 'border-slate-200 dark:border-[#1E232B]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-[#161A21] border border-slate-200 dark:border-[#2A303C] flex items-center justify-center">
                    <CourseLuxuryIcon type={course.iconType} size="sm" />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                    <span>{course.rating}</span>
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  {course.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {course.certificateLabel} &bull; {course.durationHours} Hours &bull;{' '}
                  {unlocked ? `${course.progressPercent}%` : `${minTier.shortName}+ Tier`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectCourse(course.id)}
                className="mt-4 w-full py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {!unlocked && <Lock className="w-3 h-3" />}
                <span>
                  {isCurrent ? 'Viewing Now' : unlocked ? 'Open Course' : `Preview (${minTier.shortName}+)`}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Affiliate Panel Subview (Referral Attribution + Direct-to-Founder Routing)  */
/* -------------------------------------------------------------------------- */
interface AffiliatePanelViewProps {
  user: UserAccount;
  orders: PurchaseOrderRecord[];
  onSimulatePurchase: (params: {
    buyerName: string;
    packId: TierId;
    referralCodeInput: string;
  }) => { ok: boolean; message: string };
}

export const AffiliatePanelView: React.FC<AffiliatePanelViewProps> = ({
  user,
  orders,
  onSimulatePurchase,
}) => {
  const [copied, setCopied] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [packId, setPackId] = useState<TierId>('standard');
  const [useReferral, setUseReferral] = useState<'referred' | 'direct'>('referred');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const progression = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: user.totalReferrals,
    previouslyUnlocked: user.withdrawalUnlocked,
  });

  const referralUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://educash.in'}/?ref=${user.referralCode}`;

  const totalAffiliateEarned = orders
    .filter((o) => o.referredBy === user.userId)
    .reduce((acc, o) => acc + o.affiliateCommission, 0);

  const totalFounderRouted = orders.reduce((acc, o) => acc + o.founderFundAmount, 0);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
    }
  };

  const handleTestPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSimulatePurchase({
      buyerName: buyerName.trim() || 'New Learner',
      packId,
      referralCodeInput: useReferral === 'referred' ? user.referralCode : '',
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setBuyerName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Affiliate Panel
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Share your referral link, track tier promotions, and inspect Direct-to-Founder order routing.
        </p>
      </div>

      {/* Top 3 Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/35 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Commission Tier
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            {progression.activeTier.name} ({progression.activeTier.commissionPercent}%)
          </p>
          <p className="mt-2 text-xs text-[#9A740D] dark:text-[#D4AF37]">
            {progression.nextTier
              ? `${progression.referralsNeededForNextTier} more referral(s) to unlock ${progression.nextTier.name} (${progression.nextTier.commissionPercent}%)`
              : 'Maximum 71% Premium commission active'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Your Affiliate Earnings
          </p>
          <p
            className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatWholeRupees(totalAffiliateEarned)}
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 text-xs">
            {progression.withdrawalUnlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="text-slate-700 dark:text-slate-300 font-medium">
                  Withdrawals Unlocked
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">
                  Complete 2 Startup referrals to unlock
                </span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Founder / Admin Fund Routed
          </p>
          <p
            className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatWholeRupees(totalFounderRouted)}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Includes 100% of non-referred Direct Organic sales
          </p>
        </div>
      </div>

      {/* Referral Link Card */}
      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Your Unique Referral Link &amp; Code ({user.referralCode})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 break-all">
              {referralUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Referral Link'}</span>
          </button>
        </div>
      </div>

      {/* Enrollment & Routing Verifier */}
      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Test Purchase Fund Routing (Cross-Tier &amp; Direct-to-Founder)
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Cross-tier referrals are enabled for all tiers (no tier lock): referred sales pay your active tier rate ({progression.activeTier.commissionPercent}%) rounded down to whole ₹, while direct organic sales route 100% to the Founder Fund.
        </p>

        <form onSubmit={handleTestPurchase} className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder="Buyer Name (e.g. Aarav)"
            aria-label="Buyer Name"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] text-xs text-slate-900 dark:text-white"
          />

          <select
            value={packId}
            onChange={(e) => setPackId(e.target.value as TierId)}
            aria-label="Select Package"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] text-xs text-slate-900 dark:text-white"
          >
            {COMMISSION_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {tier.packName} ({formatWholeRupees(tier.packagePrice)})
              </option>
            ))}
          </select>

          <select
            value={useReferral}
            onChange={(e) => setUseReferral(e.target.value as 'referred' | 'direct')}
            aria-label="Attribution Type"
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] text-xs text-slate-900 dark:text-white"
          >
            <option value="referred">With Referral ({user.referralCode})</option>
            <option value="direct">Without Referral (Direct Organic)</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs cursor-pointer"
          >
            Record Order
          </button>
        </form>

        {feedback && (
          <p
            role="status"
            className={`mt-3 text-xs font-medium ${
              feedback.ok ? 'text-[#9A740D] dark:text-[#D4AF37]' : 'text-rose-500'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>

      {/* Transaction Ledger */}
      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E232B]">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Transaction &amp; Fund Routing Ledger
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#0D1014] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#1E232B]">
              <tr>
                <th className="px-4 py-3 font-semibold">Order ID</th>
                <th className="px-4 py-3 font-semibold">Package</th>
                <th className="px-4 py-3 font-semibold">Price</th>
                <th className="px-4 py-3 font-semibold">Attribution</th>
                <th className="px-4 py-3 font-semibold">Affiliate</th>
                <th className="px-4 py-3 font-semibold">Founder Fund</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E232B]">
              {orders.map((order) => (
                <tr key={order.orderId} className="text-slate-800 dark:text-slate-200">
                  <td className="px-4 py-3 font-mono whitespace-nowrap">{order.orderId}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{order.packageName}</td>
                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                    {formatWholeRupees(order.packagePrice)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {order.isDirectFounderSale ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        Direct Organic (referredBy: null)
                      </span>
                    ) : (
                      <span className="text-[#9A740D] dark:text-[#D4AF37] font-medium">
                        Referred ({order.referredBy})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                    {formatWholeRupees(order.affiliateCommission)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums font-semibold whitespace-nowrap">
                    {formatWholeRupees(order.founderFundAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import type { ReferralEventRecord } from '../../services/educashRealtime';

/* -------------------------------------------------------------------------- */
/* Live Leaderboard Subview (Zero Dummy Fixtures)                              */
/* -------------------------------------------------------------------------- */
interface LeaderboardViewProps {
  user: UserAccount;
  orders: PurchaseOrderRecord[];
  referrals: ReferralEventRecord[];
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  user,
  orders,
  referrals,
}) => {
  const userEarnedFromRefs = referrals
    .filter((r) => r.referrerUid === user.userId && r.status === 'Counted')
    .reduce((sum, r) => sum + r.commissionAmount, 0);
  const userEarnedFromOrders = orders
    .filter((o) => !o.isDirectFounderSale && o.referredBy === user.userId)
    .reduce((sum, o) => sum + o.affiliateCommission, 0);
  const userEarned = Math.max(userEarnedFromRefs, userEarnedFromOrders);
  const userRefs = Math.max(
    user.totalReferrals,
    referrals.filter(
      (r) => r.referrerUid === user.userId && r.status === 'Counted' && r.overrideType !== 'passive_t1',
    ).length,
    orders.filter((o) => !o.isDirectFounderSale && o.referredBy === user.userId).length,
  );

  const prog = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: userRefs,
    previouslyUnlocked: user.withdrawalUnlocked,
  });

  const leaders = [
    {
      rank: 1,
      name: user.fullName,
      tier: `${prog.activeTier.name} (${prog.activeTier.commissionPercent}%)`,
      referrals: userRefs,
      earned: userEarned,
      isCurrentUser: true,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Leaderboard
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Live EduCash partner standings calculated from verified affiliate payouts.
        </p>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] divide-y divide-slate-200 dark:divide-[#1E232B]">
        {leaders.map((row) => (
          <div
            key={row.name}
            className={`px-4 sm:px-5 py-4 flex items-center justify-between gap-4 ${
              row.isCurrentUser ? 'bg-[#D4AF37]/[0.06]' : ''
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                  row.rank === 1
                    ? 'bg-[#D4AF37]/20 text-[#9A740D] dark:text-[#F3DC8B] border border-[#D4AF37]/40'
                    : 'bg-slate-100 dark:bg-[#171B22] text-slate-600 dark:text-slate-300'
                }`}
              >
                #{row.rank}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {row.name} {row.isCurrentUser ? '(You)' : ''}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {row.tier} &bull; {row.referrals} referral{row.referrals === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p
                className="text-sm sm:text-base font-bold text-[#9A740D] dark:text-[#D4AF37] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatWholeRupees(row.earned)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                <span>Verified</span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-[#D4AF37]/30 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
        Live leaderboard updates automatically as you and your referred partners earn verified commissions.
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Account Settings Subview                                                    */
/* -------------------------------------------------------------------------- */
interface AccountSettingsViewProps {
  user: UserAccount;
  isAdmin?: boolean;
  onBindReferralCode: (code: string) => { ok: boolean; message: string };
  onOpenCalculator?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenAdmin?: () => void;
  onLogout?: () => void;
}

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  user,
  isAdmin = false,
  onBindReferralCode,
  onOpenCalculator,
  onOpenLeaderboard,
  onOpenAdmin,
  onLogout,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);

  const handleBind = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onBindReferralCode(codeInput);
    setStatusMsg({ ok: res.ok, text: res.message });
    if (res.ok) setCodeInput('');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Account Settings
        </h1>
        <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Manage your EduCash profile, active tier, and permanent referral code.
        </p>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#111419] border border-slate-200 dark:border-[#1E232B] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div>
            <p className="text-slate-500 dark:text-slate-400">Full Name</p>
            <p className="mt-1 font-semibold text-slate-900 dark:text-white">{user.fullName}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Email</p>
            <p className="mt-1 font-semibold text-slate-900 dark:text-white">{user.email}</p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Mobile Number</p>
            <p className="mt-1 font-semibold text-slate-900 dark:text-white">
              {user.phone || 'Not added'}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Your Referral Code</p>
            <p className="mt-1 font-mono font-semibold text-[#9A740D] dark:text-[#D4AF37]">
              {user.referralCode}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-[#1E232B]">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
            <span>Referral Attribution Status</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {user.referredBy
              ? `Attributed to referrer: ${user.referredBy}`
              : 'Direct enrollment — no external referral code linked.'}
          </p>

          <form onSubmit={handleBind} className="mt-3 flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toLowerCase())}
              placeholder="Enter referral code (e.g. pri-7k9xm)"
              aria-label="Referral code"
              className="flex-1 px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] text-xs text-slate-900 dark:text-white font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#A8B8CC] hover:bg-[#B8C7DA] text-[#0B1016] font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              Apply Code
            </button>
          </form>

          {statusMsg && (
            <p className={`mt-2 text-xs ${statusMsg.ok ? 'text-[#D4AF37]' : 'text-rose-500'}`}>
              {statusMsg.text}
            </p>
          )}
        </div>
      </div>

      {/* Quick Access Actions (including Mobile Access to Admin Panel, Calculator, Leaderboard, Logout) */}
      {(onOpenCalculator || onOpenLeaderboard || (isAdmin && onOpenAdmin) || onLogout) && (
        <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-4 space-y-2.5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Account &amp; Partner Tools
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {onOpenCalculator && (
              <button
                type="button"
                onClick={onOpenCalculator}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-[#D4AF37]/35 text-xs font-semibold text-slate-900 dark:text-[#F3DC8B] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-[#D4AF37]" />
                <span>Income Calculator</span>
              </button>
            )}
            {onOpenLeaderboard && (
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-[#D4AF37]" />
                <span>Leaderboard</span>
              </button>
            )}
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-3.5 py-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-xs font-semibold text-[#8A6508] dark:text-[#F3DC8B] flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span>Admin Panel</span>
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setTermsOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#D4AF37]" />
              <span>Terms &amp; Conditions</span>
            </button>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] p-4 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
        <Users className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>
          Self-referrals ({user.referralCode}) and post-purchase referral edits are strictly blocked by EduCash attribution rules.
        </span>
      </div>

      <LegalTermsModal
        topic={termsOpen ? 'Terms & Conditions' : null}
        onClose={() => setTermsOpen(false)}
      />
    </div>
  );
};

