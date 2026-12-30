import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { GoogleGenAI } from '@google/genai';
import type { TierId } from './src/utils/affiliateEngine';
import {
  verifyFirebaseAdminBearerHeader,
  verifyFirebaseUserBearerHeader,
} from './src/utils/adminAuth';
import { buildFallbackPracticeQuiz } from './src/utils/adminWorkspace';
import {
  normalizeFullName,
  normalizeIndianPhone,
  validateFullName,
  validateIndianPhone,
} from './src/utils/authValidation';
import {
  buildServerOrderSettlement,
  createPaymentReceipt,
  getCanonicalPackCatalog,
  isValidOrderIdParam,
  isValidPackId,
  verifyFamGatewaySignature,
  verifyPaymentReceipt,
} from './src/utils/famGateway';
import { isAllowedPaymentCorsOrigin } from './src/utils/paymentClient';
import { injectOriginSeoMeta, resolvePublicOriginFromHeaders } from './src/utils/seoMetadata';

dotenv.config();
try {
  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    for (const key of ['FAMGATEWAY_SECRET_KEY', 'GEMINI_API_KEY', 'APP_URL'] as const) {
      const existingVal = (process.env[key] ?? '').trim();
      const fileVal = (parsed[key] ?? '').trim();
      if (!existingVal && fileVal) {
        process.env[key] = fileVal;
      }
    }
  }
} catch {
  // Ignore local .env read fallback issues when running purely from host Secrets
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FAMGATEWAY_BASE_URL = 'https://famgateway.in';
const MAX_CACHED_ORDERS = 5000;
const RATE_WINDOW_MS = 10 * 60 * 1000;

interface GatewayOrderSession {
  orderId: string;
  gatewayOrderId: string;
  packId: TierId;
  packName: string;
  amount: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  referredByUid: string | null;
  passiveReferrerUid: string | null;
  referrerTierId: TierId | null;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  utrNumber: string | null;
  upiIntent: string;
  checkoutUrl: string | null;
  qrDataUrl: string;
  createdAt: string;
  settled: ReturnType<typeof buildServerOrderSettlement>['settlement'];
}

// Ephemeral in-memory order & receipt redemption tracking scoped to server process
const gatewayOrders = new Map<string, GatewayOrderSession>();
const redeemedOrderToUid = new Map<string, string>();
const ipHits = new Map<string, { count: number; resetAt: number }>();

function getFamGatewaySecret(): string {
  return (process.env.FAMGATEWAY_SECRET_KEY ?? '').trim();
}

function getAppBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const rawProto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const proto = String(Array.isArray(rawProto) ? rawProto[0] : rawProto)
    .split(',')[0]
    .trim() || 'https';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function checkRateLimit(key: string, maxHits: number): boolean {
  const now = Date.now();
  const entry = ipHits.get(key);
  if (!entry || entry.resetAt <= now) {
    ipHits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (ipHits.size > 5000) {
      const oldestKey = ipHits.keys().next().value;
      if (oldestKey) ipHits.delete(oldestKey);
    }
    return true;
  }
  if (entry.count >= maxHits) {
    return false;
  }
  entry.count += 1;
  return true;
}

function storeGatewayOrder(orderId: string, session: GatewayOrderSession): void {
  if (gatewayOrders.size >= MAX_CACHED_ORDERS && !gatewayOrders.has(orderId)) {
    const oldestKey = gatewayOrders.keys().next().value;
    if (oldestKey) gatewayOrders.delete(oldestKey);
  }
  gatewayOrders.set(orderId, session);
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body parser specifically for HMAC webhook verification before JSON middleware
  app.post(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      const secret = getFamGatewaySecret();
      if (!secret) {
        return res.status(503).json({ ok: false, error: 'Gateway webhook secret not configured.' });
      }

      const rawBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));

      const signature = req.header('X-FamGateway-Signature') || req.header('x-famgateway-signature');
      if (!verifyFamGatewaySignature(rawBuffer, signature, secret)) {
        return res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      }

      try {
        const event = JSON.parse(rawBuffer.toString('utf8')) as {
          order_id?: string;
          status?: string;
          utr?: string;
          amount?: number | string;
        };
        const orderId = String(event.order_id ?? '');
        if (!isValidOrderIdParam(orderId)) {
          return res.status(400).json({ ok: false, error: 'Invalid order_id in webhook.' });
        }

        const existing =
          gatewayOrders.get(orderId) ??
          Array.from(gatewayOrders.values()).find((s) => s.gatewayOrderId === orderId);
        if (existing) {
          const normalizedStatus = String(event.status ?? '').toUpperCase();
          const eventAmount = event.amount !== undefined ? Number(event.amount) : existing.amount;
          if (
            (normalizedStatus === 'SUCCESS' || normalizedStatus === 'COMPLETED' || normalizedStatus === 'PAID') &&
            Number.isFinite(eventAmount) &&
            eventAmount >= existing.amount
          ) {
            existing.status = 'SUCCESS';
            existing.utrNumber = event.utr ? String(event.utr).slice(0, 40) : existing.utrNumber;
          } else if (normalizedStatus === 'FAILED' || normalizedStatus === 'EXPIRED') {
            existing.status = 'FAILED';
          }
          gatewayOrders.set(existing.orderId, existing);
        }

        return res.json({ ok: true });
      } catch {
        return res.status(400).json({ ok: false, error: 'Malformed webhook payload.' });
      }
    },
  );

  // Security & no-store headers on API routes + strict CORS allowlist for payment routes
  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    return next();
  });

  app.use(['/api/payments', '/api/health'], (req: Request, res: Response, next) => {
    const origin = req.header('origin');
    if (isAllowedPaymentCorsOrigin(origin, process.env.APP_URL)) {
      res.setHeader('Access-Control-Allow-Origin', origin!);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'educash-server' });
  });

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json({
      provider: 'FamGateway UPI',
      gatewayConfigured: Boolean(getFamGatewaySecret()),
      packs: getCanonicalPackCatalog(),
    });
  });

  /**
   * Server-authoritative FamGateway order creation (strictly fail-closed).
   * Rejects requests when FAMGATEWAY_SECRET_KEY is missing or upstream FamGateway fails.
   */
  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`create:${clientIp}`, 30)) {
      return res.status(429).json({
        ok: false,
        error: 'Too many checkout attempts. Please wait a few minutes before retrying.',
      });
    }

    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({
        ok: false,
        error:
          'Payment gateway is not configured on the server. Enrollment requires verified FamGateway payment.',
      });
    }

    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (!isValidPackId(body.packId)) {
        return res.status(400).json({ ok: false, error: 'Invalid course pack selected.' });
      }

      const rawBuyerName = String(body.buyerName ?? '').trim().slice(0, 80);
      const nameError = validateFullName(rawBuyerName);
      if (nameError) {
        return res.status(400).json({ ok: false, error: nameError });
      }
      const buyerName = normalizeFullName(rawBuyerName);
      const buyerEmail = String(body.buyerEmail ?? '').trim().toLowerCase().slice(0, 120);
      const rawPhone = String(body.buyerPhone ?? '');
      const phoneError = validateIndianPhone(rawPhone);
      if (phoneError) {
        return res.status(400).json({ ok: false, error: phoneError });
      }
      const buyerPhone = normalizeIndianPhone(rawPhone);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
        return res.status(400).json({ ok: false, error: 'Valid email address is required for payment.' });
      }

      const packId: TierId = body.packId;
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
      const referrerTierId: TierId | null = isValidPackId(body.referrerTierId)
        ? body.referrerTierId
        : null;

      const orderId = `FAM-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const { payableAmount, packName, settlement } = buildServerOrderSettlement({
        orderId,
        userId: buyerUid,
        buyerName,
        packId,
        referredByUid,
        referrerTierId,
        passiveReferrerUid,
      });

      const appBaseUrl = getAppBaseUrl(req);
      let upiIntent = `upi://pay?pa=educash.academy@fam&pn=EduCash%20Academy&tr=${encodeURIComponent(
        orderId,
      )}&tn=${encodeURIComponent(packName)}&am=${payableAmount}&cu=INR`;
      let checkoutUrl: string | null = null;

      const upstreamRes = await fetch(`${FAMGATEWAY_BASE_URL}/api/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': secret,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          order_id: orderId,
          amount: payableAmount,
          customer_name: buyerName,
          customer_email: buyerEmail,
          customer_mobile: buyerPhone,
          redirect_url: `${appBaseUrl}/?order_id=${encodeURIComponent(orderId)}`,
          callback_url: `${appBaseUrl}/api/payments/webhook`,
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

      if (!upstreamRes.ok || !(upstreamJson.status === true || upstreamJson.status === 'success' || upstreamJson.result)) {
        const upstreamError =
          typeof upstreamJson.message === 'string' && upstreamJson.message
            ? upstreamJson.message
            : 'FamGateway could not initialize this payment order. Please try again.';
        return res.status(502).json({ ok: false, error: upstreamError });
      }

      const resultObj = (upstreamJson.result ?? upstreamJson.data ?? upstreamJson) as Record<string, unknown>;
      const gatewayOrderId =
        typeof resultObj.order_id === 'string' && resultObj.order_id.trim()
          ? resultObj.order_id.trim()
          : orderId;
      if (typeof resultObj.upi_intent === 'string' && resultObj.upi_intent.startsWith('upi://')) {
        upiIntent = resultObj.upi_intent;
      }
      if (typeof resultObj.payment_url === 'string' && resultObj.payment_url.startsWith('https://')) {
        checkoutUrl = resultObj.payment_url;
      } else if (typeof resultObj.checkout_url === 'string' && resultObj.checkout_url.startsWith('https://')) {
        checkoutUrl = resultObj.checkout_url;
      }

      const qrDataUrl = await QRCode.toDataURL(upiIntent, {
        width: 240,
        margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
      });

      const session: GatewayOrderSession = {
        orderId,
        gatewayOrderId,
        packId,
        packName,
        amount: payableAmount,
        buyerName,
        buyerEmail,
        buyerPhone,
        referredByUid,
        passiveReferrerUid,
        referrerTierId,
        status: 'PENDING',
        utrNumber: null,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        createdAt: new Date().toISOString(),
        settled: settlement,
      };
      storeGatewayOrder(orderId, session);

      // Customer-safe response (never exposes Founder margin breakdown or secrets)
      return res.json({
        ok: true,
        orderId,
        gatewayOrderId,
        packId,
        packName,
        amount: payableAmount,
        mode: 'live',
        status: session.status,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        referralCredited: !settlement.isDirectFounderSale,
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: 'Unable to reach FamGateway payment service. Please try again in a moment.',
      });
    }
  });

  app.get('/api/payments/verify-order', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`verify:${clientIp}`, 90)) {
      return res.status(429).json({ ok: false, error: 'Too many verification checks. Please wait briefly.' });
    }

    const orderId = String(req.query.orderId ?? '');
    if (!isValidOrderIdParam(orderId)) {
      return res.status(400).json({ ok: false, error: 'Invalid orderId parameter.' });
    }

    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({ ok: false, error: 'Payment gateway not configured.' });
    }

    const session = gatewayOrders.get(orderId);
    if (!session) {
      return res.status(404).json({ ok: false, error: 'Order session not found.' });
    }

    if (session.status !== 'SUCCESS') {
      try {
        const remoteOrderId = session.gatewayOrderId || session.orderId;
        const verifyRes = await fetch(
          `${FAMGATEWAY_BASE_URL}/api/verify-order.php?order_id=${encodeURIComponent(remoteOrderId)}`,
          {
            method: 'GET',
            headers: {
              'X-Api-Key': secret,
            },
            signal: AbortSignal.timeout(10000),
          },
        );
        const data = (await verifyRes.json().catch(() => ({}))) as Record<string, unknown>;
        const resultObj = (data.result ?? data.data ?? data) as Record<string, unknown>;
        const remoteStatus = String(resultObj.status ?? data.status ?? '').toUpperCase();
        const remoteAmountRaw = resultObj.amount ?? data.amount;
        const remoteAmount =
          remoteAmountRaw !== undefined && remoteAmountRaw !== null && remoteAmountRaw !== ''
            ? Number(remoteAmountRaw)
            : session.amount;

        if (
          (remoteStatus === 'SUCCESS' || remoteStatus === 'COMPLETED' || remoteStatus === 'PAID') &&
          Number.isFinite(remoteAmount) &&
          remoteAmount >= session.amount
        ) {
          session.status = 'SUCCESS';
          session.utrNumber = resultObj.utr
            ? String(resultObj.utr).slice(0, 40)
            : `UTR${Date.now().toString().slice(-8)}`;
          gatewayOrders.set(orderId, session);
        } else if (remoteStatus === 'FAILED' || remoteStatus === 'EXPIRED') {
          session.status = 'FAILED';
          gatewayOrders.set(orderId, session);
        }
      } catch {
        // Keep current session status on transient upstream failure (remains PENDING, never SUCCESS)
      }
    }

    const paymentReceipt =
      session.status === 'SUCCESS'
        ? createPaymentReceipt({
            orderId: session.orderId,
            packId: session.packId,
            amount: session.amount,
            utrNumber: session.utrNumber ?? session.orderId,
            buyerEmail: session.buyerEmail,
            secretKey: secret,
          })
        : null;

    return res.json({
      ok: true,
      orderId: session.orderId,
      packId: session.packId,
      packName: session.packName,
      amount: session.amount,
      mode: 'live',
      status: session.status,
      utrNumber: session.utrNumber,
      paymentReceipt,
    });
  });

  /**
   * Validates a server-signed FamGateway receipt before finalizing user enrollment.
   * Prevents direct onboarding calls or receipt reuse across accounts.
   */
  app.post('/api/payments/validate-receipt', async (req: Request, res: Response) => {
    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({
        ok: false,
        verified: false,
        error: 'Payment gateway not configured on server.',
      });
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const packId = body.packId;
    const buyerEmail = typeof body.buyerEmail === 'string' ? body.buyerEmail.trim().toLowerCase() : '';
    const uid = typeof body.uid === 'string' ? body.uid.trim() : '';

    if (
      !isValidOrderIdParam(orderId) ||
      !isValidPackId(packId) ||
      !uid ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)
    ) {
      return res.status(400).json({ ok: false, verified: false, error: 'Missing order verification fields.' });
    }

    const authHeader = req.header('authorization');
    if (authHeader) {
      const tokenCheck = await verifyFirebaseUserBearerHeader(authHeader);
      if (!tokenCheck.ok) {
        return res.status(tokenCheck.status).json({ ok: false, verified: false, error: tokenCheck.error });
      }
      if (tokenCheck.uid !== uid || (tokenCheck.email && tokenCheck.email !== buyerEmail)) {
        return res.status(403).json({
          ok: false,
          verified: false,
          error: 'Signed-in account does not match receipt buyer identity.',
        });
      }
    }

    const check = verifyPaymentReceipt(body.receipt, secret, {
      orderId,
      packId,
      buyerEmail,
    });
    if (!check.ok) {
      return res.status(403).json({ ok: false, verified: false, error: check.error });
    }

    const session = gatewayOrders.get(orderId);
    if (session && session.status !== 'SUCCESS') {
      return res.status(403).json({
        ok: false,
        verified: false,
        error: 'Payment order has not been confirmed by FamGateway.',
      });
    }

    const existingRedeemer = redeemedOrderToUid.get(orderId);
    if (existingRedeemer && existingRedeemer !== uid) {
      return res.status(409).json({
        ok: false,
        verified: false,
        error: 'This FamGateway payment has already been used for another account.',
      });
    }
    redeemedOrderToUid.set(orderId, uid);
    if (redeemedOrderToUid.size > MAX_CACHED_ORDERS) {
      const oldestKey = redeemedOrderToUid.keys().next().value;
      if (oldestKey) redeemedOrderToUid.delete(oldestKey);
    }

    return res.json({
      ok: true,
      verified: true,
      orderId: check.payload.orderId,
      packId: check.payload.packId,
      amount: check.payload.amount,
      utrNumber: check.payload.utrNumber,
    });
  });

  // Strict Server-Side Admin API Guard (verifies signed Firebase JWT + verified Founder email)
  const requireAdminAuth = async (
    req: Request,
    res: Response,
    next: () => void,
  ) => {
    const authResult = await verifyFirebaseAdminBearerHeader(req.header('authorization'));
    if (!authResult.ok) {
      return res.status(authResult.status).json({ ok: false, error: authResult.error });
    }
    (req as Request & { adminUser?: { uid: string; email: string } }).adminUser = {
      uid: authResult.uid,
      email: authResult.email,
    };
    return next();
  };

  app.get('/api/admin/session', requireAdminAuth, (req: Request, res: Response) => {
    const adminUser = (req as Request & { adminUser?: { uid: string; email: string } }).adminUser;
    return res.json({ ok: true, isAdmin: true, adminUser });
  });

  app.post('/api/admin/generate-quiz', requireAdminAuth, async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const courseTitle = String(body.courseTitle ?? '').trim().slice(0, 140);
    const modules = Array.isArray(body.modules)
      ? body.modules.map((m) => String(m).trim().slice(0, 120)).filter(Boolean).slice(0, 12)
      : [];

    if (courseTitle.length < 3) {
      return res.status(400).json({ ok: false, error: 'Course title is required to generate a practice quiz.' });
    }

    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      return res.json({
        ok: true,
        source: 'curriculum-engine',
        questions: buildFallbackPracticeQuiz(courseTitle, modules),
      });
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You generate concise, practical 3-question multiple-choice quizzes for an Indian digital skills and affiliate marketing EdTech platform called EduCash. Return crisp, accurate questions.',
        input: `Course: ${courseTitle}\nModules: ${modules.join(', ') || 'Core Fundamentals'}\nGenerate 3 multiple-choice questions with 4 options each, correctIndex (0-3), and a 1-sentence explanation.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
      });

      const raw = interaction.output_text?.trim() || '[]';
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ ok: true, source: 'gemini-ai', questions: parsed.slice(0, 5) });
      }
      return res.json({
        ok: true,
        source: 'curriculum-engine',
        questions: buildFallbackPracticeQuiz(courseTitle, modules),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Quiz generation failed.';
      return res.status(502).json({ ok: false, error: message });
    }
  });

  const cliPortArg = (() => {
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === '--port' && argv[i + 1]) {
        const parsed = Number(argv[i + 1]);
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      } else if (arg.startsWith('--port=')) {
        const parsed = Number(arg.slice('--port='.length));
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      }
    }
    return null;
  })();

  const envPort = Number(process.env.PORT);
  const port =
    cliPortArg ??
    (process.env.NODE_ENV !== 'production' && envPort === 8080
      ? 3000
      : Number.isInteger(envPort) && envPort > 0
        ? envPort
        : 3000);

  const cliHostArg = (() => {
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === '--host' && argv[i + 1]) return argv[i + 1];
      if (arg.startsWith('--host=')) return arg.slice('--host='.length);
    }
    return null;
  })();
  const host = cliHostArg || '0.0.0.0';

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const hmrOption = disableHmr ? false : { server: httpServer };
    let viteMiddleware: express.RequestHandler | null = null;
    const viteReady = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: hmrOption,
            ...(disableHmr ? { ws: false } : {}),
          },
          plugins: disableHmr
            ? [
                {
                  name: 'disable-hmr-websocket-connect',
                  enforce: 'post',
                  transform(code: string, id: string) {
                    if (id.includes('vite/dist/client/client.mjs')) {
                      return code.replace(
                        /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                        'let wsTransport = { connect() {}, disconnect() {}, send() {} };',
                      );
                    }
                    return undefined;
                  },
                },
              ]
            : undefined,
          appType: 'spa',
        }),
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares;
      })
      .catch((err) => {
        console.error('Failed to initialize Vite dev middleware:', err);
        process.exit(1);
      });

    app.use(async (req, res, next) => {
      if (!viteMiddleware) {
        await viteReady;
      }
      if (viteMiddleware) {
        return viteMiddleware(req, res, next);
      }
      return next();
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (path.basename(filePath) === 'sw.js' || path.basename(filePath) === 'registerSW.js') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (path.basename(filePath) === 'og-share.jpg') {
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      }),
    );
    app.get('*', (req: Request, res: Response) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
        const publicOrigin = resolvePublicOriginFromHeaders({
          appUrl: process.env.APP_URL,
          forwardedHost: req.headers['x-forwarded-host'],
          host: req.get('host'),
          forwardedProto: req.headers['x-forwarded-proto'],
          protocol: req.protocol,
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(injectOriginSeoMeta(rawHtml, publicOrigin));
      }
      return res.status(404).send('Build output not found.');
    });
  }

  httpServer.on('error', (err) => {
    console.error(`EduCash server failed to listen on ${host}:${port}:`, err);
    process.exit(1);
  });

  httpServer.listen(port, host, () => {
    console.log(`EduCash server listening on http://${host}:${port}`);
  });
}

createApp().catch((err) => {
  console.error('EduCash server startup error:', err);
  process.exit(1);
});
