import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EDUCASH_PWA_MANIFEST,
  detectInstallPlatform,
  validatePWAManifest,
} from './pwaHelpers';

test('EDUCASH_PWA_MANIFEST satisfies PWABuilder and Chrome installability standards', () => {
  const result = validatePWAManifest(EDUCASH_PWA_MANIFEST);
  assert.equal(result.valid, true, `Expected valid manifest, got errors: ${result.errors.join('; ')}`);
  assert.equal(EDUCASH_PWA_MANIFEST.short_name.length <= 12, true);
  assert.equal(EDUCASH_PWA_MANIFEST.display, 'standalone');
  assert.equal(EDUCASH_PWA_MANIFEST.id, '/');
  assert.equal(EDUCASH_PWA_MANIFEST.start_url, '/');
  assert.equal(EDUCASH_PWA_MANIFEST.scope, '/');
});

test('validatePWAManifest catches missing description, missing icons, or combined any maskable purpose', () => {
  const invalid = validatePWAManifest({
    ...EDUCASH_PWA_MANIFEST,
    description: '',
    short_name: 'EduCash Platform Long',
    icons: [
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  });

  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.some((e) => e.includes('description')), true);
  assert.equal(invalid.errors.some((e) => e.includes('short_name')), true);
  assert.equal(invalid.errors.some((e) => e.includes('192x192')), true);
  assert.equal(invalid.errors.some((e) => e.includes('Do not combine')), true);
});

test('detectInstallPlatform identifies ios, android, and desktop user agents', () => {
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'),
    'ios',
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile Safari/537.36'),
    'android',
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36'),
    'desktop',
  );
});
