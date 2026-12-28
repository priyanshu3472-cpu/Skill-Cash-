import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Flag,
  IndianRupee,
  PauseCircle,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { ReferralEventRecord } from '../../services/educashRealtime';
import {
  formatWholeRupees,
  getTierById,
  type PurchaseOrderRecord,
  type UserAccount,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../../utils/affiliateEngine';
import {
  getTierRatesSummary,
  mapPayoutDecisionToStatus,
  validateAffiliateOverride,
  type AffiliateOverrideRecord,
} from '../../utils/adminWorkspace';

interface AdminAffiliatesViewProps {
  users: UserAccount[];
  orders: PurchaseOrderRecord[];
  referrals: ReferralEventRecord[];
  overrides: Record<string, AffiliateOverrideRecord>;
  searchQuery: string;
  onSaveOverride: (params: {
    userId: string;
    customDirectBonusPercent: number;
    customBonusInr: number;
    flagStatus: 'Active' | 'Flagged' | 'Hold';
    notes?: string;
  }) => Promise<void>;
}

export const AdminAffiliatesView: React.FC<AdminAffiliatesViewProps> = ({
  users,
  orders,
  referrals,
  overrides,
  searchQuery,
  onSaveOverride,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [editingAffiliate, setEditingAffiliate] = useState<UserAccount | null>(null);
  const [bonusPct, setBonusPct] = useState(0);
  const [bonusInr, setBonusInr] = useState(0);
  const [flagStatus, setFlagStatus] = useState<'Active' | 'Flagged' | 'Hold'>('Active');
  const [notes, setNotes] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const tierSummary = useMemo(() => getTierRatesSummary(), []);

  const affiliateRows = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.referralCode.toLowerCase().includes(q)
        );
      })
      .map((u) => {
        const directEarnings = orders
          .filter((o) => o.referredBy === u.userId)
          .reduce((s, o) => s + o.affiliateCommission, 0);
        const passiveEarnings = orders
          .filter((o) => o.passiveReferrerUid === u.userId)
          .reduce((s, o) => s + o.passiveOverrideCommission, 0);
        const downlineCount = referrals.filter(
          (r) => r.referrerUid === u.userId && r.status === 'Counted' && r.overrideType !== 'passive_t1',
        ).length;
        const ov = overrides[u.userId];
        return {
          user: u,
          tier: getTierById(u.tierId),
          directEarnings,
          passiveEarnings,
          downlineCount: Math.max(u.totalReferrals, downlineCount),
          override: ov,
        };
      });
  }, [users, orders, referrals, overrides, localSearch, searchQuery]);

  const openEditOverride = (u: UserAccount) => {
    const existing = overrides[u.userId];
    setEditingAffiliate(u);
    setBonusPct(existing?.customDirectBonusPercent ?? 0);
    setBonusInr(existing?.customBonusInr ?? 0);
    setFlagStatus(existing?.flagStatus ?? 'Active');
    setNotes(existing?.notes ?? '');
    setOverrideError(null);
  };

  const handleSaveOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAffiliate) return;
    const check = validateAffiliateOverride({
      tierId: editingAffiliate.tierId,
      customDirectBonusPercent: bonusPct,
      customBonusInr: bonusInr,
    });
    if (!check.ok) {
      setOverrideError(check.error);
      return;
    }

    setSaving(true);
    try {
      await onSaveOverride({
        userId: editingAffiliate.userId,
        customDirectBonusPercent: check.safeBonusPercent,
        customBonusInr: check.safeBonusInr,
        flagStatus,
        notes,
      });
      setEditingAffiliate(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Commission Rules & Founder Floor Matrix */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900">
              Tiered Active Commission (55%–71%) &amp; 5% Passive Override Matrix
            </h2>
            <p className="text-xs text-slate-500">
              Tier-1 5% Passive Override is deducted strictly from the Direct Pool, safeguarding at
              least 29% Founder Margin on every pack.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>29%+ Founder Floor Active</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {tierSummary.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3 text-xs"
            >
              <p className="font-bold text-slate-900">{t.name}</p>
              <p className="text-slate-500 mt-0.5">{formatWholeRupees(t.price)}</p>
              <div className="mt-2 pt-2 border-t border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Direct Pool</span>
                  <span className="font-bold text-[#9E7B16]">{t.directPercent}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Passive T1</span>
                  <span className="font-semibold text-slate-800">{t.passiveOverridePercent}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Founder Net</span>
                  <span className="font-semibold text-emerald-700">{t.founderProtectedPercent}%</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Affiliate Directory & Override Controls */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-[15px] font-bold text-slate-900">
            Affiliate Controls, Overrides &amp; Flagged Accounts
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search partner name, email, code..."
              aria-label="Search affiliates"
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-xs text-slate-800"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Affiliate</th>
                <th className="py-2.5 px-3">Active Tier</th>
                <th className="py-2.5 px-3">Referrals</th>
                <th className="py-2.5 px-3">Direct Earnings</th>
                <th className="py-2.5 px-3">Passive (5%)</th>
                <th className="py-2.5 px-3">Override / Bonus</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {affiliateRows.map(({ user, tier, directEarnings, passiveEarnings, downlineCount, override }) => (
                <tr key={user.userId} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-900">{user.fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {user.referralCode} &bull; {user.email}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-slate-700 font-medium">
                    {tier.name} ({tier.commissionPercent}%)
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-800 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#C9A227]" />
                      {downlineCount}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-900 tabular-nums">
                    {formatWholeRupees(directEarnings)}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-700 tabular-nums">
                    {formatWholeRupees(passiveEarnings)}
                  </td>
                  <td className="py-3 px-3 tabular-nums">
                    {override && (override.customDirectBonusPercent > 0 || override.customBonusInr > 0) ? (
                      <span className="text-[#9E7B16] font-semibold">
                        +{override.customDirectBonusPercent}% / {formatWholeRupees(override.customBonusInr)}
                      </span>
                    ) : (
                      <span className="text-slate-400">Standard</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        override?.flagStatus === 'Flagged'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : override?.flagStatus === 'Hold'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      {override?.flagStatus === 'Flagged' && <Flag className="w-3 h-3" />}
                      <span>{override?.flagStatus ?? 'Active'}</span>
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditOverride(user)}
                      className="h-7 px-3 rounded-md border border-slate-300 hover:border-[#C9A227] text-xs font-medium text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Adjust</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal: Affiliate Override Adjustment */}
      {editingAffiliate && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="override-modal-title"
        >
          <form
            onSubmit={(e) => void handleSaveOverrideSubmit(e)}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 id="override-modal-title" className="text-base font-bold text-slate-900">
                  Adjust Override: {editingAffiliate.fullName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Current Tier: {getTierById(editingAffiliate.tierId).name} (
                  {getTierById(editingAffiliate.tierId).commissionPercent}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAffiliate(null)}
                aria-label="Close modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Extra Override (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={16}
                  value={bonusPct}
                  onChange={(e) => setBonusPct(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  One-Time Bonus (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={bonusInr}
                  onChange={(e) => setBonusInr(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Verification Status
              </label>
              <select
                value={flagStatus}
                onChange={(e) =>
                  setFlagStatus(e.target.value as 'Active' | 'Flagged' | 'Hold')
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
              >
                <option value="Active">Active</option>
                <option value="Hold">On Hold</option>
                <option value="Flagged">Flagged for Audit</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason for custom override or compliance note..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
              />
            </div>

            {overrideError && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                {overrideError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAffiliate(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Override'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

interface AdminPayoutsViewProps {
  users: UserAccount[];
  withdrawals: WithdrawalRecord[];
  searchQuery: string;
  onUpdateWithdrawalStatus: (
    withdrawalId: string,
    status: WithdrawalStatus,
    options?: {
      verificationStatus?: 'Verified' | 'Pending Verification' | 'Flagged' | 'On Hold';
      holdReason?: string;
    },
  ) => Promise<void>;
}

export const AdminPayoutsView: React.FC<AdminPayoutsViewProps> = ({
  users,
  withdrawals,
  searchQuery,
  onUpdateWithdrawalStatus,
}) => {
  const [filterTab, setFilterTab] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'HOLD'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const userById = useMemo(() => {
    const map = new Map<string, UserAccount>();
    users.forEach((u) => map.set(u.userId, u));
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (filterTab === 'PENDING' && w.status !== 'Processing') return false;
      if (filterTab === 'COMPLETED' && w.status !== 'Completed') return false;
      if (filterTab === 'HOLD' && w.verificationStatus !== 'On Hold' && w.status !== 'Failed')
        return false;
      if (q) {
        const name = (w.userName || userById.get(w.userId)?.fullName || '').toLowerCase();
        if (
          !name.includes(q) &&
          !w.destinationLabel.toLowerCase().includes(q) &&
          !w.transactionId.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [withdrawals, filterTab, searchQuery, userById]);

  const pendingTotal = withdrawals
    .filter((w) => w.status === 'Processing')
    .reduce((s, w) => s + w.amount, 0);
  const completedTotal = withdrawals
    .filter((w) => w.status === 'Completed')
    .reduce((s, w) => s + w.amount, 0);

  const handleDecision = async (
    withdrawalId: string,
    decision: 'approve' | 'hold' | 'reject',
  ) => {
    setBusyId(withdrawalId);
    try {
      const mapped = mapPayoutDecisionToStatus(decision);
      await onUpdateWithdrawalStatus(withdrawalId, mapped.status, {
        verificationStatus:
          decision === 'approve' ? 'Verified' : decision === 'hold' ? 'On Hold' : 'Flagged',
        holdReason: decision === 'hold' ? 'Placed on review hold by Admin' : undefined,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Pending Approval Queue</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {formatWholeRupees(pendingTotal)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Total Settled (UPI / Bank)</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatWholeRupees(completedTotal)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Payout Rails Supported</p>
            <p className="text-sm font-bold text-slate-900 mt-1">UPI ID &amp; IMPS/NEFT</p>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 border border-[#C9A227]/50 flex items-center justify-center text-[#C9A227]">
            <IndianRupee className="w-5 h-5" />
          </span>
        </div>
      </div>

      <section className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-[15px] font-bold text-slate-900">Payout Oversight Queue</h2>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                ['ALL', 'All Requests'],
                ['PENDING', 'Pending'],
                ['COMPLETED', 'Approved / Paid'],
                ['HOLD', 'Hold / Rejected'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterTab(id)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  filterTab === id
                    ? 'bg-[#C9A227] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Affiliate Name</th>
                <th className="py-2.5 px-3">Pack Level</th>
                <th className="py-2.5 px-3">Amount (₹)</th>
                <th className="py-2.5 px-3">Payout Method</th>
                <th className="py-2.5 px-3">Verification Status</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No withdrawal requests found in this queue.
                  </td>
                </tr>
              ) : (
                filtered.map((w) => {
                  const account = userById.get(w.userId);
                  const tier = account ? getTierById(account.tierId) : null;
                  const verStatus =
                    w.verificationStatus ||
                    (w.status === 'Completed'
                      ? 'Verified'
                      : w.status === 'Failed'
                        ? 'Flagged'
                        : 'Pending Verification');

                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-900">
                          {w.userName || account?.fullName || 'EduCash Partner'}
                        </p>
                        <p className="text-[11px] text-slate-500">{w.transactionId}</p>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {tier ? tier.name : 'Verified Partner'}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 tabular-nums">
                        {formatWholeRupees(w.amount)}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <p className="font-medium">{w.method}</p>
                        <p className="text-[11px] text-slate-500">{w.destinationLabel}</p>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            w.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : w.status === 'Failed'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : verStatus === 'On Hold'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {w.status === 'Completed' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : w.status === 'Failed' ? (
                            <XCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{w.status === 'Completed' ? 'Verified & Paid' : verStatus}</span>
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {w.status !== 'Completed' && (
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleDecision(w.id, 'approve')}
                              className="h-7 px-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Approve
                            </button>
                          )}
                          {w.status === 'Processing' && verStatus !== 'On Hold' && (
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleDecision(w.id, 'hold')}
                              className="h-7 px-2.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <PauseCircle className="w-3 h-3" />
                              <span>Hold</span>
                            </button>
                          )}
                          {w.status === 'Processing' && (
                            <button
                              type="button"
                              disabled={busyId === w.id}
                              onClick={() => void handleDecision(w.id, 'reject')}
                              className="h-7 px-2.5 rounded-md border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
