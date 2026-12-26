import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url).pathname, 'utf8');
const serverContent = fs.readFileSync(new URL('./server.ts', import.meta.url).pathname, 'utf8');
const modalContent = fs.readFileSync(
  new URL('./src/components/FamGatewayCheckoutModal.tsx', import.meta.url).pathname,
  'utf8',
);

test('Dirty Dozen Security Rule Gates are enforced in firestore.rules', () => {
  // 1. Rules v2 and fail-closed default
  assert.match(rulesContent, /rules_version\s*=\s*'2'/);
  assert.match(rulesContent, /match\s*\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;/);

  // 2. Verified email requirement on Admin email bootstrap
  assert.match(rulesContent, /email_verified\s*==\s*true/);

  // 3. No global wildcard list leaks or client-trusted list queries
  assert.equal(/allow list:\s*if isSignedIn\(\);/.test(rulesContent), false);

  // 4. Terminal state lock on Resolved support tickets
  assert.match(rulesContent, /existing\(\)\.status\s*!=\s*'Resolved'/);
  assert.match(rulesContent, /get\([^\n]+\)\.data\.status\s*!=\s*'Resolved'/);

  // 5. Strict referral code pattern first3-alphanum enforced
  assert.match(rulesContent, /\^\[a-z\]\{3\}-\[a-z0-9\]\{4,8\}\$/);

  // 6. Broadcasts strictly Admin-only writes
  assert.match(rulesContent, /match\s*\/broadcasts\/\{broadcastId\}[\s\S]*allow create:\s*if isAdmin\(\)/);

  // 7. Resources strictly Admin-only writes
  assert.match(rulesContent, /match\s*\/resources\/\{resourceId\}[\s\S]*allow create:\s*if isAdmin\(\)/);

  // 8. Immortal timestamps & request.time validation present
  assert.match(rulesContent, /request\.time/);
  assert.match(rulesContent, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);

  // 9. Broadcasts list rule permits Admin or constrained tag filter & matches client query
  assert.match(
    rulesContent,
    /match\s*\/broadcasts\/\{broadcastId\}[\s\S]*allow list:\s*if isSignedIn\(\)\s*&&\s*\(\s*isAdmin\(\)\s*\|\|\s*resource\.data\.tag in \[/,
  );
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  assert.match(
    serviceContent,
    /subscribeToBroadcasts[\s\S]*where\('tag',\s*'in'/,
  );

  // 10. Withdrawals scoped strictly to owner/admin, Processing on create, UPI/Bank Transfer only, 2-referral unlock gate
  assert.match(rulesContent, /match\s*\/withdrawals\/\{withdrawalId\}/);
  assert.match(rulesContent, /data\.method in \['UPI', 'Bank Transfer'\]/);
  assert.match(rulesContent, /incoming\(\)\.status == 'Processing'/);
  assert.match(rulesContent, /withdrawalUnlocked == true/);

  // 11. Paid-only onboarding & Founder Margin floor enforced in Firestore rules
  assert.match(rulesContent, /incoming\(\)\.hasCompletedPurchase == true/);
  assert.match(rulesContent, /incoming\(\)\.paidOrderId is string/);
  assert.match(rulesContent, /incoming\(\)\.paymentVerified == true/);
  assert.match(rulesContent, /incoming\(\)\.founderFundAmount \* 100 >= incoming\(\)\.packagePrice \* 29/);
});

test('Payment bypass paths (confirmPreview & preview fallback) are completely removed', () => {
  assert.equal(/confirmPreview/.test(serverContent), false);
  assert.equal(/confirmPreview/.test(modalContent), false);
  assert.equal(/mode:\s*'preview'/.test(serverContent), false);
  assert.match(serverContent, /\/api\/payments\/validate-receipt/);
});
