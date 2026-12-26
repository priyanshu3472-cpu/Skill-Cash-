const PENDING_REF_STORAGE_KEY = 'educash_pending_ref_code_v1';
const ALNUM_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export const REFERRAL_CODE_REGEX = /^[a-z]{3}-[a-z0-9]{4,8}$/;

/**
 * Extracts strictly the first 3 alphabetic letters of the user's name (lowercased).
 * Never uses the full name. Pads with 'x' if fewer than 3 letters exist.
 */
export function extractReferralPrefix(fullName: string): string {
  const lettersOnly = fullName.toLowerCase().replace(/[^a-z]/g, '');
  const three = lettersOnly.slice(0, 3);
  return three.padEnd(3, 'x');
}

/**
 * Generates a unique-candidate referral code formatted strictly as:
 * `<first3letters>-<5 random alphanumeric chars>` (e.g. `pri-7k9xm`).
 */
export function generateCandidateReferralCode(
  fullName: string,
  randomSource: () => number = Math.random,
): string {
  const prefix = extractReferralPrefix(fullName);
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, randomSource())) * ALNUM_CHARS.length);
    suffix += ALNUM_CHARS[idx];
  }
  return `${prefix}-${suffix}`;
}

export function normalizeReferralCode(rawCode: string): string {
  return rawCode.trim().toLowerCase();
}

export function isValidReferralCodeFormat(rawCode: string): boolean {
  return REFERRAL_CODE_REGEX.test(normalizeReferralCode(rawCode));
}

/**
 * Generates a unique referral code against a known set/checker so two users never collide.
 */
export async function reserveUniqueCandidateCode(
  fullName: string,
  existsFn: (candidateCode: string) => Promise<boolean> | boolean,
  maxAttempts = 12,
): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = generateCandidateReferralCode(fullName);
    const taken = await existsFn(candidate);
    if (!taken) {
      return candidate;
    }
  }
  throw new Error('Could not reserve a unique referral code after multiple attempts.');
}

/**
 * Parses referral code from either `/?ref=pri-7k9x` query param or `/ref/pri-7k9x` pathname.
 */
export function extractReferralFromLocation(search: string, pathname: string): string | null {
  const params = new URLSearchParams(search || '');
  const queryRef = params.get('ref');
  if (queryRef) {
    const normalized = normalizeReferralCode(queryRef);
    if (/^[a-z0-9\-]{4,20}$/.test(normalized)) {
      return normalized;
    }
  }

  const pathMatch = (pathname || '').match(/^\/ref\/([^/?#]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    const normalized = normalizeReferralCode(decodeURIComponent(pathMatch[1]));
    if (/^[a-z0-9\-]{4,20}$/.test(normalized)) {
      return normalized;
    }
  }

  return null;
}

export function buildAffiliateShareLinks(origin: string, referralCode: string): {
  shortDisplayLink: string;
  fullShareUrl: string;
} {
  const cleanCode = normalizeReferralCode(referralCode || 'edu-00000');
  const cleanOrigin = (origin || 'https://educash.com').replace(/\/$/, '');
  return {
    shortDisplayLink: `educash.com/ref/${cleanCode}`,
    fullShareUrl: `${cleanOrigin}/ref/${encodeURIComponent(cleanCode)}`,
  };
}

export function captureReferralCodeInStorage(code: string): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeReferralCode(code);
  if (!normalized) return;
  try {
    window.localStorage.setItem(PENDING_REF_STORAGE_KEY, normalized);
  } catch {
    // ignore storage restrictions
  }
}

export function readPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(PENDING_REF_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_REF_STORAGE_KEY);
  } catch {
    // ignore
  }
}
