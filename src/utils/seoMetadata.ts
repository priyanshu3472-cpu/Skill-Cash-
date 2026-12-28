export const DEFAULT_PUBLIC_ORIGIN = 'https://skill-cash.biou.workers.dev';
export const SEO_TITLE = 'EduCash — Learn High-Income Skills & Earn 71%';
export const SEO_DESCRIPTION =
  'Master 25+ in-demand skills with verified certificates and earn up to 71% direct + 5% passive commissions via instant UPI payouts.';

export function resolvePublicOriginFromHeaders(options: {
  appUrl?: string;
  forwardedHost?: string | string[];
  host?: string | string[];
  forwardedProto?: string | string[];
  protocol?: string;
}): string {
  const rawHost = Array.isArray(options.forwardedHost)
    ? options.forwardedHost[0]
    : options.forwardedHost || (Array.isArray(options.host) ? options.host[0] : options.host) || '';
  const cleanHost = rawHost.split(',')[0].trim();

  const rawProto = Array.isArray(options.forwardedProto)
    ? options.forwardedProto[0]
    : options.forwardedProto || options.protocol || 'https';
  const cleanProto = rawProto.split(',')[0].trim().toLowerCase() === 'http' ? 'http' : 'https';

  const isLocal =
    !cleanHost ||
    cleanHost.startsWith('localhost') ||
    cleanHost.startsWith('127.0.0.1') ||
    cleanHost.startsWith('0.0.0.0');

  if (!isLocal && /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(cleanHost)) {
    return `${cleanProto === 'http' ? 'https' : cleanProto}://${cleanHost}`;
  }

  const configured = (options.appUrl ?? '').trim().replace(/\/+$/, '');
  if (configured && /^https:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(configured)) {
    return configured;
  }

  return DEFAULT_PUBLIC_ORIGIN;
}

export function injectOriginSeoMeta(html: string, origin: string): string {
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  if (!cleanOrigin || cleanOrigin === DEFAULT_PUBLIC_ORIGIN || !/^https?:\/\/[^/\s"']+$/i.test(cleanOrigin)) {
    return html;
  }
  return html.replaceAll(DEFAULT_PUBLIC_ORIGIN, cleanOrigin);
}
