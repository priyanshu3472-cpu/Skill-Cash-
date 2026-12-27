// server.ts
import "dotenv/config";
import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { GoogleGenAI } from "@google/genai";

// src/utils/adminAuth.ts
import crypto from "node:crypto";
var ADMIN_FOUNDER_EMAIL = "priyanshu3472@gmail.com";
var FIREBASE_PROJECT_ID = "optical-pulsar-q6vp2";
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = null;
function base64UrlToBuffer(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - normalized.length % 4) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}
function decodeJwtSegments(token) {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString("utf8"));
    const claims = JSON.parse(base64UrlToBuffer(parts[1]).toString("utf8"));
    const signature = base64UrlToBuffer(parts[2]);
    return {
      header,
      claims,
      signingInput: `${parts[0]}.${parts[1]}`,
      signature
    };
  } catch {
    return null;
  }
}
function validateFirebaseAdminClaims(claims, options) {
  const projectId = options?.projectId ?? FIREBASE_PROJECT_ID;
  const adminEmail = (options?.adminEmail ?? ADMIN_FOUNDER_EMAIL).trim().toLowerCase();
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1e3);
  const uid = String(claims.sub || claims.user_id || "").trim();
  if (!uid) {
    return { ok: false, status: 401, error: "Token missing authenticated user ID." };
  }
  if (claims.aud !== projectId) {
    return { ok: false, status: 401, error: "Token audience does not match EduCash Firebase project." };
  }
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    return { ok: false, status: 401, error: "Token issuer invalid." };
  }
  if (typeof claims.exp !== "number" || claims.exp <= nowSeconds) {
    return { ok: false, status: 401, error: "Authentication token expired." };
  }
  if (typeof claims.iat !== "number" || claims.iat > nowSeconds + 300) {
    return { ok: false, status: 401, error: "Authentication token issued-at timestamp invalid." };
  }
  const email = String(claims.email ?? "").trim().toLowerCase();
  if (!claims.email_verified) {
    return { ok: false, status: 403, error: "Verified email required for Admin API access." };
  }
  if (email !== adminEmail) {
    return { ok: false, status: 403, error: "Forbidden: Super Admin privileges required." };
  }
  return { ok: true, uid, email };
}
function verifySignedJwtWithCert(token, certMap, options) {
  const decoded = decodeJwtSegments(token);
  if (!decoded) {
    return { ok: false, status: 401, error: "Malformed Bearer token." };
  }
  if (decoded.header.alg !== "RS256" || !decoded.header.kid) {
    return { ok: false, status: 401, error: "Unsupported token algorithm or missing key ID." };
  }
  const pem = certMap[decoded.header.kid];
  if (!pem) {
    return { ok: false, status: 401, error: "Signing certificate not recognized for token." };
  }
  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(decoded.signingInput);
    verifier.end();
    const validSig = verifier.verify(pem, decoded.signature);
    if (!validSig) {
      return { ok: false, status: 401, error: "Invalid Firebase token signature." };
    }
  } catch {
    return { ok: false, status: 401, error: "Failed to verify Firebase token signature." };
  }
  return validateFirebaseAdminClaims(decoded.claims, options);
}
async function fetchGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(8e3) });
  if (!res.ok) {
    throw new Error("Unable to fetch Firebase public verification certificates.");
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1e3 : 3e5;
  const certs = await res.json();
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}
async function verifyFirebaseAdminBearerHeader(authHeader) {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Missing Authorization Bearer token." };
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return { ok: false, status: 401, error: "Empty Bearer token." };
  }
  try {
    const certMap = await fetchGooglePublicCerts();
    return verifySignedJwtWithCert(token, certMap);
  } catch {
    return { ok: false, status: 401, error: "Token verification temporarily unavailable." };
  }
}

// src/utils/affiliateEngine.ts
var COMMISSION_TIERS = [
  {
    id: "startup",
    name: "Startup Tier",
    shortName: "Startup",
    packName: "Startup Pack",
    packagePrice: 499,
    commissionRate: 0.55,
    commissionPercent: 55,
    perReferralAmount: 274,
    founderProtectedRate: 0.45,
    founderProtectedAmount: 225
  },
  {
    id: "standard",
    name: "Standard Tier",
    shortName: "Standard",
    packName: "Standard Pack",
    packagePrice: 2999,
    commissionRate: 0.59,
    commissionPercent: 59,
    perReferralAmount: 1769,
    founderProtectedRate: 0.41,
    founderProtectedAmount: 1230
  },
  {
    id: "creator",
    name: "Creator Wave",
    shortName: "Creator Wave",
    packName: "Creator Wave",
    packagePrice: 5999,
    commissionRate: 0.63,
    commissionPercent: 63,
    perReferralAmount: 3779,
    founderProtectedRate: 0.37,
    founderProtectedAmount: 2220
  },
  {
    id: "pro",
    name: "Pro Tier",
    shortName: "Pro",
    packName: "Pro Pack",
    packagePrice: 9999,
    commissionRate: 0.67,
    commissionPercent: 67,
    perReferralAmount: 6699,
    founderProtectedRate: 0.33,
    founderProtectedAmount: 3300
  },
  {
    id: "premium",
    name: "Premium Tier",
    shortName: "Premium",
    packName: "Premium Pack",
    packagePrice: 19999,
    commissionRate: 0.71,
    commissionPercent: 71,
    perReferralAmount: 14199,
    founderProtectedRate: 0.29,
    founderProtectedAmount: 5800
  }
];
var PASSIVE_OVERRIDE_RATE = 0.05;
function getTierById(tierId) {
  return COMMISSION_TIERS.find((t) => t.id === tierId) ?? COMMISSION_TIERS[0];
}
function calculatePerReferralRupees(packagePrice, commissionRate) {
  return Math.floor(packagePrice * commissionRate);
}
function routePurchaseFunds(params) {
  const pack = getTierById(params.packId);
  const packagePrice = Math.floor(pack.packagePrice);
  const isDirectFounderSale = params.referredBy === null;
  if (isDirectFounderSale) {
    return {
      orderId: params.orderId,
      userId: params.userId,
      buyerName: params.buyerName,
      packageName: pack.packName,
      packagePrice,
      referredBy: null,
      passiveReferrerUid: null,
      isDirectFounderSale: true,
      affiliateCommission: 0,
      passiveOverrideCommission: 0,
      founderFundAmount: packagePrice,
      referrerTierAtSale: null,
      createdAt: params.createdAt ?? (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  const activeReferrerTier = getTierById(params.referrerTierId ?? "startup");
  const directPool = calculatePerReferralRupees(packagePrice, activeReferrerTier.commissionRate);
  const founderFundAmount = packagePrice - directPool;
  const validUplineUid = params.passiveReferrerUid && params.passiveReferrerUid !== params.referredBy && params.passiveReferrerUid !== params.userId ? params.passiveReferrerUid : null;
  const passiveOverrideCommission = validUplineUid ? Math.min(directPool, calculatePerReferralRupees(packagePrice, PASSIVE_OVERRIDE_RATE)) : 0;
  const affiliateCommission = directPool - passiveOverrideCommission;
  return {
    orderId: params.orderId,
    userId: params.userId,
    buyerName: params.buyerName,
    packageName: pack.packName,
    packagePrice,
    referredBy: params.referredBy,
    passiveReferrerUid: validUplineUid,
    isDirectFounderSale: false,
    affiliateCommission,
    passiveOverrideCommission,
    founderFundAmount,
    referrerTierAtSale: activeReferrerTier.name,
    createdAt: params.createdAt ?? (/* @__PURE__ */ new Date()).toISOString()
  };
}
var INITIAL_ORDER_LEDGER = [
  routePurchaseFunds({
    orderId: "ORD-2026-1041",
    userId: "USR-SNEHA-18",
    buyerName: "Sneha Patel",
    packId: "standard",
    referredBy: "USR-RAHUL-02",
    referrerTierId: "standard",
    passiveReferrerUid: "USR-ANANYA-01",
    createdAt: "2026-12-24T14:20:00Z"
  }),
  routePurchaseFunds({
    orderId: "ORD-2026-1042",
    userId: "USR-KABIR-22",
    buyerName: "Kabir Nair",
    packId: "creator",
    referredBy: null,
    referrerTierId: null,
    createdAt: "2026-12-25T07:15:00Z"
  }),
  routePurchaseFunds({
    orderId: "ORD-2026-1043",
    userId: "USR-DEV-31",
    buyerName: "Devansh Joshi",
    packId: "pro",
    referredBy: "USR-RAHUL-02",
    referrerTierId: "standard",
    passiveReferrerUid: "USR-ANANYA-01",
    createdAt: "2026-12-25T09:40:00Z"
  })
];

// src/utils/adminWorkspace.ts
var DEFAULT_ADMIN_SETTINGS = {
  aiAutoQuizEnabled: true,
  minWithdrawalInr: 1,
  referralsRequiredToUnlock: 2,
  passiveOverridePercent: 5,
  maintenanceBanner: "",
  updatedByUid: "system",
  updatedAtIso: (/* @__PURE__ */ new Date(0)).toISOString()
};
function buildFallbackPracticeQuiz(courseTitle, modules) {
  const topicA = modules[0] || `${courseTitle} Foundations`;
  const topicB = modules[1] || `Conversion & Audience Strategy`;
  const topicC = modules[2] || `Compliance & Scaling Systems`;
  return [
    {
      question: `Which primary outcome should a learner prioritize first when mastering "${topicA}" in ${courseTitle}?`,
      options: [
        "Defining measurable conversion KPIs and audience intent before scaling traffic",
        "Publishing random unverified links without tracking attribution",
        "Skipping foundational setup and focusing solely on paid boosts",
        "Avoiding feedback loops from initial campaign metrics"
      ],
      correctIndex: 0,
      explanation: `Strong execution in ${topicA} starts with clear attribution KPIs and verified audience intent.`
    },
    {
      question: `When optimizing "${topicB}", what differentiates high-converting EduCash partners?`,
      options: [
        "Using structured problem-solution hooks paired with clear pack value matching",
        "Copy-pasting generic mass messages without context",
        "Ignoring learner objections during follow-up",
        "Promising guaranteed returns without training completion"
      ],
      correctIndex: 0,
      explanation: `Consultative value matching in ${topicB} consistently improves retention and referral trust.`
    },
    {
      question: `According to "${topicC}", how is partner sustainability protected on EduCash?`,
      options: [
        "Through transparent tier progression, verified 2-referral payout unlocks, and protected founder margins",
        "By allowing unlimited unverified withdrawals without referrals",
        "By modifying referral attribution after checkout completes",
        "Through manual offline spreadsheets instead of tracked receipts"
      ],
      correctIndex: 0,
      explanation: `EduCash protects long-term payouts using verified onboarding receipts and deterministic tier math.`
    }
  ];
}

// src/utils/authValidation.ts
var BLOCKED_DUMMY_WORDS = /* @__PURE__ */ new Set([
  "test",
  "testing",
  "demo",
  "user",
  "admin",
  "fake",
  "asdf",
  "asdfg",
  "qwerty",
  "zxcv",
  "abcd",
  "xyz",
  "null",
  "none",
  "unknown",
  "sample",
  "guest",
  "name",
  "fullname",
  "learner",
  "student"
]);
function normalizeFullName(rawName) {
  const collapsed = (rawName || "").trim().replace(/\s+/g, " ");
  if (!collapsed) return "";
  const isAllUpper = collapsed === collapsed.toUpperCase();
  const isAllLower = collapsed === collapsed.toLowerCase();
  if (!isAllUpper && !isAllLower) {
    return collapsed;
  }
  return collapsed.split(" ").map((word) => {
    if (!word) return "";
    return word[0].toUpperCase() + word.slice(1).toLowerCase();
  }).join(" ");
}
function validateFullName(rawName) {
  const trimmed = (rawName || "").trim().replace(/\s+/g, " ");
  if (!trimmed || trimmed.length < 3) {
    return "Full Name must be at least 3 characters.";
  }
  if (trimmed.length > 80) {
    return "Full Name cannot exceed 80 characters.";
  }
  if (!/^[A-Za-z][A-Za-z.'\- ]*[A-Za-z.]$/.test(trimmed)) {
    return "Full name can only contain letters (no numbers or special symbols).";
  }
  const words = trimmed.split(" ").filter(Boolean);
  if (words.length < 2) {
    return "Enter both your First Name and Last Name (e.g. Priya Sharma).";
  }
  const cleanedWords = words.map((w) => w.replace(/[^A-Za-z]/g, ""));
  if (cleanedWords.some((w) => w.length === 0)) {
    return "Enter your proper Full Name (First & Last Name).";
  }
  const firstLetters = cleanedWords[0];
  const lastLetters = cleanedWords[cleanedWords.length - 1];
  if (lastLetters.length < 2) {
    return "Last name must have at least 2 letters.";
  }
  const longestWordLen = Math.max(...cleanedWords.map((w) => w.length));
  if (firstLetters.length < 2 && words.length < 3) {
    return "First name must have at least 2 letters (e.g. Priya Sharma).";
  }
  if (longestWordLen < 3) {
    return "Enter your full legal name, not initials only.";
  }
  if (cleanedWords.some((w) => /(.)\1{2,}/i.test(w))) {
    return "Enter your real Full Name (repeated character sequences are not allowed).";
  }
  if (cleanedWords.length === 2 && firstLetters.toLowerCase() === lastLetters.toLowerCase()) {
    return "First Name and Last Name cannot be identical.";
  }
  for (const word of cleanedWords) {
    const lower = word.toLowerCase();
    if (BLOCKED_DUMMY_WORDS.has(lower)) {
      return "Enter your real Full Name instead of placeholder text.";
    }
    if (word.length >= 3 && !/[aeiouy]/i.test(word)) {
      return "Enter a valid human Full Name (avoid random letter codes like PTFSX).";
    }
    if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(word)) {
      return "Enter a valid human Full Name.";
    }
  }
  return null;
}
function normalizeIndianPhone(rawPhone) {
  const digits = (rawPhone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}
function validateIndianPhone(rawPhone) {
  const normalized = normalizeIndianPhone(rawPhone);
  if (!/^[6-9]\d{9}$/.test(normalized)) {
    return "Enter a valid 10-digit Indian mobile number.";
  }
  if (/^(\d)\1{9}$/.test(normalized) || /^90{9}$/.test(normalized) || /(\d)\1{7,}/.test(normalized)) {
    return "Enter your real active mobile number (repeated dummy digits are not allowed).";
  }
  return null;
}

// src/utils/famGateway.ts
import crypto2 from "node:crypto";
var ALLOWED_PACK_IDS = [
  "startup",
  "standard",
  "creator",
  "pro",
  "premium"
];
var RECEIPT_TTL_MS = 24 * 60 * 60 * 1e3;
function isValidPackId(value) {
  return typeof value === "string" && ALLOWED_PACK_IDS.includes(value);
}
function isValidOrderIdParam(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_\-]{6,64}$/.test(value);
}
function buildServerOrderSettlement(params) {
  const tier = getTierById(params.packId);
  const settlement = routePurchaseFunds({
    orderId: params.orderId,
    userId: params.userId,
    buyerName: params.buyerName,
    packId: tier.id,
    referredBy: params.referredByUid,
    referrerTierId: params.referrerTierId,
    passiveReferrerUid: params.passiveReferrerUid ?? null
  });
  return {
    payableAmount: tier.packagePrice,
    packName: tier.packName,
    settlement
  };
}
function verifyFamGatewaySignature(rawBody, signatureHeader, secretKey) {
  if (!signatureHeader || !secretKey) return false;
  const cleanedSig = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanedSig)) return false;
  const expectedHex = crypto2.createHmac("sha256", secretKey).update(rawBody).digest("hex").toLowerCase();
  const a = Buffer.from(cleanedSig, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length !== b.length) return false;
  return crypto2.timingSafeEqual(a, b);
}
function buildReceiptSigningMessage(fields) {
  return [
    "educash-payment-receipt-v1",
    fields.orderId,
    fields.packId,
    String(Math.floor(fields.amount)),
    fields.utrNumber,
    fields.buyerEmail.trim().toLowerCase(),
    fields.issuedAt
  ].join("|");
}
function createPaymentReceipt(params) {
  if (!params.secretKey.trim()) {
    throw new Error("Cannot sign payment receipt without server secret key.");
  }
  const normalizedEmail = params.buyerEmail.trim().toLowerCase();
  const cleanUtr = params.utrNumber.trim().slice(0, 64) || params.orderId;
  const issuedAt = params.issuedAt ?? (/* @__PURE__ */ new Date()).toISOString();
  const canonicalAmount = Math.floor(params.amount);
  const msg = buildReceiptSigningMessage({
    orderId: params.orderId,
    packId: params.packId,
    amount: canonicalAmount,
    utrNumber: cleanUtr,
    buyerEmail: normalizedEmail,
    issuedAt
  });
  const sig = crypto2.createHmac("sha256", params.secretKey).update(msg).digest("hex").toLowerCase();
  return {
    orderId: params.orderId,
    packId: params.packId,
    amount: canonicalAmount,
    utrNumber: cleanUtr,
    buyerEmail: normalizedEmail,
    issuedAt,
    sig
  };
}
function verifyPaymentReceipt(receipt, secretKey, expected) {
  if (!secretKey.trim()) {
    return { ok: false, error: "Payment gateway secret key is not configured." };
  }
  if (!receipt || typeof receipt !== "object") {
    return { ok: false, error: "Missing payment receipt." };
  }
  const r = receipt;
  const orderId = typeof r.orderId === "string" ? r.orderId.trim() : "";
  const packId = r.packId;
  const amount = typeof r.amount === "number" ? Math.floor(r.amount) : NaN;
  const utrNumber = typeof r.utrNumber === "string" ? r.utrNumber.trim() : "";
  const buyerEmail = typeof r.buyerEmail === "string" ? r.buyerEmail.trim().toLowerCase() : "";
  const issuedAt = typeof r.issuedAt === "string" ? r.issuedAt.trim() : "";
  const sig = typeof r.sig === "string" ? r.sig.trim().toLowerCase() : "";
  if (!isValidOrderIdParam(orderId)) {
    return { ok: false, error: "Invalid receipt orderId." };
  }
  if (!isValidPackId(packId)) {
    return { ok: false, error: "Invalid receipt packId." };
  }
  const canonicalPack = getTierById(packId);
  if (!Number.isFinite(amount) || amount !== canonicalPack.packagePrice) {
    return { ok: false, error: "Receipt amount does not match canonical pack price." };
  }
  if (!utrNumber || utrNumber.length > 64) {
    return { ok: false, error: "Invalid receipt transaction reference." };
  }
  if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
    return { ok: false, error: "Invalid buyer email on receipt." };
  }
  const issuedMs = Date.parse(issuedAt);
  const nowMs = expected?.nowMs ?? Date.now();
  if (!Number.isFinite(issuedMs) || issuedMs > nowMs + 6e4 || nowMs - issuedMs > RECEIPT_TTL_MS) {
    return { ok: false, error: "Payment receipt expired or invalid timestamp." };
  }
  if (!/^[a-f0-9]{64}$/.test(sig)) {
    return { ok: false, error: "Malformed receipt signature." };
  }
  if (expected?.orderId && expected.orderId !== orderId) {
    return { ok: false, error: "Receipt orderId mismatch." };
  }
  if (expected?.packId && expected.packId !== packId) {
    return { ok: false, error: "Receipt pack mismatch." };
  }
  if (expected?.buyerEmail && expected.buyerEmail.trim().toLowerCase() !== buyerEmail) {
    return { ok: false, error: "Receipt buyer email mismatch." };
  }
  const expectedSig = crypto2.createHmac("sha256", secretKey).update(
    buildReceiptSigningMessage({
      orderId,
      packId,
      amount,
      utrNumber,
      buyerEmail,
      issuedAt
    })
  ).digest("hex").toLowerCase();
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length || !crypto2.timingSafeEqual(a, b)) {
    return { ok: false, error: "Payment receipt signature verification failed." };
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
      sig
    }
  };
}
function getCanonicalPackCatalog() {
  return COMMISSION_TIERS.map((t) => ({
    id: t.id,
    packName: t.packName,
    packagePrice: t.packagePrice,
    commissionPercent: t.commissionPercent
  }));
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var FAMGATEWAY_BASE_URL = "https://famgateway.in";
var MAX_CACHED_ORDERS = 5e3;
var RATE_WINDOW_MS = 10 * 60 * 1e3;
var gatewayOrders = /* @__PURE__ */ new Map();
var redeemedOrderToUid = /* @__PURE__ */ new Map();
var ipHits = /* @__PURE__ */ new Map();
function getFamGatewaySecret() {
  return (process.env.FAMGATEWAY_SECRET_KEY ?? "").trim();
}
function getAppBaseUrl(req) {
  const configured = (process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
function checkRateLimit(key, maxHits) {
  const now = Date.now();
  const entry = ipHits.get(key);
  if (!entry || entry.resetAt <= now) {
    ipHits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    if (ipHits.size > 5e3) {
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
function storeGatewayOrder(orderId, session) {
  if (gatewayOrders.size >= MAX_CACHED_ORDERS && !gatewayOrders.has(orderId)) {
    const oldestKey = gatewayOrders.keys().next().value;
    if (oldestKey) gatewayOrders.delete(oldestKey);
  }
  gatewayOrders.set(orderId, session);
}
async function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.post(
    "/api/payments/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    (req, res) => {
      const secret = getFamGatewaySecret();
      if (!secret) {
        return res.status(503).json({ ok: false, error: "Gateway webhook secret not configured." });
      }
      const rawBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {}));
      const signature = req.header("X-FamGateway-Signature") || req.header("x-famgateway-signature");
      if (!verifyFamGatewaySignature(rawBuffer, signature, secret)) {
        return res.status(401).json({ ok: false, error: "Invalid webhook signature." });
      }
      try {
        const event = JSON.parse(rawBuffer.toString("utf8"));
        const orderId = String(event.order_id ?? "");
        if (!isValidOrderIdParam(orderId)) {
          return res.status(400).json({ ok: false, error: "Invalid order_id in webhook." });
        }
        const existing = gatewayOrders.get(orderId);
        if (existing) {
          const normalizedStatus = String(event.status ?? "").toUpperCase();
          const eventAmount = event.amount !== void 0 ? Number(event.amount) : existing.amount;
          if ((normalizedStatus === "SUCCESS" || normalizedStatus === "COMPLETED" || normalizedStatus === "PAID") && Number.isFinite(eventAmount) && eventAmount >= existing.amount) {
            existing.status = "SUCCESS";
            existing.utrNumber = event.utr ? String(event.utr).slice(0, 40) : existing.utrNumber;
          } else if (normalizedStatus === "FAILED" || normalizedStatus === "EXPIRED") {
            existing.status = "FAILED";
          }
          gatewayOrders.set(orderId, existing);
        }
        return res.json({ ok: true });
      } catch {
        return res.status(400).json({ ok: false, error: "Malformed webhook payload." });
      }
    }
  );
  app.use(express.json({ limit: "512kb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "educash-server" });
  });
  app.get("/api/payments/config", (_req, res) => {
    res.json({
      provider: "FamGateway UPI",
      gatewayConfigured: Boolean(getFamGatewaySecret()),
      packs: getCanonicalPackCatalog()
    });
  });
  app.post("/api/payments/create-order", async (req, res) => {
    const clientIp = req.ip || "unknown";
    if (!checkRateLimit(`create:${clientIp}`, 30)) {
      return res.status(429).json({
        ok: false,
        error: "Too many checkout attempts. Please wait a few minutes before retrying."
      });
    }
    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({
        ok: false,
        error: "Payment gateway is not configured on the server. Enrollment requires verified FamGateway payment."
      });
    }
    try {
      const body = req.body ?? {};
      if (!isValidPackId(body.packId)) {
        return res.status(400).json({ ok: false, error: "Invalid course pack selected." });
      }
      const rawBuyerName = String(body.buyerName ?? "").trim().slice(0, 80);
      const nameError = validateFullName(rawBuyerName);
      if (nameError) {
        return res.status(400).json({ ok: false, error: nameError });
      }
      const buyerName = normalizeFullName(rawBuyerName);
      const buyerEmail = String(body.buyerEmail ?? "").trim().toLowerCase().slice(0, 120);
      const rawPhone = String(body.buyerPhone ?? "");
      const phoneError = validateIndianPhone(rawPhone);
      if (phoneError) {
        return res.status(400).json({ ok: false, error: phoneError });
      }
      const buyerPhone = normalizeIndianPhone(rawPhone);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
        return res.status(400).json({ ok: false, error: "Valid email address is required for payment." });
      }
      const packId = body.packId;
      const buyerUid = typeof body.userId === "string" && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.userId) ? body.userId : `USR-${Date.now().toString(36).toUpperCase()}`;
      const referredByUid = typeof body.referredByUid === "string" && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.referredByUid) ? body.referredByUid : null;
      const passiveReferrerUid = typeof body.passiveReferrerUid === "string" && /^[a-zA-Z0-9_\-]{3,128}$/.test(body.passiveReferrerUid) ? body.passiveReferrerUid : null;
      const referrerTierId = isValidPackId(body.referrerTierId) ? body.referrerTierId : null;
      const orderId = `FAM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const { payableAmount, packName, settlement } = buildServerOrderSettlement({
        orderId,
        userId: buyerUid,
        buyerName,
        packId,
        referredByUid,
        referrerTierId,
        passiveReferrerUid
      });
      const appBaseUrl = getAppBaseUrl(req);
      let upiIntent = `upi://pay?pa=educash.academy@fam&pn=EduCash%20Academy&tr=${encodeURIComponent(
        orderId
      )}&tn=${encodeURIComponent(packName)}&am=${payableAmount}&cu=INR`;
      let checkoutUrl = null;
      const upstreamRes = await fetch(`${FAMGATEWAY_BASE_URL}/api/create-order`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Api-Key": secret
        },
        signal: AbortSignal.timeout(1e4),
        body: JSON.stringify({
          order_id: orderId,
          amount: payableAmount,
          customer_name: buyerName,
          customer_email: buyerEmail,
          customer_mobile: buyerPhone,
          redirect_url: `${appBaseUrl}/?order_id=${encodeURIComponent(orderId)}`,
          callback_url: `${appBaseUrl}/api/payments/webhook`,
          remark1: packId,
          remark2: referredByUid || "DIRECT"
        })
      });
      const rawText = await upstreamRes.text();
      let upstreamJson = {};
      try {
        upstreamJson = JSON.parse(rawText);
      } catch {
        upstreamJson = {};
      }
      if (!upstreamRes.ok || !(upstreamJson.status === true || upstreamJson.status === "success" || upstreamJson.result)) {
        const upstreamError = typeof upstreamJson.message === "string" && upstreamJson.message ? upstreamJson.message : "FamGateway could not initialize this payment order. Please try again.";
        return res.status(502).json({ ok: false, error: upstreamError });
      }
      const resultObj = upstreamJson.result ?? upstreamJson.data ?? upstreamJson;
      if (typeof resultObj.upi_intent === "string" && resultObj.upi_intent.startsWith("upi://")) {
        upiIntent = resultObj.upi_intent;
      }
      if (typeof resultObj.payment_url === "string" && resultObj.payment_url.startsWith("https://")) {
        checkoutUrl = resultObj.payment_url;
      } else if (typeof resultObj.checkout_url === "string" && resultObj.checkout_url.startsWith("https://")) {
        checkoutUrl = resultObj.checkout_url;
      }
      const qrDataUrl = await QRCode.toDataURL(upiIntent, {
        width: 240,
        margin: 2,
        color: { dark: "#111827", light: "#FFFFFF" }
      });
      const session = {
        orderId,
        packId,
        packName,
        amount: payableAmount,
        buyerName,
        buyerEmail,
        buyerPhone,
        referredByUid,
        passiveReferrerUid,
        referrerTierId,
        status: "PENDING",
        utrNumber: null,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        settled: settlement
      };
      storeGatewayOrder(orderId, session);
      return res.json({
        ok: true,
        orderId,
        packId,
        packName,
        amount: payableAmount,
        mode: "live",
        status: session.status,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        referralCredited: !settlement.isDirectFounderSale
      });
    } catch {
      return res.status(502).json({
        ok: false,
        error: "Unable to reach FamGateway payment service. Please try again in a moment."
      });
    }
  });
  app.get("/api/payments/verify-order", async (req, res) => {
    const clientIp = req.ip || "unknown";
    if (!checkRateLimit(`verify:${clientIp}`, 90)) {
      return res.status(429).json({ ok: false, error: "Too many verification checks. Please wait briefly." });
    }
    const orderId = String(req.query.orderId ?? "");
    if (!isValidOrderIdParam(orderId)) {
      return res.status(400).json({ ok: false, error: "Invalid orderId parameter." });
    }
    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({ ok: false, error: "Payment gateway not configured." });
    }
    const session = gatewayOrders.get(orderId);
    if (!session) {
      return res.status(404).json({ ok: false, error: "Order session not found." });
    }
    if (session.status !== "SUCCESS") {
      try {
        const verifyRes = await fetch(
          `${FAMGATEWAY_BASE_URL}/api/verify-order.php?order_id=${encodeURIComponent(orderId)}`,
          {
            method: "GET",
            headers: {
              "X-Api-Key": secret
            },
            signal: AbortSignal.timeout(1e4)
          }
        );
        const data = await verifyRes.json().catch(() => ({}));
        const resultObj = data.result ?? data.data ?? data;
        const remoteStatus = String(resultObj.status ?? data.status ?? "").toUpperCase();
        const remoteAmountRaw = resultObj.amount ?? data.amount;
        const remoteAmount = remoteAmountRaw !== void 0 ? Number(remoteAmountRaw) : session.amount;
        if ((remoteStatus === "SUCCESS" || remoteStatus === "COMPLETED" || remoteStatus === "PAID") && Number.isFinite(remoteAmount) && remoteAmount >= session.amount) {
          session.status = "SUCCESS";
          session.utrNumber = resultObj.utr ? String(resultObj.utr).slice(0, 40) : `UTR${Date.now().toString().slice(-8)}`;
          gatewayOrders.set(orderId, session);
        } else if (remoteStatus === "FAILED" || remoteStatus === "EXPIRED") {
          session.status = "FAILED";
          gatewayOrders.set(orderId, session);
        }
      } catch {
      }
    }
    const paymentReceipt = session.status === "SUCCESS" ? createPaymentReceipt({
      orderId: session.orderId,
      packId: session.packId,
      amount: session.amount,
      utrNumber: session.utrNumber ?? session.orderId,
      buyerEmail: session.buyerEmail,
      secretKey: secret
    }) : null;
    return res.json({
      ok: true,
      orderId: session.orderId,
      packId: session.packId,
      packName: session.packName,
      amount: session.amount,
      mode: "live",
      status: session.status,
      utrNumber: session.utrNumber,
      paymentReceipt
    });
  });
  app.post("/api/payments/validate-receipt", (req, res) => {
    const secret = getFamGatewaySecret();
    if (!secret) {
      return res.status(503).json({
        ok: false,
        verified: false,
        error: "Payment gateway not configured on server."
      });
    }
    const body = req.body ?? {};
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
    const packId = body.packId;
    const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().toLowerCase() : "";
    const uid = typeof body.uid === "string" ? body.uid.trim() : "";
    if (!isValidOrderIdParam(orderId) || !isValidPackId(packId) || !uid) {
      return res.status(400).json({ ok: false, verified: false, error: "Missing order verification fields." });
    }
    const check = verifyPaymentReceipt(body.receipt, secret, {
      orderId,
      packId,
      buyerEmail: buyerEmail || void 0
    });
    if (!check.ok) {
      return res.status(403).json({ ok: false, verified: false, error: check.error });
    }
    const session = gatewayOrders.get(orderId);
    if (session && session.status !== "SUCCESS") {
      return res.status(403).json({
        ok: false,
        verified: false,
        error: "Payment order has not been confirmed by FamGateway."
      });
    }
    const existingRedeemer = redeemedOrderToUid.get(orderId);
    if (existingRedeemer && existingRedeemer !== uid) {
      return res.status(409).json({
        ok: false,
        verified: false,
        error: "This FamGateway payment has already been used for another account."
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
      utrNumber: check.payload.utrNumber
    });
  });
  const requireAdminAuth = async (req, res, next) => {
    const authResult = await verifyFirebaseAdminBearerHeader(req.header("authorization"));
    if (!authResult.ok) {
      return res.status(authResult.status).json({ ok: false, error: authResult.error });
    }
    req.adminUser = {
      uid: authResult.uid,
      email: authResult.email
    };
    return next();
  };
  app.get("/api/admin/session", requireAdminAuth, (req, res) => {
    const adminUser = req.adminUser;
    return res.json({ ok: true, isAdmin: true, adminUser });
  });
  app.post("/api/admin/generate-quiz", requireAdminAuth, async (req, res) => {
    const body = req.body ?? {};
    const courseTitle = String(body.courseTitle ?? "").trim().slice(0, 140);
    const modules = Array.isArray(body.modules) ? body.modules.map((m) => String(m).trim().slice(0, 120)).filter(Boolean).slice(0, 12) : [];
    if (courseTitle.length < 3) {
      return res.status(400).json({ ok: false, error: "Course title is required to generate a practice quiz." });
    }
    const apiKey = (process.env.GEMINI_API_KEY ?? "").trim();
    if (!apiKey) {
      return res.json({
        ok: true,
        source: "curriculum-engine",
        questions: buildFallbackPracticeQuiz(courseTitle, modules)
      });
    }
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } }
      });
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        store: false,
        system_instruction: "You generate concise, practical 3-question multiple-choice quizzes for an Indian digital skills and affiliate marketing EdTech platform called EduCash. Return crisp, accurate questions.",
        input: `Course: ${courseTitle}
Modules: ${modules.join(", ") || "Core Fundamentals"}
Generate 3 multiple-choice questions with 4 options each, correctIndex (0-3), and a 1-sentence explanation.`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                options: { type: "array", items: { type: "string" } },
                correctIndex: { type: "integer" },
                explanation: { type: "string" }
              },
              required: ["question", "options", "correctIndex", "explanation"]
            }
          }
        }
      });
      const raw = interaction.output_text?.trim() || "[]";
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return res.json({ ok: true, source: "gemini-ai", questions: parsed.slice(0, 5) });
      }
      return res.json({
        ok: true,
        source: "curriculum-engine",
        questions: buildFallbackPracticeQuiz(courseTitle, modules)
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Quiz generation failed.";
      return res.status(502).json({ ok: false, error: message });
    }
  });
  const cliPortArg = (() => {
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === "--port" && argv[i + 1]) {
        const parsed = Number(argv[i + 1]);
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      } else if (arg.startsWith("--port=")) {
        const parsed = Number(arg.slice("--port=".length));
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
      }
    }
    return null;
  })();
  const envPort = Number(process.env.PORT);
  const port = cliPortArg ?? (process.env.NODE_ENV !== "production" && envPort === 8080 ? 3e3 : Number.isInteger(envPort) && envPort > 0 ? envPort : 3e3);
  const cliHostArg = (() => {
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === "--host" && argv[i + 1]) return argv[i + 1];
      if (arg.startsWith("--host=")) return arg.slice("--host=".length);
    }
    return null;
  })();
  const host = cliHostArg || "0.0.0.0";
  const httpServer = http.createServer(app);
  if (process.env.NODE_ENV !== "production") {
    const disableHmr = process.env.DISABLE_HMR === "true";
    const hmrOption = disableHmr ? false : { server: httpServer };
    let viteMiddleware = null;
    const viteReady = import("vite").then(
      ({ createServer: createViteServer }) => createViteServer({
        server: {
          middlewareMode: true,
          hmr: hmrOption,
          ...disableHmr ? { ws: false } : {}
        },
        plugins: disableHmr ? [
          {
            name: "disable-hmr-websocket-connect",
            enforce: "post",
            transform(code, id) {
              if (id.includes("vite/dist/client/client.mjs")) {
                return code.replace(
                  /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                  "let wsTransport = { connect() {}, disconnect() {}, send() {} };"
                );
              }
              return void 0;
            }
          }
        ] : void 0,
        appType: "spa"
      })
    ).then((vite) => {
      viteMiddleware = vite.middlewares;
    }).catch((err) => {
      console.error("Failed to initialize Vite dev middleware:", err);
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
    const distDir = path.resolve(__dirname, "dist");
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".webmanifest")) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          } else if (path.basename(filePath) === "sw.js" || path.basename(filePath) === "registerSW.js") {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        }
      })
    );
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(404).send("Build output not found.");
    });
  }
  httpServer.on("error", (err) => {
    console.error(`EduCash server failed to listen on ${host}:${port}:`, err);
    process.exit(1);
  });
  httpServer.listen(port, host, () => {
    console.log(`EduCash server listening on http://${host}:${port}`);
  });
}
createApp().catch((err) => {
  console.error("EduCash server startup error:", err);
  process.exit(1);
});
