import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  ADMIN_FOUNDER_EMAIL,
  FIREBASE_PROJECT_ID,
  validateFirebaseAdminClaims,
  verifySignedJwtWithCert,
} from './adminAuth';

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function createSignedJwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
  kid = 'key-test-1',
): string {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = toBase64Url(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const sig = toBase64Url(signer.sign(privateKeyPem));
  return `${signingInput}.${sig}`;
}

test('validateFirebaseAdminClaims rejects non-admin and unverified tokens', () => {
  const now = 1_800_000_000;
  const nonAdmin = validateFirebaseAdminClaims(
    {
      aud: FIREBASE_PROJECT_ID,
      iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      sub: 'user-123',
      email: 'student@example.com',
      email_verified: true,
      iat: now - 60,
      exp: now + 3600,
    },
    { nowSeconds: now },
  );
  assert.equal(nonAdmin.ok, false);
  if (!nonAdmin.ok) assert.equal(nonAdmin.status, 403);

  const unverifiedAdmin = validateFirebaseAdminClaims(
    {
      aud: FIREBASE_PROJECT_ID,
      iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      sub: 'admin-123',
      email: ADMIN_FOUNDER_EMAIL,
      email_verified: false,
      iat: now - 60,
      exp: now + 3600,
    },
    { nowSeconds: now },
  );
  assert.equal(unverifiedAdmin.ok, false);
  if (!unverifiedAdmin.ok) assert.equal(unverifiedAdmin.status, 403);
});

test('verifySignedJwtWithCert verifies RSA-SHA256 signature and rejects tampered tokens', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const now = Math.floor(Date.now() / 1000);
  const token = createSignedJwt(
    {
      aud: FIREBASE_PROJECT_ID,
      iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      sub: 'uid-founder-1',
      email: ADMIN_FOUNDER_EMAIL.toUpperCase(),
      email_verified: true,
      iat: now - 30,
      exp: now + 3600,
    },
    privateKey,
    'test-kid-1',
  );

  const valid = verifySignedJwtWithCert(
    token,
    { 'test-kid-1': publicKey },
    { nowSeconds: now },
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.uid, 'uid-founder-1');
    assert.equal(valid.email, ADMIN_FOUNDER_EMAIL);
  }

  const tampered = `${token.slice(0, -4)}AAAA`;
  const rejected = verifySignedJwtWithCert(
    tampered,
    { 'test-kid-1': publicKey },
    { nowSeconds: now },
  );
  assert.equal(rejected.ok, false);
});
