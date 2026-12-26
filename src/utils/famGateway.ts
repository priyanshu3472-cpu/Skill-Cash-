import crypto from 'node:crypto';
import {
  COMMISSION_TIERS,
  getTierById,
  routePurchaseFunds,
  type PurchaseOrderRecord,
  type TierId,
} from './affiliateEngine';

export const ALLOWED_PACK_IDS: readonly TierId[] = [
  'startup',
  'standard',
  'creator',
  'pro',
  'premium',
];

export interface PaymentReceiptPayload {
  orderId: string;
  packId: TierId;
  amount: number;
  utrNumber: string;
  buyerEmail: string;
  issuedAt: string;
  sig: string;
}

const RECEIPT_TTL_MS = 24 * 60 * 60 * 1000;

export function isValidPackId(value: unknown): value is TierId {
  return typeof value === 'string' && ALLOWED_PACK_IDS.includes(value as TierId);
}

export function isValidOrderIdParam(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_\-]{6,64}$/.test(value);
}

/**
 * Computes authoritative pack pricing and fund distribution server-side.
 * Never trusts client-supplied price or commission amounts.
 */
export function buildServerOrderSettlement(params: {
  orderId: string;
  userId: string;
  buyerName: string;
  packId: TierId;
  referredByUid: string | null;
  referrerTierId: TierId | null;
  passiveReferrerUid?: string | null;
}): {
  payableAmount: number;
  packName: string;
  settlement: PurchaseOrderRecord;
} {
  const tier = getTierById(params.packId);
  const settlement = routePurchaseFunds({
    orderId: params.orderId,
    userId: params.userId,
    buyerName: params.buyerName,
    packId: tier.id,
    referredBy: params.referredByUid,
    referrerTierId: params.referrerTierId,
    passiveReferrerUid: params.passiveReferrerUid ?? null,
  });
  return {
    payableAmount: tier.packagePrice,
    packName: tier.packName,
    settlement,
  };
}

/**
 * Timing-safe HMAC-SHA256 verification for FamGateway X-FamGateway-Signature webhooks.
 */
export function verifyFamGatewaySignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secretKey: string,
): boolean {
  if (!signatureHeader || !secretKey) return false;
  const cleanedSig = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanedSig)) return false;

  const expectedHex = crypto
    .createHmac('sha256', secretKey)
    .update(rawBody)
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(cleanedSig, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function buildReceiptSigningMessage(fields: {
  orderId: string;
  packId: TierId;
  amount: number;
  utrNumber: string;
  buyerEmail: string;
  issuedAt: string;
}): string {
  return [
    'educash-payment-receipt-v1',
    fields.orderId,
    fields.packId,
    String(Math.floor(fields.amount)),
    fields.utrNumber,
    fields.buyerEmail.trim().toLowerCase(),
    fields.issuedAt,
  ].join('|');
}

/**
 * Mints a server-signed HMAC-SHA256 receipt strictly after FamGateway confirms payment.
 */
export function createPaymentReceipt(params: {
  orderId: string;
  packId: TierId;
  amount: number;
  utrNumber: string;
  buyerEmail: string;
  secretKey: string;
  issuedAt?: string;
}): PaymentReceiptPayload {
  if (!params.secretKey.trim()) {
    throw new Error('Cannot sign payment receipt without server secret key.');
  }
  const normalizedEmail = params.buyerEmail.trim().toLowerCase();
  const cleanUtr = params.utrNumber.trim().slice(0, 64) || params.orderId;
  const issuedAt = params.issuedAt ?? new Date().toISOString();
  const canonicalAmount = Math.floor(params.amount);

  const msg = buildReceiptSigningMessage({
    orderId: params.orderId,
    packId: params.packId,
    amount: canonicalAmount,
    utrNumber: cleanUtr,
    buyerEmail: normalizedEmail,
    issuedAt,
  });

  const sig = crypto
    .createHmac('sha256', params.secretKey)
    .update(msg)
    .digest('hex')
    .toLowerCase();

  return {
    orderId: params.orderId,
    packId: params.packId,
    amount: canonicalAmount,
    utrNumber: cleanUtr,
    buyerEmail: normalizedEmail,
    issuedAt,
    sig,
  };
}

/**
 * Timing-safe verification of a payment receipt against server HMAC secret, pack price, and buyer identity.
 */
export function verifyPaymentReceipt(
  receipt: unknown,
  secretKey: string,
  expected?: {
    orderId?: string;
    packId?: TierId;
    buyerEmail?: string;
    nowMs?: number;
  },
): { ok: true; payload: PaymentReceiptPayload } | { ok: false; error: string } {
  if (!secretKey.trim()) {
    return { ok: false, error: 'Payment gateway secret key is not configured.' };
  }
  if (!receipt || typeof receipt !== 'object') {
    return { ok: false, error: 'Missing payment receipt.' };
  }

  const r = receipt as Record<string, unknown>;
  const orderId = typeof r.orderId === 'string' ? r.orderId.trim() : '';
  const packId = r.packId;
  const amount = typeof r.amount === 'number' ? Math.floor(r.amount) : NaN;
  const utrNumber = typeof r.utrNumber === 'string' ? r.utrNumber.trim() : '';
  const buyerEmail = typeof r.buyerEmail === 'string' ? r.buyerEmail.trim().toLowerCase() : '';
  const issuedAt = typeof r.issuedAt === 'string' ? r.issuedAt.trim() : '';
  const sig = typeof r.sig === 'string' ? r.sig.trim().toLowerCase() : '';

  if (!isValidOrderIdParam(orderId)) {
    return { ok: false, error: 'Invalid receipt orderId.' };
  }
  if (!isValidPackId(packId)) {
    return { ok: false, error: 'Invalid receipt packId.' };
  }
  const canonicalPack = getTierById(packId);
  if (!Number.isFinite(amount) || amount !== canonicalPack.packagePrice) {
    return { ok: false, error: 'Receipt amount does not match canonical pack price.' };
  }
  if (!utrNumber || utrNumber.length > 64) {
    return { ok: false, error: 'Invalid receipt transaction reference.' };
  }
  if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    return { ok: false, error: 'Invalid buyer email on receipt.' };
  }

  const issuedMs = Date.parse(issuedAt);
  const nowMs = expected?.nowMs ?? Date.now();
  if (!Number.isFinite(issuedMs) || issuedMs > nowMs + 60_000 || nowMs - issuedMs > RECEIPT_TTL_MS) {
    return { ok: false, error: 'Payment receipt expired or invalid timestamp.' };
  }

  if (!/^[a-f0-9]{64}$/.test(sig)) {
    return { ok: false, error: 'Malformed receipt signature.' };
  }

  if (expected?.orderId && expected.orderId !== orderId) {
    return { ok: false, error: 'Receipt orderId mismatch.' };
  }
  if (expected?.packId && expected.packId !== packId) {
    return { ok: false, error: 'Receipt pack mismatch.' };
  }
  if (expected?.buyerEmail && expected.buyerEmail.trim().toLowerCase() !== buyerEmail) {
    return { ok: false, error: 'Receipt buyer email mismatch.' };
  }

  const expectedSig = crypto
    .createHmac('sha256', secretKey)
    .update(
      buildReceiptSigningMessage({
        orderId,
        packId,
        amount,
        utrNumber,
        buyerEmail,
        issuedAt,
      }),
    )
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Payment receipt signature verification failed.' };
  }

  return {
    ok: true,
    payload: {
      orderId,
      packId,
      amount,
      utrNumber,
      buyerEmail,
      issuedAt,
      sig,
    },
  };
}

export function getCanonicalPackCatalog() {
  return COMMISSION_TIERS.map((t) => ({
    id: t.id,
    packName: t.packName,
    packagePrice: t.packagePrice,
    commissionPercent: t.commissionPercent,
  }));
}
