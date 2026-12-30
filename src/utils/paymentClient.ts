export const DEFAULT_PAYMENT_BACKEND_BASE =
  'https://ais-pre-bmqmzpoo2mhqlasycanmgm-753927247084.asia-east1.run.app';

let rememberedPaymentBase: string | null = null;

export function resetRememberedPaymentBase(): void {
  rememberedPaymentBase = null;
}

const EXACT_ALLOWED_HTTPS_HOSTS = new Set([
  'skill-cash.biou.workers.dev',
  'educash.pages.dev',
  'optical-pulsar-q6vp2.web.app',
  'optical-pulsar-q6vp2.firebaseapp.com',
]);

const PROJECT_CLOUD_RUN_HOST_RE =
  /^ais-(?:pre|dev)-[a-z0-9-]+-753927247084\.asia-east1\.run\.app$/;

export function isAllowedPaymentCorsOrigin(origin: string | undefined, appUrl?: string): boolean {
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1')
  ) {
    return true;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (EXACT_ALLOWED_HTTPS_HOSTS.has(host) || PROJECT_CLOUD_RUN_HOST_RE.test(host)) {
    return true;
  }

  if (appUrl) {
    try {
      const configured = new URL(appUrl.trim());
      if (configured.origin === parsed.origin) return true;
    } catch {
      // ignore invalid APP_URL
    }
  }

  return false;
}

export function buildApiCandidateBases(options?: {
  hostname?: string;
  origin?: string;
  configuredBaseUrl?: string;
}): string[] {
  const configured = (options?.configuredBaseUrl ?? '').trim().replace(/\/+$/, '');
  const hostname = (options?.hostname ?? '').trim().toLowerCase();
  const origin = (options?.origin ?? '').trim().replace(/\/+$/, '');
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';

  const candidates: string[] = [];
  if (rememberedPaymentBase !== null) {
    candidates.push(rememberedPaymentBase);
  }
  if (!candidates.includes('')) {
    candidates.push('');
  }
  if (configured && configured !== origin && !candidates.includes(configured)) {
    candidates.push(configured);
  }
  if (!isLocalHost && DEFAULT_PAYMENT_BACKEND_BASE !== origin && !candidates.includes(DEFAULT_PAYMENT_BACKEND_BASE)) {
    candidates.push(DEFAULT_PAYMENT_BACKEND_BASE);
  }
  return candidates;
}

export interface PaymentFetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
  resolvedBaseUrl: string;
}

function tryParseJsonPayload<T>(rawText: string, contentType: string): { ok: true; data: T } | { ok: false } {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: false };
  const looksLikeJson =
    contentType.toLowerCase().includes('application/json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');
  if (!looksLikeJson) return { ok: false };
  try {
    return { ok: true, data: JSON.parse(trimmed) as T };
  } catch {
    return { ok: false };
  }
}

/**
 * Fetches a payment API endpoint with safe JSON parsing and automatic fallback to
 * the live Node/Express payment backend when hosted on static edge platforms (e.g. workers.dev).
 */
export async function fetchPaymentJson<T extends { ok?: boolean; error?: string }>(
  apiPath: string,
  init?: RequestInit,
): Promise<PaymentFetchResult<T>> {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const envConfigured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;

  const candidates = buildApiCandidateBases({
    hostname: typeof window !== 'undefined' ? window.location.hostname : '',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    configuredBaseUrl: envConfigured,
  });

  let lastError = 'Unable to reach FamGateway UPI payment service. Check your internet and tap Retry.';
  let lastStatus = 0;
  let sawStaticHostFallback = false;

  for (const base of candidates) {
    const targetUrl = base ? `${base}${normalizedPath}` : normalizedPath;
    const isCrossOrigin = Boolean(base);
    try {
      const res = await fetch(targetUrl, {
        ...init,
        credentials: init?.credentials ?? (isCrossOrigin ? 'omit' : 'same-origin'),
      });
      lastStatus = res.status;
      const contentType = res.headers.get('content-type') ?? '';
      const rawText = await res.text();
      const parsed = tryParseJsonPayload<T>(rawText, contentType);

      // Static SPA hosts return index.html (200 text/html) or 404/405 for /api/*; fall through to backend base.
      if (!parsed.ok) {
        if (res.status === 404 || res.status === 405 || contentType.includes('text/html') || res.ok) {
          if (!isCrossOrigin) {
            sawStaticHostFallback = true;
          }
          lastError = sawStaticHostFallback
            ? 'Payment backend is not active on this domain yet. Deploy the Cloudflare Worker API with your payment secret or open the live AI Studio app URL.'
            : 'Payment gateway returned HTML instead of JSON. Please retry.';
          continue;
        }
        lastError = `Payment server returned an unexpected response (${res.status}).`;
        continue;
      }

      rememberedPaymentBase = base;
      return {
        ok: res.ok && parsed.data?.ok !== false,
        status: res.status,
        data: parsed.data,
        error: parsed.data?.error,
        resolvedBaseUrl: base,
      };
    } catch {
      lastError = sawStaticHostFallback
        ? 'Payment backend is not active on this domain yet. Deploy the Cloudflare Worker API with your payment secret or open the live AI Studio app URL.'
        : 'Unable to reach FamGateway UPI payment service. Check your internet and tap Retry.';
    }
  }

  rememberedPaymentBase = null;
  return {
    ok: false,
    status: lastStatus,
    data: null,
    error: lastError,
    resolvedBaseUrl: '',
  };
}
