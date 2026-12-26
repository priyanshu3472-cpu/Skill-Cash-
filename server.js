// server.ts
import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

// src/utils/famGateway.ts
import crypto from "node:crypto";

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

// src/utils/famGateway.ts
var ALLOWED_PACK_IDS = [
  "startup",
  "standard",
  "creator",
  "pro",
  "premium"
];
function isValidPackId(value) {
  return typeof value === "string" && ALLOWED_PACK_IDS.includes(value);
}
function isValidOrderIdParam(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_\-]{4,64}$/.test(value);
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
  const expectedHex = crypto.createHmac("sha256", secretKey).update(rawBody).digest("hex").toLowerCase();
  const a = Buffer.from(cleanedSig, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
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
var gatewayOrders = /* @__PURE__ */ new Map();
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
          if (normalizedStatus === "SUCCESS" || normalizedStatus === "COMPLETED" || normalizedStatus === "PAID") {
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
    try {
      const body = req.body ?? {};
      if (!isValidPackId(body.packId)) {
        return res.status(400).json({ ok: false, error: "Invalid course pack selected." });
      }
      const packId = body.packId;
      const buyerName = String(body.buyerName ?? "EduCash Learner").trim().slice(0, 80) || "EduCash Learner";
      const buyerEmail = String(body.buyerEmail ?? "learner@educash.in").trim().slice(0, 120);
      const buyerPhone = String(body.buyerPhone ?? "9876543210").replace(/\D/g, "").slice(0, 10) || "9876543210";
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
      const secret = getFamGatewaySecret();
      let mode = secret ? "live" : "preview";
      let upiIntent = `upi://pay?pa=educash.academy@fam&pn=EduCash%20Academy&tr=${encodeURIComponent(
        orderId
      )}&tn=${encodeURIComponent(packName)}&am=${payableAmount}&cu=INR`;
      let checkoutUrl = null;
      let gatewayNotice = null;
      if (secret) {
        try {
          const upstreamRes = await fetch(`${FAMGATEWAY_BASE_URL}/api/create-order`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Api-Key": secret
            },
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
          if (upstreamRes.ok && (upstreamJson.status === true || upstreamJson.status === "success" || upstreamJson.result)) {
            const resultObj = upstreamJson.result ?? upstreamJson.data ?? upstreamJson;
            if (typeof resultObj.upi_intent === "string" && resultObj.upi_intent.startsWith("upi://")) {
              upiIntent = resultObj.upi_intent;
            }
            if (typeof resultObj.payment_url === "string" && resultObj.payment_url.startsWith("https://")) {
              checkoutUrl = resultObj.payment_url;
            } else if (typeof resultObj.checkout_url === "string" && resultObj.checkout_url.startsWith("https://")) {
              checkoutUrl = resultObj.checkout_url;
            }
          } else {
            mode = "preview";
            gatewayNotice = "Live gateway unreachable in sandbox; preview UPI checkout generated.";
          }
        } catch {
          mode = "preview";
          gatewayNotice = "Preview UPI checkout active (configure FAMGATEWAY_SECRET_KEY in Secrets for live settlement).";
        }
      } else {
        gatewayNotice = "Preview UPI checkout active until FAMGATEWAY_SECRET_KEY is configured in Secrets.";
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
        mode,
        utrNumber: null,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        settled: settlement
      };
      gatewayOrders.set(orderId, session);
      return res.json({
        ok: true,
        orderId,
        packId,
        packName,
        amount: payableAmount,
        mode,
        status: session.status,
        upiIntent,
        checkoutUrl,
        qrDataUrl,
        gatewayNotice,
        referralCredited: !settlement.isDirectFounderSale
      });
    } catch {
      return res.status(500).json({ ok: false, error: "Unable to initialize UPI order." });
    }
  });
  app.get("/api/payments/verify-order", async (req, res) => {
    const orderId = String(req.query.orderId ?? "");
    if (!isValidOrderIdParam(orderId)) {
      return res.status(400).json({ ok: false, error: "Invalid orderId parameter." });
    }
    const session = gatewayOrders.get(orderId);
    if (!session) {
      return res.status(404).json({ ok: false, error: "Order session not found." });
    }
    const secret = getFamGatewaySecret();
    if (session.mode === "live" && secret && session.status !== "SUCCESS") {
      try {
        const verifyRes = await fetch(
          `${FAMGATEWAY_BASE_URL}/api/verify-order.php?order_id=${encodeURIComponent(orderId)}`,
          {
            method: "GET",
            headers: {
              "X-Api-Key": secret
            }
          }
        );
        const data = await verifyRes.json().catch(() => ({}));
        const resultObj = data.result ?? data.data ?? data;
        const remoteStatus = String(resultObj.status ?? data.status ?? "").toUpperCase();
        if (remoteStatus === "SUCCESS" || remoteStatus === "COMPLETED" || remoteStatus === "PAID") {
          session.status = "SUCCESS";
          session.utrNumber = resultObj.utr ? String(resultObj.utr).slice(0, 40) : `UTR${Date.now().toString().slice(-8)}`;
          gatewayOrders.set(orderId, session);
        } else if (remoteStatus === "FAILED" || remoteStatus === "EXPIRED") {
          session.status = "FAILED";
          gatewayOrders.set(orderId, session);
        }
      } catch {
      }
    } else if (session.mode === "preview" && req.query.confirmPreview === "1") {
      session.status = "SUCCESS";
      session.utrNumber = `FAMUTR${Date.now().toString().slice(-8)}`;
      gatewayOrders.set(orderId, session);
    }
    return res.json({
      ok: true,
      orderId: session.orderId,
      packId: session.packId,
      packName: session.packName,
      amount: session.amount,
      mode: session.mode,
      status: session.status,
      utrNumber: session.utrNumber
    });
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(404).send("Build output not found.");
    });
  }
  const port = Number(process.env.PORT || 3e3);
  app.listen(port, "0.0.0.0", () => {
    console.log(`EduCash server listening on http://0.0.0.0:${port}`);
  });
}
void createApp();
