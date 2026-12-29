import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMISSION_TIERS,
  DASHBOARD_COURSES,
  KNOWN_REFERRERS,
  calculateEstimatedEarnings,
  calculatePerReferralRupees,
  evaluateUserProgression,
  formatWholeRupees,
  getDefaultCourseIdForTier,
  isCourseUnlockedForTier,
  resolveReferralAttribution,
  routePurchaseFunds,
  validateWithdrawalInput,
} from './affiliateEngine';

test('exact whole-rupee 55%-71% commission pool and protected Founder margins across all 5 packs', () => {
  assert.equal(calculatePerReferralRupees(499, 0.55), 274);
  assert.equal(calculatePerReferralRupees(2999, 0.59), 1769);
  assert.equal(calculatePerReferralRupees(5999, 0.63), 3779);
  assert.equal(calculatePerReferralRupees(9999, 0.67), 6699);
  assert.equal(calculatePerReferralRupees(19999, 0.71), 14199);

  for (const tier of COMMISSION_TIERS) {
    assert.equal(Number.isInteger(tier.perReferralAmount), true);
    assert.equal(tier.perReferralAmount + tier.founderProtectedAmount, tier.packagePrice);
  }
});

test('income calculator computes whole-rupee active direct + 5% team passive override estimates', () => {
  const est = calculateEstimatedEarnings({
    tierId: 'startup',
    packId: 'startup',
    referralCount: 5,
    passiveTeamSales: 4,
  });
  assert.equal(est.perReferral, 274);
  assert.equal(est.activeTotalEarnings, 1370);
  assert.equal(est.perPassiveOverride, 24); // Math.floor(499 * 0.05)
  assert.equal(est.passiveTotalEarnings, 96);
  assert.equal(est.totalEarnings, 1466);
  assert.equal(formatWholeRupees(est.totalEarnings), '₹1,466');
});

test('level-up cadence and strict 2-referral withdrawal unlock gate across all tiers', () => {
  // 0..1 -> Startup (locked)
  const s0 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 0,
    previouslyUnlocked: false,
  });
  assert.equal(s0.activeTier.id, 'startup');
  assert.equal(s0.withdrawalUnlocked, false);
  assert.equal(s0.referralsForUnlockCount, 0);
  assert.equal(s0.referralsNeededForNextTier, 2);

  const s1 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 1,
    previouslyUnlocked: false,
  });
  assert.equal(s1.withdrawalUnlocked, false);
  assert.equal(s1.referralsForUnlockCount, 1);

  // 2 referrals -> Standard (withdrawals unlocked)
  const s2 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 2,
    previouslyUnlocked: false,
  });
  assert.equal(s2.activeTier.id, 'standard');
  assert.equal(s2.withdrawalUnlocked, true);
  assert.equal(s2.referralsForUnlockCount, 2);
  assert.equal(s2.referralsNeededForNextTier, 2);

  // 4 referrals -> Creator Wave (63%), now needs 3 referrals for Pro
  const s4 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 4,
    previouslyUnlocked: true,
  });
  assert.equal(s4.activeTier.id, 'creator');
  assert.equal(s4.stepRequirement, 3);
  assert.equal(s4.referralsNeededForNextTier, 3);

  // 7 referrals -> Pro (67%), needs 5 more for Premium
  const s7 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 7,
    previouslyUnlocked: true,
  });
  assert.equal(s7.activeTier.id, 'pro');
  assert.equal(s7.stepRequirement, 5);
  assert.equal(s7.referralsInCurrentStep, 0);
  assert.equal(s7.referralsNeededForNextTier, 5);

  // 10..11 referrals -> still Pro (67%), needs 1 more at 11
  const s10 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 10,
    previouslyUnlocked: true,
  });
  assert.equal(s10.activeTier.id, 'pro');
  assert.equal(s10.referralsInCurrentStep, 3);
  assert.equal(s10.referralsNeededForNextTier, 2);

  const s11 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 11,
    previouslyUnlocked: true,
  });
  assert.equal(s11.activeTier.id, 'pro');
  assert.equal(s11.referralsNeededForNextTier, 1);

  // 12 referrals -> Premium (71%)
  const s12 = evaluateUserProgression({
    startingTierId: 'startup',
    totalReferrals: 12,
    previouslyUnlocked: true,
  });
  assert.equal(s12.activeTier.id, 'premium');
  assert.equal(s12.referralsNeededForNextTier, 0);

  // Starting directly from Pro requires strictly 5 direct referrals for Premium
  const pro4 = evaluateUserProgression({
    startingTierId: 'pro',
    totalReferrals: 4,
    previouslyUnlocked: true,
  });
  assert.equal(pro4.activeTier.id, 'pro');
  assert.equal(pro4.stepRequirement, 5);
  assert.equal(pro4.referralsNeededForNextTier, 1);

  const pro5 = evaluateUserProgression({
    startingTierId: 'pro',
    totalReferrals: 5,
    previouslyUnlocked: true,
  });
  assert.equal(pro5.activeTier.id, 'premium');
  assert.equal(pro5.referralsNeededForNextTier, 0);

  // Even Premium pack starts locked at 0/2 referrals until 2 direct referrals are completed
  const p0 = evaluateUserProgression({
    startingTierId: 'premium',
    totalReferrals: 0,
    previouslyUnlocked: false,
  });
  assert.equal(p0.activeTier.id, 'premium');
  assert.equal(p0.withdrawalUnlocked, false);
});

test('5% Tier-1 Passive Override deducts strictly from seller pool with zero Founder leakage', () => {
  // Startup (55%) refers a Premium (₹19,999) buyer, AND seller has an immediate upline
  const crossTierWithUpline = routePurchaseFunds({
    orderId: 'ORD-CROSS-1',
    userId: 'USR-BUYER-1',
    buyerName: 'High Ticket Buyer',
    packId: 'premium',
    referredBy: 'USR-STARTUP-01',
    referrerTierId: 'startup',
    passiveReferrerUid: 'USR-UPLINE-99',
  });
  // Direct pool = Math.floor(19999 * 0.55) = 10999; Founder protected = 19999 - 10999 = 9000
  // Passive 5% = Math.floor(19999 * 0.05) = 999
  // Seller active = 10999 - 999 = 10000
  assert.equal(crossTierWithUpline.isDirectFounderSale, false);
  assert.equal(crossTierWithUpline.founderFundAmount, 9000);
  assert.equal(crossTierWithUpline.passiveOverrideCommission, 999);
  assert.equal(crossTierWithUpline.affiliateCommission, 10000);
  assert.equal(
    crossTierWithUpline.founderFundAmount +
      crossTierWithUpline.affiliateCommission +
      crossTierWithUpline.passiveOverrideCommission,
    19999,
  );

  // Same sale when seller has NO upline: seller keeps full direct pool (₹10,999), Founder still gets ₹9,000
  const noUpline = routePurchaseFunds({
    orderId: 'ORD-NOUP-1',
    userId: 'USR-BUYER-2',
    buyerName: 'No Upline Buyer',
    packId: 'premium',
    referredBy: 'USR-STARTUP-01',
    referrerTierId: 'startup',
    passiveReferrerUid: null,
  });
  assert.equal(noUpline.passiveOverrideCommission, 0);
  assert.equal(noUpline.affiliateCommission, 10999);
  assert.equal(noUpline.founderFundAmount, 9000);
});

test('tier-gap course access gates flagship courses by tier', () => {
  const sales = DASHBOARD_COURSES.find((c) => c.id === 'sales-business')!;
  const fullStack = DASHBOARD_COURSES.find((c) => c.id === 'full-stack-web')!;
  const marketing = DASHBOARD_COURSES.find((c) => c.id === 'digital-marketing')!;

  assert.equal(isCourseUnlockedForTier(marketing, 'startup'), true);
  assert.equal(isCourseUnlockedForTier(fullStack, 'startup'), false);
  assert.equal(isCourseUnlockedForTier(sales, 'pro'), false);
  assert.equal(isCourseUnlockedForTier(fullStack, 'pro'), true);
  assert.equal(isCourseUnlockedForTier(sales, 'premium'), true);
});

test('referral attribution blocks self-referrals and post-purchase code edits', () => {
  const selfRef = resolveReferralAttribution({
    inputCode: 'RAHUL65',
    userOwnReferralCode: 'RAHUL65',
    hasCompletedPurchase: false,
    existingReferredBy: null,
    knownReferrers: KNOWN_REFERRERS,
  });
  assert.equal(selfRef.ok, false);

  const postPurchase = resolveReferralAttribution({
    inputCode: 'EDU2026',
    userOwnReferralCode: 'MYCODE1',
    hasCompletedPurchase: true,
    existingReferredBy: null,
    knownReferrers: KNOWN_REFERRERS,
  });
  assert.equal(postPurchase.ok, false);

  const directOrganic = resolveReferralAttribution({
    inputCode: '',
    userOwnReferralCode: 'MYCODE1',
    hasCompletedPurchase: false,
    existingReferredBy: null,
    knownReferrers: KNOWN_REFERRERS,
  });
  assert.deepEqual(directOrganic, { ok: true, referredBy: null });
});

test('Direct-to-Founder routing sends 100% of non-referred sales to Founder Fund', () => {
  const directSale = routePurchaseFunds({
    orderId: 'ORD-DIRECT-1',
    userId: 'USR-1',
    buyerName: 'Organic Buyer',
    packId: 'startup',
    referredBy: null,
    referrerTierId: null,
  });
  assert.equal(directSale.isDirectFounderSale, true);
  assert.equal(directSale.affiliateCommission, 0);
  assert.equal(directSale.passiveOverrideCommission, 0);
  assert.equal(directSale.founderFundAmount, 499);
});

test('withdrawal input validation enforces 2-referral unlock, balance limits, UPI, and Bank IMPS/NEFT', () => {
  const locked = validateWithdrawalInput({
    amount: 500,
    availableBalance: 1000,
    withdrawalUnlocked: false,
    method: 'UPI',
    upiId: 'rahul@okicici',
  });
  assert.equal(locked.ok, false);

  const validUpi = validateWithdrawalInput({
    amount: 500,
    availableBalance: 1000,
    withdrawalUnlocked: true,
    method: 'UPI',
    upiId: 'rahul@okicici',
  });
  assert.equal(validUpi.ok, true);
  if (validUpi.ok) {
    assert.equal(validUpi.wholeAmount, 500);
    assert.equal(validUpi.destinationLabel, 'UPI (rahul@okicici)');
  }

  const badIfsc = validateWithdrawalInput({
    amount: 500,
    availableBalance: 1000,
    withdrawalUnlocked: true,
    method: 'Bank Transfer',
    bankHolderName: 'Rahul Sharma',
    bankAccountNumber: '123456789012',
    bankIfsc: 'BADCODE',
  });
  assert.equal(badIfsc.ok, false);

  const validBank = validateWithdrawalInput({
    amount: 1000,
    availableBalance: 1000,
    withdrawalUnlocked: true,
    method: 'Bank Transfer',
    bankHolderName: 'Rahul Sharma',
    bankAccountNumber: '123456789012',
    bankIfsc: 'HDFC0001234',
  });
  assert.equal(validBank.ok, true);
});

test('getDefaultCourseIdForTier opens each tier learner on their matching pack course', () => {
  assert.equal(getDefaultCourseIdForTier('startup'), 'digital-marketing');
  assert.equal(getDefaultCourseIdForTier('standard'), 'ai-content');
  assert.equal(getDefaultCourseIdForTier('creator'), 'ui-ux-figma');
  assert.equal(getDefaultCourseIdForTier('pro'), 'full-stack-web');
  assert.equal(getDefaultCourseIdForTier('premium'), 'sales-business');
});
