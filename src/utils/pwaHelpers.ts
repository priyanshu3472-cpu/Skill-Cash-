export interface PWAManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: 'any' | 'maskable' | string;
}

export interface PWAManifestSpec {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui' | 'browser';
  theme_color: string;
  background_color: string;
  lang?: string;
  dir?: 'ltr' | 'rtl';
  orientation?:
    | 'any'
    | 'natural'
    | 'landscape'
    | 'landscape-primary'
    | 'landscape-secondary'
    | 'portrait'
    | 'portrait-primary'
    | 'portrait-secondary';
  categories?: string[];
  icons: PWAManifestIcon[];
}

export const EDUCASH_PWA_MANIFEST: PWAManifestSpec = {
  id: '/',
  name: 'EduCash — Learn High-Income Skills',
  short_name: 'EduCash',
  description:
    'Master 25+ high-demand skills including Digital Marketing, AI Content Creation, UI/UX Design, Sales, and Full Stack Web Dev with EduCash.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  lang: 'en-IN',
  dir: 'ltr',
  theme_color: '#080c09',
  background_color: '#080c09',
  categories: ['education', 'business', 'productivity'],
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
};

export interface ManifestValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validates that a Web App Manifest satisfies both Chrome installability
 * and PWABuilder Android APK packaging requirements.
 */
export function validatePWAManifest(manifest: Partial<PWAManifestSpec>): ManifestValidationResult {
  const errors: string[] = [];

  if (!manifest.id || typeof manifest.id !== 'string' || !manifest.id.trim()) {
    errors.push('Missing manifest id');
  }
  if (!manifest.name || typeof manifest.name !== 'string' || manifest.name.trim().length < 2) {
    errors.push('Missing manifest name');
  }
  if (!manifest.short_name || typeof manifest.short_name !== 'string' || !manifest.short_name.trim()) {
    errors.push('Missing manifest short_name');
  } else if (manifest.short_name.trim().length > 12) {
    errors.push('short_name must be <= 12 characters to avoid mobile home screen truncation');
  }
  if (
    !manifest.description ||
    typeof manifest.description !== 'string' ||
    manifest.description.trim().length < 10
  ) {
    errors.push('Missing or too-short manifest description');
  }
  if (!manifest.start_url || typeof manifest.start_url !== 'string') {
    errors.push('Missing start_url');
  }
  if (!manifest.scope || typeof manifest.scope !== 'string') {
    errors.push('Missing scope');
  }
  if (manifest.display !== 'standalone' && manifest.display !== 'fullscreen') {
    errors.push('display must be standalone or fullscreen for app packaging');
  }
  if (!manifest.theme_color || !/^#[0-9a-fA-F]{3,8}$/.test(manifest.theme_color)) {
    errors.push('Invalid or missing theme_color hex');
  }
  if (!manifest.background_color || !/^#[0-9a-fA-F]{3,8}$/.test(manifest.background_color)) {
    errors.push('Invalid or missing background_color hex');
  }

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  const has192Any = icons.some(
    (icon) => icon.sizes === '192x192' && icon.type === 'image/png' && icon.purpose === 'any',
  );
  const has512Any = icons.some(
    (icon) => icon.sizes === '512x512' && icon.type === 'image/png' && icon.purpose === 'any',
  );
  const has512Maskable = icons.some(
    (icon) => icon.sizes === '512x512' && icon.type === 'image/png' && icon.purpose === 'maskable',
  );
  const hasCombinedPurpose = icons.some((icon) => /\bany\s+maskable\b|\bmaskable\s+any\b/i.test(icon.purpose));

  if (!has192Any) {
    errors.push('Missing 192x192 PNG icon with purpose="any"');
  }
  if (!has512Any) {
    errors.push('Missing 512x512 PNG icon with purpose="any"');
  }
  if (!has512Maskable) {
    errors.push('Missing 512x512 PNG icon with purpose="maskable"');
  }
  if (hasCombinedPurpose) {
    errors.push('Do not combine "any maskable" in a single icon purpose; keep them separate');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export type InstallPlatform = 'ios' | 'android' | 'desktop';

export function detectInstallPlatform(userAgent: string): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}
