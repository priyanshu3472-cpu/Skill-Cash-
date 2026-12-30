import QRCode from 'qrcode';
import {
  COMMISSION_TIERS,
  getTierById,
  routePurchaseFunds,
  type TierId,
} from './src/utils/affiliateEngine';
import {
  normalizeFullName,
  normalizeIndianPhone,
  validateFullName,
  validateIndianPhone,
} from './src/utils/authValidation';
import { isAllowedPaymentCorsOrigin } from './src/utils/paymentClient';
import { injectOriginSeoMeta } from './src/utils/seoMetadata';

interface WorkerEnv {
  FAMGATEWAY_SECRET_KEY?: string;
  APP_URL?: string;
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

interface WorkerOrderTokenPayload {
  orderId: string;
  gatewayOrderId: string;
  packId: TierId;
  packName: string;
  amount: number;
  buyerEmail: string;
  iat: string;
}

const FAMGATEWAY_BASE_URL = 'https://famgateway.in';
const ALLOWED_PACKS: readonly TierId[] = ['startup', 'standard', 'creator', 'pro', 'premium'];
const encoder = new TextEncoder();

function isValidPackId(value: unknown): value is TierId {
  return typeof value === 'string' && ALLOWED_PACKS.includes(value as TierId);
}

function isValidOrderId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_\-]{6,64}$/.test(value);
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  let diff = 0;
  for (let i = 0; i < aHex.length; i += 1) {
    diff |= aHex.charCodeAt(i) ^ bHex.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return toHex(sig).toLowerCase();
}

function buildCorsHeaders(request: Request, appUrl?: string): Record<string, string> {
  const origin = request.headers.get('origin') ?? undefined;
  if (isAllowedPaymentCorsOrigin(origin, appUrl)) {
    return {
      'Access-Control-Allow-Origin': origin!,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };
  }
  return {};
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...corsHeaders,
    },
  });
}

function buildReceiptMessage(fields: {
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

async function signSessionToken(payload: WorkerOrderTokenPayload, secret: string): Promise<string> {
  const raw = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  const sig = await hmacSha256Hex(secret, `session:${raw}`);
  return `${raw}.${sig}`;
}

async function verifySessionToken(
  token: string,
  expectedOrderId: string,
  secret: string,
): Promise<WorkerOrderTokenPayload | null> {
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const raw = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sig)) return null;
  const expectedSig = await hmacSha256Hex(secret, `session:${raw}`);
  if (!timingSafeHexEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(escape(atob(raw)))) as WorkerOrderTokenPayload;
    if (parsed.orderId !== expectedOrderId || !isValidPackId(parsed.packId)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const cors = buildCorsHeaders(request, env.APP_URL);

    if (!url.pathname.startsWith('/api/')) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get('content-type') || '';
      const isServiceWorkerAsset =
        url.pathname === '/sw.js' || url.pathname === '/registerSW.js';
      if (contentType.includes('text/html') && request.method === 'GET') {
        const html = await assetResponse.text();
        const rewritten = injectOriginSeoMeta(html, url.origin);
        const headers = new Headers(assetResponse.headers);
        headers.delete('content-length');
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        return new Response(rewritten, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      if (isServiceWorkerAsset) {
        const headers = new Headers(assetResponse.headers);
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return assetResponse;
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const secret = (env.FAMGATEWAY_SECRET_KEY ?? '').trim();

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'educash-cloudflare-worker' }, 200, cors);
    }

    if (url.pathname === '/api/payments/config' && request.method === 'GET') {
      return jsonResponse(
        {
          provider: 'FamGateway UPI',
          gatewayConfigured: Boolean(secret),
          packs: COMMISSION_TIERS.map((t) => ({
            id: t.id,
            packName: t.packName,
            packagePrice: t.packagePrice,
            commissionPercent: t.commissionPercent,
          })),
        },
        200,
        cors,
      );
    }

    if (url.pathname === '/api/payments/create-order' && request.method === 'POST') {
      if (!secret) {
        return jsonResponse(
          {
            ok: false,
            error: 'FAMGATEWAY_SECRET_KEY is not configured in Cloudflare Worker Secrets.',
          },
          503,
          cors,
        );
      }

      try {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        if (!isValidPackId(body.packId)) {
          return jsonResponse({ ok: false, error: 'Invalid course pack selected.' }, 400, cors);
        }
        const rawName = String(body.buyerName ?? '').trim().slice(0, 80);
        const nameError = validateFullName(rawName);
        if (nameError) {
          return jsonResponse({ ok: false, error: nameError }, 400, cors);
        }
        const buyerName = normalizeFullName(rawName);
        const buyerEmail = String(body.buyerEmail ?? '').trim().toLowerCase().slice(0, 120);
        const rawPhone = String(body.buyerPhone ?? '');
        const phoneError = validateIndianPhone(rawPhone);
        if (phoneError) {
          return jsonResponse({ ok: false, error: phoneError }, 400, cors);
        }
        const buyerPhone = normalizeIndianPhone(rawPhone);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
          return jsonResponse({ ok: false, error: 'Valid email address is required for payment.' }, 400, cors);
        }

        const packId: TierId = body.packId;
        const tier = getTierById(packId);
        const payableAmount = tier.packagePrice;
        const packName = tier.packName;
        const buyerUid =
          typeof body.userId === 'string' && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.userId)
            ? body.userId
            : `USR-${Date.now().toString(36).toUpperCase()}`;
        const referredByUid =
          typeof body.referredByUid === 'string' && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.referredByUid)
            ? body.referredByUid
            : null;
        const passiveReferrerUid =
          typeof body.passiveReferrerUid === 'string' && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.passiveReferrerUid)
            ? body.passiveReferrerUid
            : null;
        const referrerTierId: TierId | null = isValidPackId(body.referrerTierId) ? body.referrerTierId : null;

        const orderId = `FAM-${Date.now().toString(36).toUpperCase()}-${Math.random()
          .toString(36)
          .slice(2, 6)
          .toUpperCase()}`;

        const settlement = routePurchaseFunds({
          orderId,
          userId: buyerUid,
          buyerName,
          packId,
          referredBy: referredByUid,
          referrerTierId,
          passiveReferrerUid,
        });

        const baseUrl = (env.APP_URL ?? url.origin).replace(/\/+$/, '');
        const upstreamRes = await fetch(`${FAMGATEWAY_BASE_URL}/api/create-order`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Api-Key': secret,
          },
          body: JSON.stringify({
            order_id: orderId,
            amount: payableAmount,
            customer_name: buyerName,
            customer_email: buyerEmail,
            customer_mobile: buyerPhone,
            redirect_url: `${baseUrl}/?order_id=${encodeURIComponent(orderId)}`,
            callback_url: `${baseUrl}/api/payments/webhook`,
            remark1: packId,
            remark2: referredByUid || 'DIRECT',
          }),
        });

        const rawText = await upstreamRes.text();
        let upstreamJson: Record<string, unknown> = {};
        try {
          upstreamJson = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          upstreamJson = {};
        }

        if (
          !upstreamRes.ok ||
          !(upstreamJson.status === true || upstreamJson.status === 'success' || upstreamJson.result)
        ) {
          const upstreamError =
            typeof upstreamJson.message === 'string' && upstreamJson.message
              ? upstreamJson.message
              : 'FamGateway could not initialize this payment order. Please try again.';
          return jsonResponse({ ok: false, error: upstreamError }, 502, cors);
        }

        const resultObj = (upstreamJson.result ?? upstreamJson.data ?? upstreamJson) as Record<string, unknown>;
        const gatewayOrderId =
          typeof resultObj.order_id === 'string' && resultObj.order_id.trim()
            ? resultObj.order_id.trim()
            : orderId;
        const upiIntent =
          typeof resultObj.upi_intent === 'string' && resultObj.upi_intent.startsWith('upi://')
            ? resultObj.upi_intent
            : `upi://pay?pa=educash.academy@fam&pn=EduCash%20Academy&tr=${encodeURIComponent(
                orderId,
              )}&tn=${encodeURIComponent(packName)}&am=${payableAmount}&cu=INR`;

        let checkoutUrl: string | null = null;
        if (typeof resultObj.payment_url === 'string' && resultObj.payment_url.startsWith('https://')) {
          checkoutUrl = resultObj.payment_url;
        } else if (typeof resultObj.checkout_url === 'string' && resultObj.checkout_url.startsWith('https://')) {
          checkoutUrl = resultObj.checkout_url;
        }

        const svg = await QRCode.toString(upiIntent, {
          type: 'svg',
          width: 240,
          margin: 2,
          color: { dark: '#111827', light: '#FFFFFF' },
        });
        const qrDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        const sessionToken = await signSessionToken(
          {
            orderId,
            gatewayOrderId,
            packId,
            packName,
            amount: payableAmount,
            buyerEmail,
            iat: new Date().toISOString(),
          },
          secret,
        );

        return jsonResponse(
          {
            ok: true,
            orderId,
            gatewayOrderId,
            packId,
            packName,
            amount: payableAmount,
            mode: 'live',
            status: 'PENDING',
            upiIntent,
            checkoutUrl,
            qrDataUrl,
            sessionToken,
            referralCredited: !settlement.isDirectFounderSale,
          },
          200,
          cors,
        );
      } catch {
        return jsonResponse(
          { ok: false, error: 'Unable to reach FamGateway payment service. Please try again in a moment.' },
          502,
          cors,
        );
      }
    }

    if (url.pathname === '/api/payments/verify-order' && request.method === 'GET') {
      if (!secret) {
        return jsonResponse({ ok: false, error: 'Payment gateway not configured.' }, 503, cors);
      }
      const orderId = url.searchParams.get('orderId') ?? '';
      const token = url.searchParams.get('token') ?? '';
      if (!isValidOrderId(orderId)) {
        return jsonResponse({ ok: false, error: 'Invalid orderId parameter.' }, 400, cors);
      }

      const tokenSession = token ? await verifySessionToken(token, orderId, secret) : null;
      if (!tokenSession) {
        return jsonResponse({ ok: false, error: 'Order session token missing or invalid.' }, 404, cors);
      }

      let status: 'PENDING' | 'SUCCESS' | 'FAILED' = 'PENDING';
      let utrNumber: string | null = null;
      try {
        const remoteId = tokenSession.gatewayOrderId || tokenSession.orderId;
        const verifyRes = await fetch(
          `${FAMGATEWAY_BASE_URL}/api/verify-order.php?order_id=${encodeURIComponent(remoteId)}`,
          {
            method: 'GET',
            headers: { 'X-Api-Key': secret },
          },
        );
        const data = (await verifyRes.json().catch(() => ({}))) as Record<string, unknown>;
        const resultObj = (data.result ?? data.data ?? data) as Record<string, unknown>;
        const remoteStatus = String(resultObj.status ?? data.status ?? '').toUpperCase();
        const remoteAmountRaw = resultObj.amount ?? data.amount;
        const remoteAmount =
          remoteAmountRaw !== undefined && remoteAmountRaw !== null && remoteAmountRaw !== ''
            ? Number(remoteAmountRaw)
            : tokenSession.amount;

        if (
          (remoteStatus === 'SUCCESS' || remoteStatus === 'COMPLETED' || remoteStatus === 'PAID') &&
          Number.isFinite(remoteAmount) &&
          remoteAmount >= tokenSession.amount
        ) {
          status = 'SUCCESS';
          utrNumber = resultObj.utr
            ? String(resultObj.utr).slice(0, 40)
            : `UTR${Date.now().toString().slice(-8)}`;
        } else if (remoteStatus === 'FAILED' || remoteStatus === 'EXPIRED') {
          status = 'FAILED';
        }
      } catch {
        status = 'PENDING';
      }

      let paymentReceipt = null;
      if (status === 'SUCCESS') {
        const cleanUtr = (utrNumber ?? tokenSession.orderId).trim().slice(0, 64);
        const issuedAt = new Date().toISOString();
        const sig = await hmacSha256Hex(
          secret,
          buildReceiptMessage({
            orderId: tokenSession.orderId,
            packId: tokenSession.packId,
            amount: tokenSession.amount,
            utrNumber: cleanUtr,
            buyerEmail: tokenSession.buyerEmail,
            issuedAt,
          }),
        );
        paymentReceipt = {
          orderId: tokenSession.orderId,
          packId: tokenSession.packId,
          amount: tokenSession.amount,
          utrNumber: cleanUtr,
          buyerEmail: tokenSession.buyerEmail,
          issuedAt,
          sig,
        };
      }

      return jsonResponse(
        {
          ok: true,
          orderId: tokenSession.orderId,
          packId: tokenSession.packId,
          packName: tokenSession.packName,
          amount: tokenSession.amount,
          mode: 'live',
          status,
          utrNumber,
          paymentReceipt,
        },
        200,
        cors,
      );
    }

    if (url.pathname === '/api/payments/validate-receipt' && request.method === 'POST') {
      if (!secret) {
        return jsonResponse({ ok: false, verified: false, error: 'Payment gateway not configured.' }, 503, cors);
      }

      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
      const packId = body.packId;
      const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim().toLowerCase() : '';
      const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
      const receipt = body.receipt as Record<string, unknown> | undefined;

      if (
        !isValidOrderId(orderId) ||
        !isValidPackId(packId) ||
        !uid ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail) ||
        !receipt ||
        typeof receipt !== 'object'
      ) {
        return jsonResponse({ ok: false, verified: false, error: 'Missing order verification fields.' }, 400, cors);
      }

      const rOrderId = typeof receipt.orderId === 'string' ? receipt.orderId.trim() : '';
      const rPackId = receipt.packId;
      const rAmount = typeof receipt.amount === 'number' ? Math.floor(receipt.amount) : NaN;
      const rUtr = typeof receipt.utrNumber === 'string' ? receipt.utrNumber.trim() : '';
      const rEmail = typeof receipt.buyerEmail === 'string' ? receipt.buyerEmail.trim().toLowerCase() : '';
      const rIssuedAt = typeof receipt.issuedAt === 'string' ? receipt.issuedAt.trim() : '';
      const rSig = typeof receipt.sig === 'string' ? receipt.sig.trim().toLowerCase() : '';

      const canonicalPack = getTierById(packId);
      if (
        rOrderId !== orderId ||
        rPackId !== packId ||
        rAmount !== canonicalPack.packagePrice ||
        !rUtr ||
        !rEmail ||
        rEmail !== buyerEmail ||
        !/^[a-f0-9]{64}$/.test(rSig)
      ) {
        return jsonResponse({ ok: false, verified: false, error: 'Receipt mismatch or invalid payload.' }, 403, cors);
      }

      const issuedMs = Date.parse(rIssuedAt);
      const nowMs = Date.now();
      if (!Number.isFinite(issuedMs) || issuedMs > nowMs + 60_000 || nowMs - issuedMs > 24 * 60 * 60 * 1000) {
        return jsonResponse({ ok: false, verified: false, error: 'Payment receipt expired.' }, 403, cors);
      }

      const expectedSig = await hmacSha256Hex(
        secret,
        buildReceiptMessage({
          orderId: rOrderId,
          packId,
          amount: rAmount,
          utrNumber: rUtr,
          buyerEmail: rEmail,
          issuedAt: rIssuedAt,
        }),
      );
      if (!timingSafeHexEqual(rSig, expectedSig)) {
        return jsonResponse({ ok: false, verified: false, error: 'Payment receipt signature invalid.' }, 403, cors);
      }

      return jsonResponse(
        {
          ok: true,
          verified: true,
          orderId: rOrderId,
          packId,
          amount: rAmount,
          utrNumber: rUtr,
        },
        200,
        cors,
      );
    }

    if (url.pathname === '/api/payments/webhook' && request.method === 'POST') {
      if (!secret) {
        return jsonResponse({ ok: false, error: 'Gateway webhook secret not configured.' }, 503, cors);
      }
      const rawText = await request.text();
      const sigHeader = (request.headers.get('X-FamGateway-Signature') || '').replace(/^sha256=/i, '').trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(sigHeader)) {
        return jsonResponse({ ok: false, error: 'Invalid webhook signature.' }, 401, cors);
      }
      const expected = await hmacSha256Hex(secret, rawText);
      if (!timingSafeHexEqual(sigHeader, expected)) {
        return jsonResponse({ ok: false, error: 'Invalid webhook signature.' }, 401, cors);
      }
      return jsonResponse({ ok: true }, 200, cors);
    }

    return jsonResponse({ ok: false, error: 'API route not found.' }, 404, cors);
  },
};
