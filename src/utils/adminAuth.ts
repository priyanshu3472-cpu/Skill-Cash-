import crypto from 'node:crypto';

export const ADMIN_FOUNDER_EMAIL = 'priyanshu3472@gmail.com';
export const FIREBASE_PROJECT_ID = 'optical-pulsar-q6vp2';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface FirebaseJwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

export interface FirebaseJwtClaims {
  iss?: string;
  aud?: string;
  sub?: string;
  user_id?: string;
  email?: string;
  email_verified?: boolean;
  iat?: number;
  exp?: number;
  auth_time?: number;
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function base64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function decodeJwtSegments(token: string): {
  header: FirebaseJwtHeader;
  claims: FirebaseJwtClaims;
  signingInput: string;
  signature: Buffer;
} | null {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf8')) as FirebaseJwtHeader;
    const claims = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf8')) as FirebaseJwtClaims;
    const signature = base64UrlToBuffer(parts[2]);
    return {
      header,
      claims,
      signingInput: `${parts[0]}.${parts[1]}`,
      signature,
    };
  } catch {
    return null;
  }
}

export function validateFirebaseAdminClaims(
  claims: FirebaseJwtClaims,
  options?: { projectId?: string; adminEmail?: string; nowSeconds?: number },
): { ok: true; uid: string; email: string } | { ok: false; status: 401 | 403; error: string } {
  const projectId = options?.projectId ?? FIREBASE_PROJECT_ID;
  const adminEmail = (options?.adminEmail ?? ADMIN_FOUNDER_EMAIL).trim().toLowerCase();
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);

  const uid = String(claims.sub || claims.user_id || '').trim();
  if (!uid) {
    return { ok: false, status: 401, error: 'Token missing authenticated user ID.' };
  }
  if (claims.aud !== projectId) {
    return { ok: false, status: 401, error: 'Token audience does not match EduCash Firebase project.' };
  }
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    return { ok: false, status: 401, error: 'Token issuer invalid.' };
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds) {
    return { ok: false, status: 401, error: 'Authentication token expired.' };
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSeconds + 300) {
    return { ok: false, status: 401, error: 'Authentication token issued-at timestamp invalid.' };
  }

  const email = String(claims.email ?? '').trim().toLowerCase();
  if (!claims.email_verified) {
    return { ok: false, status: 403, error: 'Verified email required for Admin API access.' };
  }
  if (email !== adminEmail) {
    return { ok: false, status: 403, error: 'Forbidden: Super Admin privileges required.' };
  }

  return { ok: true, uid, email };
}

export function verifySignedJwtWithCert(
  token: string,
  certMap: Record<string, string>,
  options?: { projectId?: string; adminEmail?: string; nowSeconds?: number },
): { ok: true; uid: string; email: string } | { ok: false; status: 401 | 403; error: string } {
  const decoded = decodeJwtSegments(token);
  if (!decoded) {
    return { ok: false, status: 401, error: 'Malformed Bearer token.' };
  }
  if (decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    return { ok: false, status: 401, error: 'Unsupported token algorithm or missing key ID.' };
  }

  const pem = certMap[decoded.header.kid];
  if (!pem) {
    return { ok: false, status: 401, error: 'Signing certificate not recognized for token.' };
  }

  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(decoded.signingInput);
    verifier.end();
    const validSig = verifier.verify(pem, decoded.signature);
    if (!validSig) {
      return { ok: false, status: 401, error: 'Invalid Firebase token signature.' };
    }
  } catch {
    return { ok: false, status: 401, error: 'Failed to verify Firebase token signature.' };
  }

  return validateFirebaseAdminClaims(decoded.claims, options);
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase public verification certificates.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 300_000;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

export function validateFirebaseUserClaims(
  claims: FirebaseJwtClaims,
  options?: { projectId?: string; nowSeconds?: number },
): { ok: true; uid: string; email: string; emailVerified: boolean } | { ok: false; status: 401 | 403; error: string } {
  const projectId = options?.projectId ?? FIREBASE_PROJECT_ID;
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);

  const uid = String(claims.sub || claims.user_id || '').trim();
  if (!uid) {
    return { ok: false, status: 401, error: 'Token missing authenticated user ID.' };
  }
  if (claims.aud !== projectId) {
    return { ok: false, status: 401, error: 'Token audience does not match EduCash Firebase project.' };
  }
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    return { ok: false, status: 401, error: 'Token issuer invalid.' };
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds) {
    return { ok: false, status: 401, error: 'Authentication token expired.' };
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSeconds + 300) {
    return { ok: false, status: 401, error: 'Authentication token issued-at timestamp invalid.' };
  }

  return {
    ok: true,
    uid,
    email: String(claims.email ?? '').trim().toLowerCase(),
    emailVerified: Boolean(claims.email_verified),
  };
}

export async function verifyFirebaseUserBearerHeader(
  authHeader: string | undefined,
  options?: { projectId?: string; nowSeconds?: number },
): Promise<{ ok: true; uid: string; email: string; emailVerified: boolean } | { ok: false; status: 401 | 403; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Empty Bearer token.' };
  }

  const decoded = decodeJwtSegments(token);
  if (!decoded) {
    return { ok: false, status: 401, error: 'Malformed Bearer token.' };
  }
  if (decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    return { ok: false, status: 401, error: 'Unsupported token algorithm or missing key ID.' };
  }

  try {
    const certMap = await fetchGooglePublicCerts();
    const pem = certMap[decoded.header.kid];
    if (!pem) {
      return { ok: false, status: 401, error: 'Signing certificate not recognized for token.' };
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(decoded.signingInput);
    verifier.end();
    if (!verifier.verify(pem, decoded.signature)) {
      return { ok: false, status: 401, error: 'Invalid Firebase token signature.' };
    }
    return validateFirebaseUserClaims(decoded.claims, options);
  } catch {
    return { ok: false, status: 401, error: 'Token verification temporarily unavailable.' };
  }
}

export async function verifyFirebaseAdminBearerHeader(
  authHeader: string | undefined,
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: 401 | 403; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Authorization Bearer token.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Empty Bearer token.' };
  }

  try {
    const certMap = await fetchGooglePublicCerts();
    return verifySignedJwtWithCert(token, certMap);
  } catch {
    return { ok: false, status: 401, error: 'Token verification temporarily unavailable.' };
  }
}
