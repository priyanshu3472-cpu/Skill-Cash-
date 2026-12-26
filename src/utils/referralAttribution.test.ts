import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REFERRAL_CODE_REGEX,
  buildAffiliateShareLinks,
  extractReferralFromLocation,
  extractReferralPrefix,
  generateCandidateReferralCode,
  isValidReferralCodeFormat,
  reserveUniqueCandidateCode,
} from './referralAttribution';

test('extractReferralPrefix takes strictly first 3 letters and never uses full name', () => {
  assert.equal(extractReferralPrefix('Priyanshu Kumar'), 'pri');
  assert.equal(extractReferralPrefix('Aarav'), 'aar');
  assert.equal(extractReferralPrefix('Om'), 'omx');
  assert.equal(extractReferralPrefix(' 99 Raj'), 'raj');
});

test('generateCandidateReferralCode strictly produces first3-alphanum format', () => {
  const code = generateCandidateReferralCode('Priyanshu Sharma');
  assert.match(code, REFERRAL_CODE_REGEX);
  assert.equal(code.startsWith('pri-'), true);
  assert.equal(code.includes('priyanshu'), false);
  assert.equal(isValidReferralCodeFormat(code), true);
  assert.equal(isValidReferralCodeFormat('PRIYANSHU'), false);
});

test('reserveUniqueCandidateCode retries on collision and guarantees uniqueness', async () => {
  const existing = new Set<string>();
  let calls = 0;
  const firstCode = generateCandidateReferralCode('Neha Gupta', () => 0.1);
  existing.add(firstCode);

  const reserved = await reserveUniqueCandidateCode('Neha Gupta', (candidate) => {
    calls += 1;
    if (calls === 1) return true; // force collision on attempt 1
    return existing.has(candidate);
  });

  assert.equal(calls >= 2, true);
  assert.match(reserved, /^neh-[a-z0-9]{4,8}$/);
  assert.notEqual(reserved, firstCode);
});

test('extractReferralFromLocation parses both /?ref= and /ref/ paths', () => {
  assert.equal(extractReferralFromLocation('?ref=PRI-7K9XM', '/'), 'pri-7k9xm');
  assert.equal(extractReferralFromLocation('', '/ref/anu-88k2a'), 'anu-88k2a');
  assert.equal(extractReferralFromLocation('', '/verify/EC-123'), null);
});

test('buildAffiliateShareLinks produces clean first3-alphanum URLs', () => {
  const links = buildAffiliateShareLinks('https://educash.in', 'PRI-7K9X2');
  assert.equal(links.shortDisplayLink, 'educash.com/ref/pri-7k9x2');
  assert.equal(links.fullShareUrl, 'https://educash.in/ref/pri-7k9x2');
});
