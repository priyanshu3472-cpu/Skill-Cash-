import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PAYMENT_BACKEND_BASE,
  buildApiCandidateBases,
  fetchPaymentJson,
  isAllowedPaymentCorsOrigin,
  resetRememberedPaymentBase,
} from './paymentClient';

test('isAllowedPaymentCorsOrigin allows exact EduCash deployment origins and blocks third-party PaaS origins', () => {
  assert.equal(isAllowedPaymentCorsOrigin('https://skill-cash.biou.workers.dev'), true);
  assert.equal(isAllowedPaymentCorsOrigin('https://educash.pages.dev'), true);
  assert.equal(
    isAllowedPaymentCorsOrigin('https://ais-pre-bmqmzpoo2mhqlasycanmgm-753927247084.asia-east1.run.app'),
    true,
  );
  assert.equal(isAllowedPaymentCorsOrigin('https://custom.educash.in', 'https://custom.educash.in'), true);
  assert.equal(isAllowedPaymentCorsOrigin('http://localhost:3000'), true);
  assert.equal(isAllowedPaymentCorsOrigin('https://evil.workers.dev'), false);
  assert.equal(isAllowedPaymentCorsOrigin('https://attacker.pages.dev'), false);
  assert.equal(isAllowedPaymentCorsOrigin('https://evil.run.app'), false);
  assert.equal(isAllowedPaymentCorsOrigin('https://attacker.web.app'), false);
  assert.equal(isAllowedPaymentCorsOrigin('http://evil.workers.dev'), false);
  assert.equal(isAllowedPaymentCorsOrigin('https://attacker.example.com'), false);
});

test('buildApiCandidateBases falls back to live Cloud Run backend on non-local static hosts', () => {
  resetRememberedPaymentBase();
  const workerCandidates = buildApiCandidateBases({
    hostname: 'skill-cash.biou.workers.dev',
    origin: 'https://skill-cash.biou.workers.dev',
  });
  assert.deepEqual(workerCandidates, ['', DEFAULT_PAYMENT_BACKEND_BASE]);

  const localCandidates = buildApiCandidateBases({
    hostname: 'localhost',
    origin: 'http://localhost:3000',
  });
  assert.deepEqual(localCandidates, ['']);
});

test('fetchPaymentJson falls back cleanly when static host serves SPA HTML on /api/payments/create-order', async () => {
  resetRememberedPaymentBase();
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    location: {
      hostname: 'skill-cash.biou.workers.dev',
      origin: 'https://skill-cash.biou.workers.dev',
    },
  };

  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith('/api/')) {
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    return new Response(
      JSON.stringify({ ok: true, orderId: 'FAM-TEST-1234', amount: 499 }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    );
  }) as typeof fetch;

  try {
    const res = await fetchPaymentJson<{ ok: boolean; orderId: string; amount: number }>(
      '/api/payments/create-order',
      { method: 'POST' },
    );
    assert.equal(res.ok, true);
    assert.equal(res.data?.orderId, 'FAM-TEST-1234');
    assert.equal(res.resolvedBaseUrl, DEFAULT_PAYMENT_BACKEND_BASE);
    assert.deepEqual(calls, [
      '/api/payments/create-order',
      `${DEFAULT_PAYMENT_BACKEND_BASE}/api/payments/create-order`,
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    resetRememberedPaymentBase();
  }
});

test('fetchPaymentJson surfaces actionable missing-backend diagnostic instead of misleading network message when static host falls through', async () => {
  resetRememberedPaymentBase();
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as { window?: unknown }).window;

  (globalThis as { window?: unknown }).window = {
    location: {
      hostname: 'skill-cash.biou.workers.dev',
      origin: 'https://skill-cash.biou.workers.dev',
    },
  };

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/')) {
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;

  try {
    const res = await fetchPaymentJson<{ ok: boolean }>('/api/payments/create-order', { method: 'POST' });
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /Cloudflare Worker API|FAMGATEWAY_SECRET_KEY/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    resetRememberedPaymentBase();
  }
});
