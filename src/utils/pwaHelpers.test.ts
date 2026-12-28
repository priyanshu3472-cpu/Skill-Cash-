import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EDUCASH_PWA_MANIFEST,
  detectInstallPlatform,
  validatePWAManifest,
} from './pwaHelpers';

import {
  DEFAULT_PUBLIC_ORIGIN,
  SEO_DESCRIPTION,
  SEO_TITLE,
  injectOriginSeoMeta,
  resolvePublicOriginFromHeaders,
} from './seoMetadata';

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

test('index.html exposes complete OpenGraph, Twitter, schema, and valid 1200x630 og-share.jpg asset', () => {
  const html = fs.readFileSync(new URL('../../index.html', import.meta.url).pathname, 'utf8');
  assert.equal(SEO_TITLE.length >= 30 && SEO_TITLE.length <= 60, true);
  assert.equal(SEO_DESCRIPTION.length >= 120 && SEO_DESCRIPTION.length <= 160, true);
  assert.match(html, /property="og:image"\s+content="https:\/\/skill-cash\.biou\.workers\.dev\/og-share\.jpg"/);
  assert.match(html, /property="og:image:secure_url"\s+content="https:\/\/skill-cash\.biou\.workers\.dev\/og-share\.jpg"/);
  assert.match(html, /property="og:image:width"\s+content="1200"/);
  assert.match(html, /property="og:image:height"\s+content="630"/);
  assert.match(html, /name="twitter:card"\s+content="summary_large_image"/);
  assert.match(html, /name="twitter:image"\s+content="https:\/\/skill-cash\.biou\.workers\.dev\/og-share\.jpg"/);
  assert.match(html, /rel="image_src"\s+href="https:\/\/skill-cash\.biou\.workers\.dev\/og-share\.jpg"/);
  assert.match(html, /itemprop="image"\s+content="https:\/\/skill-cash\.biou\.workers\.dev\/og-share\.jpg"/);
  assert.match(html, /type="application\/ld\+json"/);

  const imgStat = fs.statSync(new URL('../../public/og-share.jpg', import.meta.url).pathname);
  assert.equal(imgStat.size > 10_000 && imgStat.size < 300_000, true);

  const cloudRunOrigin = resolvePublicOriginFromHeaders({
    forwardedHost: 'ais-pre-example.asia-east1.run.app',
    forwardedProto: 'https',
  });
  assert.equal(cloudRunOrigin, 'https://ais-pre-example.asia-east1.run.app');
  assert.equal(
    resolvePublicOriginFromHeaders({ host: 'localhost:3000', protocol: 'http' }),
    DEFAULT_PUBLIC_ORIGIN,
  );
  const rewritten = injectOriginSeoMeta(html, cloudRunOrigin);
  assert.match(rewritten, /property="og:image"\s+content="https:\/\/ais-pre-example\.asia-east1\.run\.app\/og-share\.jpg"/);
  assert.match(rewritten, /name="twitter:image"\s+content="https:\/\/ais-pre-example\.asia-east1\.run\.app\/og-share\.jpg"/);
});
