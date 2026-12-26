import assert from 'node:assert/strict';
import test from 'node:test';
import { routePurchaseFunds, type UserAccount, type WithdrawalRecord } from './affiliateEngine';
import {
  buildChartGeometry,
  buildReferralTreeForUser,
  buildRevenueTrendSeries,
  computeAffiliateDashboardMetrics,
  filterReferralTree,
} from './affiliateDashboardData';

const EMPTY_LIVE_USER: UserAccount = {
  userId: 'USR-PRIYA-01',
  fullName: 'Priya Verma',
  firstName: 'Priya',
  email: 'priya@example.com',
  phone: '9876543210',
  referralCode: 'pri-7k9xm',
  referredBy: null,
  tierId: 'startup',
  totalReferrals: 0,
  withdrawalUnlocked: false,
  hasCompletedPurchase: true,
};

test('computeAffiliateDashboardMetrics splits Active Direct vs 5% Passive Override and deducts withdrawals cleanly', () => {
  const base = computeAffiliateDashboardMetrics(EMPTY_LIVE_USER, [], [], []);
  assert.equal(base.directIncome, 0);
  assert.equal(base.passiveIncome, 0);
  assert.equal(base.totalEarnings, 0);
  assert.equal(base.availableBalance, 0);
  assert.equal(base.pendingPayout, 0);
  assert.equal(base.totalReferrals, 0);
  assert.equal(base.currentCommissionPercent, 55);
  assert.equal(base.withdrawalUnlocked, false);

  const directOrder = routePurchaseFunds({
    orderId: 'ORD-LIVE-1',
    userId: 'USR-BUYER-9',
    buyerName: 'Karan Mehta',
    packId: 'pro',
    referredBy: EMPTY_LIVE_USER.userId,
    referrerTierId: 'startup',
    createdAt: new Date().toISOString(),
  });
  // Startup 55% on Pro ₹9,999 = ₹5,499 direct
  const passiveOrder = routePurchaseFunds({
    orderId: 'ORD-LIVE-PASSIVE-1',
    userId: 'USR-BUYER-12',
    buyerName: 'Neha Singh',
    packId: 'standard',
    referredBy: 'USR-BUYER-9',
    referrerTierId: 'startup',
    passiveReferrerUid: EMPTY_LIVE_USER.userId,
    createdAt: new Date().toISOString(),
  });
  // 5% on Standard ₹2,999 = ₹149 passive override

  const withdrawals: WithdrawalRecord[] = [
    {
      id: 'WD-1',
      userId: EMPTY_LIVE_USER.userId,
      amount: 1000,
      method: 'UPI',
      destinationLabel: 'UPI (priya@okaxis)',
      status: 'Completed',
      transactionId: 'UTR123456',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'WD-2',
      userId: EMPTY_LIVE_USER.userId,
      amount: 500,
      method: 'Bank Transfer',
      destinationLabel: 'Bank IMPS/NEFT (••••4321 • HDFC0001234)',
      status: 'Processing',
      transactionId: 'IMPS987654',
      createdAt: new Date().toISOString(),
    },
  ];

  const updated = computeAffiliateDashboardMetrics(
    EMPTY_LIVE_USER,
    [directOrder, passiveOrder],
    [],
    withdrawals,
  );
  assert.equal(updated.directIncome, 5499);
  assert.equal(updated.passiveIncome, 149);
  assert.equal(updated.totalEarnings, 5648);
  assert.equal(updated.pendingPayout, 500);
  assert.equal(updated.completedPayout, 1000);
  assert.equal(updated.availableBalance, 4148); // 5648 - 1000 - 500
  assert.equal(updated.totalReferrals, 1);
  assert.equal(updated.withdrawalUnlocked, false);
});

test('buildReferralTreeForUser and filterReferralTree reflect real attributed orders without dummy fixtures', () => {
  const emptyTree = buildReferralTreeForUser(EMPTY_LIVE_USER, [], []);
  assert.equal(emptyTree.children?.length, 0);

  const ord = routePurchaseFunds({
    orderId: 'ORD-LIVE-2',
    userId: 'USR-BUYER-10',
    buyerName: 'Asha Nair',
    packId: 'standard',
    referredBy: EMPTY_LIVE_USER.userId,
    referrerTierId: 'startup',
    createdAt: '2026-12-26T10:00:00Z',
  });
  const liveTree = buildReferralTreeForUser(EMPTY_LIVE_USER, [], [ord]);
  assert.equal(liveTree.children?.length, 1);
  assert.equal(liveTree.children?.[0]?.name, 'Asha Nair');

  const match = filterReferralTree(liveTree, 'Asha');
  assert.ok(match);
  assert.equal(match.children?.length, 1);

  const noMatch = filterReferralTree(liveTree, 'NonExistentPerson');
  assert.equal(noMatch, null);
});

test('buildRevenueTrendSeries & buildChartGeometry compute valid SVG paths from live orders', () => {
  const fixedNow = new Date('2026-12-26T12:00:00Z');
  const ord = routePurchaseFunds({
    orderId: 'ORD-LIVE-3',
    userId: 'USR-BUYER-11',
    buyerName: 'Rohan Das',
    packId: 'premium',
    referredBy: EMPTY_LIVE_USER.userId,
    referrerTierId: 'startup',
    createdAt: '2026-12-26T10:00:00Z',
  });
  // Startup 55% on Premium ₹19,999 = ₹10,999
  const series = buildRevenueTrendSeries([ord], EMPTY_LIVE_USER.userId, 'M', fixedNow);
  assert.equal(series.length, 12);
  assert.equal(series[11].label, 'Dec');
  assert.equal(series[11].amount, 10999);

  const geo = buildChartGeometry(series, 600, 170);
  assert.equal(geo.coords.length, 12);
  assert.equal(geo.coords[geo.peakIndex].label, 'Dec');
  assert.equal(geo.coords[geo.peakIndex].amount, 10999);
  assert.ok(geo.linePath.startsWith('M '));
  assert.ok(geo.areaPath.endsWith(' Z'));
});
