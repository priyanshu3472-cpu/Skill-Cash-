import React, { useState } from 'react';
import { Calculator, Sparkles, X, Zap } from 'lucide-react';
import {
  COMMISSION_TIERS,
  calculateEstimatedEarnings,
  formatWholeRupees,
  type TierId,
} from '../../utils/affiliateEngine';

interface IncomeCalculatorModalProps {
  isOpen: boolean;
  initialTierId: TierId;
  onClose: () => void;
}

export const IncomeCalculatorModal: React.FC<IncomeCalculatorModalProps> = ({
  isOpen,
  initialTierId,
  onClose,
}) => {
  const [selectedTierId, setSelectedTierId] = useState<TierId>(initialTierId);
  const [selectedPackId, setSelectedPackId] = useState<TierId>(initialTierId);
  const [referralCount, setReferralCount] = useState<number>(4);
  const [passiveTeamSales, setPassiveTeamSales] = useState<number>(2);

  if (!isOpen) return null;

  const estimate = calculateEstimatedEarnings({
    tierId: selectedTierId,
    packId: selectedPackId,
    referralCount,
    passiveTeamSales,
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="income-calculator-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#111419] border border-[#D4AF37]/35 shadow-[0_28px_70px_rgba(0,0,0,0.65)] overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 border-b border-slate-200 dark:border-[#1E232B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-[#171A21] border border-[#D4AF37]/35 flex items-center justify-center text-[#B8860B] dark:text-[#D4AF37]">
              <Calculator className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="income-calculator-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
              >
                Income Calculator
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Simulate whole-rupee Direct Referral &amp; 5% Tier-1 Passive Override earnings
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Income Calculator"
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#171B22] dark:hover:bg-[#1E232B] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Tier Selector Tabs */}
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Your Active Commission Tier
            </p>
            <div
              className="grid grid-cols-2 sm:grid-cols-5 gap-2"
              role="tablist"
              aria-label="Commission tiers"
            >
              {COMMISSION_TIERS.map((tier) => {
                const isActive = tier.id === selectedTierId;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setSelectedTierId(tier.id);
                      setSelectedPackId(tier.id);
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#8A6508] dark:text-[#F3DC8B] font-bold'
                        : 'bg-slate-50 dark:bg-[#0D1014] border-slate-200 dark:border-[#1E232B] text-slate-600 dark:text-slate-400 hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <span className="block text-xs truncate">{tier.shortName}</span>
                    <span className="block text-[10px] opacity-80 tabular-nums">
                      ({tier.commissionPercent}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Course Pack Selector + Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="calc-pack-select"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2"
              >
                Referred Course Pack
              </label>
              <select
                id="calc-pack-select"
                value={selectedPackId}
                onChange={(e) => setSelectedPackId(e.target.value as TierId)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] focus:border-[#D4AF37] focus:outline-none text-xs sm:text-sm text-slate-900 dark:text-white"
              >
                {COMMISSION_TIERS.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.packName} ({formatWholeRupees(pack.packagePrice)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="calc-referrals-slider"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Your Direct Referrals (Active)
                </label>
                <span
                  className="text-sm font-bold text-[#9A740D] dark:text-[#D4AF37] tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {referralCount} {referralCount === 1 ? 'sale' : 'sales'}
                </span>
              </div>
              <input
                id="calc-referrals-slider"
                type="range"
                min={1}
                max={50}
                value={referralCount}
                onChange={(e) => setReferralCount(Number(e.target.value))}
                className="w-full accent-[#D4AF37] cursor-pointer mt-2"
              />
              <div className="flex justify-between text-[10px] text-slate-400 tabular-nums mt-1">
                <span>1</span>
                <span>25</span>
                <span>50</span>
              </div>
            </div>
          </div>

          {/* Tier-1 Passive Override Slider */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#0D1014] border border-slate-200 dark:border-[#1E232B] p-3.5">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="calc-passive-slider"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Tier-1 Team Sales (5% Passive Override)</span>
              </label>
              <span
                className="text-xs font-bold text-[#9A740D] dark:text-[#D4AF37] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {passiveTeamSales} team {passiveTeamSales === 1 ? 'sale' : 'sales'}
              </span>
            </div>
            <input
              id="calc-passive-slider"
              type="range"
              min={0}
              max={50}
              value={passiveTeamSales}
              onChange={(e) => setPassiveTeamSales(Number(e.target.value))}
              className="w-full accent-[#D4AF37] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-400 tabular-nums mt-0.5">
              <span>0 team sales</span>
              <span>{formatWholeRupees(estimate.perPassiveOverride)} / team sale (5%)</span>
              <span>50</span>
            </div>
          </div>

          {/* Live Output Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#FAF6EC] to-[#F3EEE0] dark:from-[#171921] dark:to-[#101318] border border-[#D4AF37]/40 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Projected Income
                </p>
                <p
                  className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatWholeRupees(estimate.totalEarnings)}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-xs font-semibold text-[#8A6508] dark:text-[#F3DC8B] self-start sm:self-center">
                <Zap className="w-3.5 h-3.5" />
                <span>{estimate.tier.commissionPercent}% Direct Pool</span>
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/75 dark:bg-[#0D1014]/75 border border-[#D4AF37]/25 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400 block">
                  Direct Referral Income (Active)
                </span>
                <span
                  className="mt-0.5 block font-bold text-slate-900 dark:text-white tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatWholeRupees(estimate.activeTotalEarnings)} ({formatWholeRupees(estimate.perReferral)} &times; {estimate.safeCount})
                </span>
              </div>
              <div className="rounded-xl bg-white/75 dark:bg-[#0D1014]/75 border border-[#D4AF37]/25 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400 block">
                  Tier-1 Passive Override (5%)
                </span>
                <span
                  className="mt-0.5 block font-bold text-slate-900 dark:text-white tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatWholeRupees(estimate.passiveTotalEarnings)} ({formatWholeRupees(estimate.perPassiveOverride)} &times; {estimate.safePassiveCount})
                </span>
              </div>
            </div>

            <p className="mt-3 pt-3 border-t border-[#D4AF37]/25 text-xs text-slate-600 dark:text-slate-300">
              {estimate.tier.id === 'premium'
                ? 'Premium Pack is at maximum 71% direct commission. Earn 5% Tier-1 passive override on every direct recruit’s sales.'
                : estimate.tier.id === 'creator' || estimate.tier.id === 'pro'
                  ? 'Refer 3 learners to level up to the next tier (up to 71% commission). Complete 2 direct referrals to unlock instant INR withdrawals.'
                  : 'Refer 2 learners to level up to Standard (59%) and permanently unlock INR withdrawals (UPI / Bank IMPS/NEFT).'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
