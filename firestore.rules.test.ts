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

  // 11. Paid-only owner onboarding (FAM-), Admin-only sponsored grants (ADM-), and Founder Margin floor enforced
  assert.match(rulesContent, /incoming\(\)\.hasCompletedPurchase == true/);
  assert.match(rulesContent, /incoming\(\)\.paidOrderId is string/);
  assert.match(rulesContent, /incoming\(\)\.paidOrderId\.matches\('\^FAM-\[A-Za-z0-9_\\\\-\]\{6,60\}\$'\)/);
  assert.match(rulesContent, /isAdmin\(\)\s*\n\s*&& incoming\(\)\.paidOrderId\.matches\('\^ADM-\[A-Za-z0-9_\\\\-\]\{6,60\}\$'\)/);
  assert.match(rulesContent, /\(incoming\(\)\.referrerUid == request\.auth\.uid \|\| isAdmin\(\)\)/);
  assert.match(rulesContent, /incoming\(\)\.paymentVerified == true/);
  assert.match(rulesContent, /incoming\(\)\.founderFundAmount \* 100 >= incoming\(\)\.packagePrice \* 29/);
});

test('Payment bypass paths (confirmPreview & preview fallback) are completely removed', () => {
  assert.equal(/confirmPreview/.test(serverContent), false);
  assert.equal(/confirmPreview/.test(modalContent), false);
  assert.equal(/mode:\s*'preview'/.test(serverContent), false);
  assert.match(serverContent, /\/api\/payments\/validate-receipt/);
});

test('Admin login verification removes public email/admin leaks and supports password setup', () => {
  const appContent = fs.readFileSync(
    new URL('./src/App.tsx', import.meta.url).pathname,
    'utf8',
  );
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  const authContent = fs.readFileSync(
    new URL('./src/components/AuthPage.tsx', import.meta.url).pathname,
    'utf8',
  );
  const adminSettingsContent = fs.readFileSync(
    new URL('./src/components/admin/AdminSupportAndSecondaryViews.tsx', import.meta.url).pathname,
    'utf8',
  );
  const shellContent = fs.readFileSync(
    new URL('./src/components/dashboard/DashboardShell.tsx', import.meta.url).pathname,
    'utf8',
  );

  assert.match(serviceContent, /FOUNDER_ADMIN_EMAIL_SHA256\s*=\s*'a2f8255001df0d9b4f55657f2b4f9c9ddf19f3d5105f7b55d9772224f4fdec4a'/);
  assert.match(serviceContent, /emailVerified\s*&&\s*\(await isFounderAdminEmail\(email\)\)/);
  assert.match(serviceContent, /export async function setOrUpdateAccountPassword/);
  assert.match(serviceContent, /linkWithCredential/);
  assert.match(serviceContent, /updatePassword/);
  assert.match(authContent, /auth\/unauthorized-domain/);
  assert.match(authContent, /signInWithEmailAndPassword/);
  assert.match(authContent, /sendPasswordResetEmail/);

  // Client code (App, AuthPage, educashRealtime) must NEVER expose literal Founder email or Admin hints
  assert.equal(/priyanshu3472/i.test(appContent), false);
  assert.equal(/priyanshu3472/i.test(serviceContent), false);
  assert.equal(/priyanshu3472/i.test(authContent), false);
  assert.equal(/FOUNDER_ADMIN_EMAIL\b/.test(authContent), false);
  assert.equal(/Admin Login/i.test(authContent), false);
  assert.equal(/Founder Admin/i.test(authContent), false);
  assert.equal(/Verify & Open Admin Panel/i.test(authContent), false);

  assert.match(adminSettingsContent, /setOrUpdateAccountPassword/);
  assert.match(shellContent, /useState<DashboardTab>\(isAdmin \? 'admin' : 'home'\)/);
});

test('Admin Workspace collections enforce strict Admin-only writes and /api/admin middleware', () => {
  assert.match(rulesContent, /match\s*\/adminCourses\/\{courseId\}[\s\S]*allow create:\s*if isAdmin\(\)/);
  assert.match(rulesContent, /match\s*\/brandCampaigns\/\{campaignId\}[\s\S]*allow create:\s*if isAdmin\(\)/);
  assert.match(rulesContent, /match\s*\/affiliateOverrides\/\{userId\}[\s\S]*allow create, update:\s*if isAdmin\(\)/);
  assert.match(rulesContent, /match\s*\/adminSettings\/\{settingId\}[\s\S]*allow create, update:\s*if isAdmin\(\)/);
  assert.match(rulesContent, /allow list:\s*if isSignedIn\(\)\s*&&\s*\(isAdmin\(\)\s*\|\|\s*resource\.data\.published == true\)/);
  assert.match(rulesContent, /allow list:\s*if isSignedIn\(\)\s*&&\s*\(isAdmin\(\)\s*\|\|\s*resource\.data\.status == 'Active'\)/);
  assert.match(serverContent, /requireAdminAuth/);
  assert.match(serverContent, /\/api\/admin\/generate-quiz/);
});

test('OTP/SMS gateway code is completely removed while 10-digit phone and full name checks stay enforced', () => {
  const authContent = fs.readFileSync(
    new URL('./src/components/AuthPage.tsx', import.meta.url).pathname,
    'utf8',
  );
  const profileContent = fs.readFileSync(
    new URL('./src/components/dashboard/ProfileAccountView.tsx', import.meta.url).pathname,
    'utf8',
  );
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  const envExampleContent = fs.readFileSync(
    new URL('./.env.example', import.meta.url).pathname,
    'utf8',
  );

  // Zero SMS / OTP endpoints, Fast2SMS, or Twilio logic anywhere
  assert.equal(/\/api\/auth\/send-phone-otp|\/api\/auth\/verify-phone-otp/.test(serverContent), false);
  assert.equal(/FAST2SMS_API_KEY|TWILIO_ACCOUNT_SID|TWILIO_AUTH_TOKEN|TWILIO_PHONE_NUMBER/i.test(serverContent), false);
  assert.equal(/FAST2SMS_API_KEY|TWILIO_ACCOUNT_SID|TWILIO_AUTH_TOKEN|TWILIO_PHONE_NUMBER/i.test(envExampleContent), false);
  assert.equal(/Send OTP|Verify OTP|phoneVerificationToken|\/api\/auth\/send-phone-otp/i.test(authContent), false);
  assert.equal(/Send OTP|Verify OTP|\/api\/auth\/send-phone-otp/i.test(profileContent), false);
  assert.equal(/phoneVerificationToken/.test(modalContent), false);
  assert.equal(/phoneVerified/.test(serviceContent), false);

  // Mandatory 10-digit Indian phone and strict full name checks remain enforced
  assert.match(serverContent, /validateIndianPhone/);
  assert.match(serverContent, /validateFullName/);
  assert.match(authContent, /validateIndianPhone/);
  assert.match(authContent, /validateFullName/);
  assert.match(rulesContent, /data\.phone\.size\(\)\s*>=\s*10/);
  assert.match(rulesContent, /data\.fullName\.size\(\)\s*>=\s*3/);
  assert.match(rulesContent, /'moduleId',\s*'moduleTitle'/);
  assert.match(rulesContent, /'video'/);
});

test('Public certificate registry permits single-ID verification while preventing scraping and tampering', () => {
  assert.match(rulesContent, /match\s*\/certificates\/\{credentialId\}/);
  assert.match(
    rulesContent,
    /match\s*\/certificates\/\{credentialId\}[\s\S]*allow get:\s*if isValidId\(credentialId\);/,
  );
  assert.match(
    rulesContent,
    /match\s*\/certificates\/\{credentialId\}[\s\S]*allow list:\s*if isAdmin\(\);/,
  );
  assert.match(
    rulesContent,
    /match\s*\/certificates\/\{credentialId\}[\s\S]*incoming\(\)\.userId == request\.auth\.uid[\s\S]*allow update:\s*if false;/,
  );
});

test('FamGateway container Secrets take precedence over .env while preserving missing-key fallback', () => {
  assert.equal(/dotenv\.config\(\{\s*override:\s*true\s*\}\)/.test(serverContent), false);
  assert.match(serverContent, /dotenv\.config\(\)/);
  assert.match(serverContent, /FAMGATEWAY_SECRET_KEY/);
  assert.match(serverContent, /if\s*\(\s*!existingVal\s*&&\s*fileVal\s*\)/);
});

test('Partner progression unlock & referralCodes activeTierId sync are enforced without trusting client counts blindly', () => {
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  assert.match(rulesContent, /function expectedTierForUser\(/);
  assert.match(rulesContent, /totalRefs >= 12 \? 'premium'/);
  assert.match(rulesContent, /totalRefs >= 10 \? 'premium'/);
  assert.match(rulesContent, /totalRefs >= 8 \? 'premium'/);
  assert.match(rulesContent, /totalRefs >= 5 \? 'premium'/);
  assert.match(rulesContent, /function hasValidDirectReferralProofs\(/);
  assert.match(rulesContent, /'unlockProofRefIds'/);
  assert.match(rulesContent, /unlockProofRefIds\.size\(\)\s*<=\s*12/);
  assert.match(rulesContent, /match\s*\/referralCodes\/\{code\}[\s\S]*incoming\(\)\.activeTierId\s*==\s*expectedTierForUser\(/);
  assert.match(serviceContent, /export async function syncPartnerProgressionAndCode/);
});

test('Tier-1 passive_t1 overrides are never counted toward direct referral unlock or level-up progression', () => {
  const shellContent = fs.readFileSync(
    new URL('./src/components/dashboard/DashboardShell.tsx', import.meta.url).pathname,
    'utf8',
  );
  const subviewsContent = fs.readFileSync(
    new URL('./src/components/dashboard/DashboardSubviews.tsx', import.meta.url).pathname,
    'utf8',
  );
  const adminAffiliatesContent = fs.readFileSync(
    new URL('./src/components/admin/AdminAffiliatesPayoutsViews.tsx', import.meta.url).pathname,
    'utf8',
  );
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  const learningContent = fs.readFileSync(
    new URL('./src/utils/learningWorkspace.ts', import.meta.url).pathname,
    'utf8',
  );

  assert.match(shellContent, /r\.overrideType\s*!==\s*'passive_t1'/);
  assert.match(subviewsContent, /r\.overrideType\s*!==\s*'passive_t1'/);
  assert.match(adminAffiliatesContent, /r\.overrideType\s*!==\s*'passive_t1'/);
  assert.match(serviceContent, /computeProgressionFromReferrals[\s\S]*r\.overrideType\s*!==\s*'passive_t1'/);
  assert.equal(/youtubeUrl:\s*'[^']*playlist\?list=/.test(learningContent), false);
});

test('Order replay, referral inflation, unsafe external URLs, and unverified receipt email mismatches are blocked', () => {
  const serviceContent = fs.readFileSync(
    new URL('./src/services/educashRealtime.ts', import.meta.url).pathname,
    'utf8',
  );
  const affiliateDashContent = fs.readFileSync(
    new URL('./src/components/dashboard/AffiliateDashboardView.tsx', import.meta.url).pathname,
    'utf8',
  );
  const workerContent = fs.readFileSync(
    new URL('./cloudflare-worker.ts', import.meta.url).pathname,
    'utf8',
  );
  const draftRulesContent = fs.readFileSync(
    new URL('./DRAFT_firestore.rules', import.meta.url).pathname,
    'utf8',
  );

  assert.equal(rulesContent, draftRulesContent);
  assert.match(rulesContent, /orderId == 'ORD-' \+ incoming\(\)\.paymentOrderId/);
  assert.match(rulesContent, /referralId == 'REF-' \+ incoming\(\)\.orderId/);
  assert.match(rulesContent, /referralId == 'REFP-' \+ incoming\(\)\.orderId/);
  assert.match(rulesContent, /incoming\(\)\.commissionAmount \* 100 <= incoming\(\)\.packagePrice \* 71/);
  assert.match(rulesContent, /hasCompletedPurchase == true/);
  assert.match(rulesContent, /data\.targetUrl\.matches\('\^https\?:\/\/\.\*'\)/);
  assert.match(rulesContent, /data\.attachmentDataUrl\.matches\('\^data:image\/\(jpeg\|jpg\|png\|webp\);base64,\[A-Za-z0-9\+\/=\]\+\$'\)/);

  assert.match(serviceContent, /`ORD-\$\{cleanPaymentOrderId\}`/);
  assert.match(serviceContent, /`REF-\$\{order\.orderId\}`/);
  assert.match(serviceContent, /`REFP-\$\{order\.orderId\}`/);
  assert.match(serviceContent, /isSafeRasterImageDataUrl/);
  assert.match(serviceContent, /isSafeExternalHttpUrl/);
  assert.match(affiliateDashContent, /isSafeExternalHttpUrl\(c\.targetUrl\)/);
  assert.match(affiliateDashContent, /isSafeExternalHttpUrl\(activeLinkResource\.url\)/);

  assert.match(serverContent, /verifyFirebaseUserBearerHeader/);
  assert.match(serverContent, /X-Content-Type-Options/);
  assert.match(workerContent, /!rEmail \|\|[\s\S]*rEmail !== buyerEmail/);
  assert.match(workerContent, /X-Content-Type-Options/);
});

