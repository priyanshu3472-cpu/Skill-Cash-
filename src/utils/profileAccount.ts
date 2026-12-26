export interface SecurityPreferences {
  twoFactorEnabled: boolean;
  loginAlertsEnabled: boolean;
  lastSessionRevokeIso: string | null;
}

export interface AppPreferences {
  language: 'en-IN' | 'hi-IN';
  broadcastAlerts: boolean;
  ticketAlerts: boolean;
  referralAlerts: boolean;
  payoutUpiId: string;
}

export const DEFAULT_SECURITY_PREFS: SecurityPreferences = {
  twoFactorEnabled: false,
  loginAlertsEnabled: true,
  lastSessionRevokeIso: null,
};

export const DEFAULT_APP_PREFS: AppPreferences = {
  language: 'en-IN',
  broadcastAlerts: true,
  ticketAlerts: true,
  referralAlerts: true,
  payoutUpiId: '',
};

export function getSecurityPrefsKey(userId: string): string {
  return `educash_security_prefs_v1_${userId || 'anon'}`;
}

export function getAppPrefsKey(userId: string): string {
  return `educash_app_prefs_v1_${userId || 'anon'}`;
}

/**
 * Extracts a bold uppercase initial character from the authenticated user's display name.
 */
export function getUserDisplayInitial(fullName: string, firstName?: string): string {
  const cleanedFull = (fullName || '').trim();
  if (cleanedFull.length > 0) {
    return cleanedFull[0].toUpperCase();
  }
  const cleanedFirst = (firstName || '').trim();
  if (cleanedFirst.length > 0) {
    return cleanedFirst[0].toUpperCase();
  }
  return 'U';
}

/**
 * Parses a human-readable device & browser label from navigator.userAgent.
 */
export function parseCurrentDeviceLabel(userAgent: string): string {
  const ua = (userAgent || '').toLowerCase();
  let browser = 'Web Browser';
  if (ua.includes('edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('chrome/') && !ua.includes('edg/')) browser = 'Google Chrome';
  else if (ua.includes('firefox/')) browser = 'Mozilla Firefox';
  else if (ua.includes('safari/') && !ua.includes('chrome/')) browser = 'Safari';

  let os = 'Desktop';
  if (ua.includes('iphone') || ua.includes('ipad')) os = 'iOS';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('mac os x') || ua.includes('macintosh')) os = 'macOS';
  else if (ua.includes('linux')) os = 'Linux';

  return `${browser} on ${os}`;
}

export function validateProfileEditForm(fullName: string, phone: string): string | null {
  const trimmedName = fullName.trim();
  if (trimmedName.length < 2 || trimmedName.length > 80) {
    return 'Enter your full name (2 to 80 characters).';
  }
  const trimmedPhone = phone.trim();
  if (!/^[6-9]\d{9}$/.test(trimmedPhone)) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }
  return null;
}

export function validatePayoutUpi(upiId: string): boolean {
  const trimmed = upiId.trim();
  if (!trimmed) return true; // optional until saved
  return /^[a-zA-Z0-9._\-]{2,64}@[a-zA-Z]{2,32}$/.test(trimmed);
}
