import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackPracticeQuiz,
  buildLearnerProgressRows,
  computeAdminDashboardKpis,
  getSandboxSeedCampaigns,
  getSandboxSeedCourses,
  getSandboxSeedUsers,
  mapPayoutDecisionToStatus,
  resolveAuthorizedRoute,
  validateAffiliateOverride,
} from './adminWorkspace';

test('resolveAuthorizedRoute blocks non-admins from /admin/* and routes admins to /admin/dashboard', () => {
  const nonAdminAttempt = resolveAuthorizedRoute({
    pathname: '/admin/payouts',
    isSignedIn: true,
    isAdmin: false,
  });
  assert.equal(nonAdminAttempt.redirectTo, '/');
  assert.equal(nonAdminAttempt.isAdminRoute, false);

  const signedOutAttempt = resolveAuthorizedRoute({
    pathname: '/admin/courses',
    isSignedIn: false,
    isAdmin: false,
  });
  assert.equal(signedOutAttempt.redirectTo, '/');
  assert.equal(signedOutAttempt.isAdminRoute, false);

  const adminFromRoot = resolveAuthorizedRoute({
    pathname: '/',
    isSignedIn: true,
    isAdmin: true,
  });
  assert.equal(adminFromRoot.redirectTo, '/admin/dashboard');
  assert.equal(adminFromRoot.adminSection, 'dashboard');
  assert.equal(adminFromRoot.isAdminRoute, true);

  const adminOnCourses = resolveAuthorizedRoute({
    pathname: '/admin/courses',
    isSignedIn: true,
    isAdmin: true,
  });
  assert.equal(adminOnCourses.redirectTo, null);
  assert.equal(adminOnCourses.adminSection, 'courses');
  assert.equal(adminOnCourses.isAdminRoute, true);
});

test('validateAffiliateOverride strictly protects the 29% Founder Margin floor', () => {
  const validStartupOverride = validateAffiliateOverride({
    tierId: 'startup', // 55% base -> max +16%
    customDirectBonusPercent: 5,
    customBonusInr: 1500,
  });
  assert.equal(validStartupOverride.ok, true);
  if (validStartupOverride.ok) {
    assert.equal(validStartupOverride.effectiveDirectRate, 60);
  }

  const invalidPremiumOverride = validateAffiliateOverride({
    tierId: 'premium', // 71% base -> max +0%
    customDirectBonusPercent: 2,
    customBonusInr: 0,
  });
  assert.equal(invalidPremiumOverride.ok, false);
});

test('mapPayoutDecisionToStatus and computeAdminDashboardKpis return deterministic INR metrics', () => {
  assert.equal(mapPayoutDecisionToStatus('approve').status, 'Completed');
  assert.equal(mapPayoutDecisionToStatus('hold').status, 'Processing');
  assert.equal(mapPayoutDecisionToStatus('reject').status, 'Failed');

  const users = getSandboxSeedUsers();
  const courses = getSandboxSeedCourses();
  const campaigns = getSandboxSeedCampaigns();
  const kpis = computeAdminDashboardKpis({
    users,
    courses,
    ticketsCount: 3,
    openTicketsCount: 2,
    withdrawals: [
      {
        id: 'w1',
        userId: 'usr-aarav-01',
        amount: 42500,
        method: 'UPI',
        destinationLabel: 'UPI (aarav@okicici)',
        status: 'Processing',
        transactionId: 'EC1234',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'w2',
        userId: 'usr-rohan-03',
        amount: 12000,
        method: 'Bank Transfer',
        destinationLabel: 'Bank (••••1234)',
        status: 'Completed',
        transactionId: 'EC5678',
        createdAt: new Date().toISOString(),
      },
    ],
    orders: [],
    campaigns,
  });

  assert.equal(kpis.activeLearnersCount, 5);
  assert.equal(kpis.pendingPayoutTotalInr, 42500);
  assert.equal(kpis.pendingPayoutCount, 1);
  assert.equal(kpis.settledPayoutTotalInr, 12000);
  assert.equal(kpis.activeCoursesCount, 4);
  assert.equal(kpis.activeCampaignsCount, 2);

  const rows = buildLearnerProgressRows(users, courses);
  assert.equal(rows.length, 5);
  assert.ok(rows[0].enrolledPackLabel.startsWith('Tier '));
  assert.equal(rows[0].email, 'aarav.sharma@educash.in');
  assert.equal(rows[0].phone, '9820112233');
  assert.ok(rows[0].enrollmentStatus.includes('Enrolled'));
  assert.ok(rows[0].joinedDateLabel.length > 0);

  const quiz = buildFallbackPracticeQuiz('Affiliate Marketing', ['Pixel Setup']);
  assert.equal(quiz.length, 3);
  assert.equal(quiz[0].options.length, 4);
});
