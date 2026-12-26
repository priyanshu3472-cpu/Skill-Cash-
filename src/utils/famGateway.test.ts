import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildServerOrderSettlement,
  createPaymentReceipt,
  isValidOrderIdParam,
  isValidPackId,
  verifyFamGatewaySignature,
  verifyPaymentReceipt,
} from './famGateway';

test('famGateway validates pack IDs and order IDs strictly', () => {
  assert.equal(isValidPackId('startup'), true);
  assert.equal(isValidPackId('premium'), true);
  assert.equal(isValidPackId('hacked'), false);
  assert.equal(isValidOrderIdParam('FAM-170000123-ABCD'), true);
  assert.equal(isValidOrderIdParam('../../etc/passwd'), false);
});

test('buildServerOrderSettlement enforces server pack pricing and 5% override math', () => {
  const res = buildServerOrderSettlement({
    orderId: 'FAM-TEST-001',
    userId: 'USR-NEW-1',
    buyerName: 'Riya Gupta',
    packId: 'pro',
    referredByUid: 'USR-SELLER-1',
    referrerTierId: 'standard',
    passiveReferrerUid: 'USR-UPLINE-1',
  });
  assert.equal(res.payableAmount, 9999);
  assert.equal(res.settlement.founderFundAmount, 4100);
  assert.equal(res.settlement.passiveOverrideCommission, 499);
  assert.equal(res.settlement.affiliateCommission, 5400);
  assert.equal(
    res.settlement.founderFundAmount +
      res.settlement.passiveOverrideCommission +
      res.settlement.affiliateCommission,
    9999,
  );
});

test('verifyFamGatewaySignature verifies valid HMAC-SHA256 headers and rejects tampered payloads', () => {
  const secret = 'test_secret_not_real';
  const payload = JSON.stringify({ order_id: 'FAM-1234', status: 'SUCCESS', amount: 499 });
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(verifyFamGatewaySignature(payload, sig, secret), true);
  assert.equal(verifyFamGatewaySignature(payload, `sha256=${sig}`, secret), true);
  assert.equal(verifyFamGatewaySignature(`${payload} `, sig, secret), false);
  assert.equal(verifyFamGatewaySignature(payload, '0'.repeat(64), secret), false);
  assert.equal(verifyFamGatewaySignature(payload, undefined, secret), false);
});

test('createPaymentReceipt and verifyPaymentReceipt block forged, tampered, mismatched, and expired receipts', () => {
  const secret = 'test_receipt_secret_key';
  const receipt = createPaymentReceipt({
    orderId: 'FAM-ORDER-9991',
    packId: 'standard',
    amount: 2999,
    utrNumber: 'UTR44556677',
    buyerEmail: 'Buyer@Example.com',
    secretKey: secret,
  });

  const valid = verifyPaymentReceipt(receipt, secret, {
    orderId: 'FAM-ORDER-9991',
    packId: 'standard',
    buyerEmail: 'buyer@example.com',
  });
  assert.equal(valid.ok, true);

  // Tampered amount / pack mismatch
  const tamperedPack = verifyPaymentReceipt({ ...receipt, packId: 'premium' }, secret, {
    orderId: 'FAM-ORDER-9991',
    packId: 'premium',
  });
  assert.equal(tamperedPack.ok, false);

  // Stolen receipt used for a different buyer email
  const wrongEmail = verifyPaymentReceipt(receipt, secret, {
    orderId: 'FAM-ORDER-9991',
    packId: 'standard',
    buyerEmail: 'attacker@example.com',
  });
  assert.equal(wrongEmail.ok, false);

  // Forged signature
  const forged = verifyPaymentReceipt({ ...receipt, sig: 'a'.repeat(64) }, secret);
  assert.equal(forged.ok, false);

  // Expired receipt (>24h old)
  const staleReceipt = createPaymentReceipt({
    orderId: 'FAM-ORDER-9991',
    packId: 'standard',
    amount: 2999,
    utrNumber: 'UTR44556677',
    buyerEmail: 'buyer@example.com',
    secretKey: secret,
    issuedAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
  });
  const expired = verifyPaymentReceipt(staleReceipt, secret);
  assert.equal(expired.ok, false);
});
