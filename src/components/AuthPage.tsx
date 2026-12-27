import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { CINEMATIC_COURSES } from '../data/courses';
import { auth, googleProvider } from '../lib/firebase';
import { FOUNDER_ADMIN_EMAIL } from '../services/educashRealtime';
import {
  COMMISSION_TIERS,
  formatWholeRupees,
  type TierId,
} from '../utils/affiliateEngine';
import {
  normalizeFullName,
  normalizeIndianPhone,
  validateFullName,
  validateIndianPhone,
  validateLoginForm,
  validateSignUpForm,
  type FieldErrors,
  type LoginFormValues,
  type SignUpFormValues,
} from '../utils/authValidation';
import { normalizeReferralCode } from '../utils/referralAttribution';
import { EduCashLogo } from './EduCashLogo';
import {
  FamGatewayCheckoutModal,
  type ClientPaymentReceipt,
} from './FamGatewayCheckoutModal';

export interface PendingGoogleUser {
  uid: string;
  displayName: string;
  email: string;
}

interface AuthPageProps {
  initialMode: 'login' | 'signup';
  preselectedPackId?: string;
  initialReferralCode?: string;
  pendingGoogleUser?: PendingGoogleUser | null;
  pendingAdminVerifyEmail?: string | null;
  onAdminVerifiedRefresh?: () => Promise<boolean>;
  onBackHome: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onCompleteOnboarding: (params: {
    uid: string;
    fullName: string;
    email: string;
    phone: string;
    packId: TierId;
    referralCodeInput: string;
    paymentOrderId: string;
    utrNumber: string | null;
    paymentReceipt: ClientPaymentReceipt;
  }) => Promise<void>;
}

const PACK_TO_TIER_ID: Record<string, TierId> = {
  'digital-marketing': 'startup',
  'ai-content-creation': 'standard',
  'ui-ux-figma': 'creator',
  'sales-business': 'pro',
  'full-stack-web': 'premium',
};

function mapAuthError(err: unknown): { message: string; unauthorizedHost?: string } {
  const code = (err as { code?: string })?.code ?? '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (code === 'auth/unauthorized-domain') {
    return {
      message: `Google Sign-In is blocked because "${host || 'this domain'}" is not added under Firebase Authorized Domains yet. Add it in Firebase Console → Authentication → Settings → Authorized domains, OR log in below using Email & Password (works on all domains).`,
      unauthorizedHost: host || undefined,
    };
  }
  if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
    return {
      message: 'Google Sign-In popup was blocked by your browser shields. Allow popups for this site or sign in using Email & Password below.',
    };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { message: 'Google sign-in popup was closed. Please try again.' };
  }
  if (code === 'auth/operation-not-allowed') {
    return { message: 'Email/password sign-in is disabled. Please use "Continue with Google".' };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      message:
        'Invalid email or password. If you usually sign in with Google, click "Set / Forgot Password?" below or use Continue with Google.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return { message: 'An account with this email already exists. Try Login or Google Sign-In.' };
  }
  if (code === 'auth/too-many-requests') {
    return { message: 'Too many attempts. Please wait a minute and try again.' };
  }
  if (err instanceof Error && err.message) {
    return { message: err.message };
  }
  return { message: 'Authentication failed. Please try again.' };
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode,
  preselectedPackId,
  initialReferralCode,
  pendingGoogleUser = null,
  pendingAdminVerifyEmail = null,
  onAdminVerifiedRefresh,
  onBackHome,
  onSwitchMode,
  onCompleteOnboarding,
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const [loginValues, setLoginValues] = useState<LoginFormValues>({
    identifier: '',
    password: '',
  });
  const [loginErrors, setLoginErrors] = useState<FieldErrors<LoginFormValues>>({});

  const [signUpValues, setSignUpValues] = useState<SignUpFormValues>({
    fullName: pendingGoogleUser?.displayName ?? '',
    email: pendingGoogleUser?.email ?? '',
    phone: '',
    packId: preselectedPackId || CINEMATIC_COURSES[0].id,
    referralCode: initialReferralCode ? normalizeReferralCode(initialReferralCode) : '',
    password: '',
  });
  const [signUpErrors, setSignUpErrors] = useState<FieldErrors<SignUpFormValues>>({});

  // Onboarding details when signed in with Google for the first time
  const [onboardingName, setOnboardingName] = useState(() => {
    const initial = normalizeFullName(pendingGoogleUser?.displayName ?? '');
    return initial === 'EduCash Learner' ? '' : initial;
  });
  const [onboardingPhone, setOnboardingPhone] = useState('');
  const [onboardingPackId, setOnboardingPackId] = useState<string>(
    preselectedPackId || CINEMATIC_COURSES[0].id,
  );
  const [onboardingReferral, setOnboardingReferral] = useState<string>(
    initialReferralCode ? normalizeReferralCode(initialReferralCode) : '',
  );
  const [onboardingErrors, setOnboardingErrors] = useState<{ fullName?: string; phone?: string }>({});

  // Pending checkout submission waiting on FamGateway UPI confirmation
  const [checkoutDraft, setCheckoutDraft] = useState<{
    kind: 'google' | 'email';
    packId: TierId;
    fullName: string;
    email: string;
    phone: string;
    referralCode: string;
    password?: string;
    uid?: string;
  } | null>(null);

  const isFounderAdminIdentifier =
    loginValues.identifier.trim().toLowerCase() === FOUNDER_ADMIN_EMAIL;

  const setMappedError = (err: unknown) => {
    const mapped = mapAuthError(err);
    setAuthError(mapped.message);
    setUnauthorizedHost(mapped.unauthorizedHost ?? null);
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setUnauthorizedHost(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      // App.tsx's onAuthStateChanged listener handles routing to Admin Panel, Dashboard, or Google Onboarding
    } catch (err) {
      setMappedError(err);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCopyUnauthorizedHost = async () => {
    if (!unauthorizedHost) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSendPasswordReset = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setUnauthorizedHost(null);
    const email = loginValues.identifier.trim();
    if (!email || !email.includes('@')) {
      setAuthError('Enter your Email Address above first, then click "Set / Forgot Password?".');
      return;
    }
    setAuthBusy(true);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(
        `Password setup/reset email sent to ${email}. Check Inbox or Spam, set your password, and click Login to Dashboard.`,
      );
    } catch (err) {
      setMappedError(err);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCompleteGoogleOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser) return;
    setAuthError(null);

    const normalizedName = normalizeFullName(onboardingName);
    setOnboardingName(normalizedName);
    const nameErr = validateFullName(normalizedName);
    const cleanPhone = normalizeIndianPhone(onboardingPhone);
    const phoneErr = validateIndianPhone(onboardingPhone);

    const nextOnboardErrors: { fullName?: string; phone?: string } = {};
    if (nameErr) nextOnboardErrors.fullName = nameErr;
    if (phoneErr) nextOnboardErrors.phone = phoneErr;

    setOnboardingErrors(nextOnboardErrors);
    if (nextOnboardErrors.fullName || nextOnboardErrors.phone) {
      setAuthError(nextOnboardErrors.fullName || nextOnboardErrors.phone || null);
      return;
    }

    setOnboardingPhone(cleanPhone);
    const tierId = PACK_TO_TIER_ID[onboardingPackId] ?? 'startup';
    setCheckoutDraft({
      kind: 'google',
      packId: tierId,
      fullName: normalizedName,
      email: pendingGoogleUser.email,
      phone: cleanPhone,
      referralCode: onboardingReferral.trim(),
      uid: pendingGoogleUser.uid,
    });
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setUnauthorizedHost(null);
    const errs = validateLoginForm(loginValues);
    setLoginErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const identifier = loginValues.identifier.trim();
    if (!identifier.includes('@')) {
      setAuthError('Please enter your registered email address or use "Continue with Google".');
      return;
    }

    setAuthBusy(true);
    try {
      await signInWithEmailAndPassword(auth, identifier, loginValues.password);
    } catch (err) {
      setMappedError(err);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const normalizedName = normalizeFullName(signUpValues.fullName);
    const cleanPhone = normalizeIndianPhone(signUpValues.phone);
    const normalizedValues: SignUpFormValues = {
      ...signUpValues,
      fullName: normalizedName,
      phone: cleanPhone,
    };
    setSignUpValues(normalizedValues);

    const errs = validateSignUpForm(normalizedValues);
    setSignUpErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const tierId = PACK_TO_TIER_ID[normalizedValues.packId] ?? 'startup';
    setCheckoutDraft({
      kind: 'email',
      packId: tierId,
      fullName: normalizedName,
      email: normalizedValues.email.trim(),
      phone: cleanPhone,
      referralCode: normalizedValues.referralCode.trim(),
      password: normalizedValues.password,
    });
  };

  const handlePaymentConfirmed = async (payment: {
    orderId: string;
    utrNumber: string | null;
    paymentReceipt: ClientPaymentReceipt;
  }) => {
    if (!checkoutDraft) return;
    if (!payment.orderId || !payment.paymentReceipt?.sig) {
      setAuthError('Verified FamGateway payment receipt is required before account activation.');
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (checkoutDraft.kind === 'google' && checkoutDraft.uid) {
        await onCompleteOnboarding({
          uid: checkoutDraft.uid,
          fullName: checkoutDraft.fullName,
          email: checkoutDraft.email,
          phone: checkoutDraft.phone,
          packId: checkoutDraft.packId,
          referralCodeInput: checkoutDraft.referralCode,
          paymentOrderId: payment.orderId,
          utrNumber: payment.utrNumber,
          paymentReceipt: payment.paymentReceipt,
        });
      } else if (checkoutDraft.kind === 'email' && checkoutDraft.password) {
        const cred = await createUserWithEmailAndPassword(
          auth,
          checkoutDraft.email,
          checkoutDraft.password,
        );
        void sendEmailVerification(cred.user).catch(() => {});
        await onCompleteOnboarding({
          uid: cred.user.uid,
          fullName: checkoutDraft.fullName,
          email: checkoutDraft.email,
          phone: checkoutDraft.phone,
          packId: checkoutDraft.packId,
          referralCodeInput: checkoutDraft.referralCode,
          paymentOrderId: payment.orderId,
          utrNumber: payment.utrNumber,
          paymentReceipt: payment.paymentReceipt,
        });
      }
      setCheckoutDraft(null);
    } catch (err) {
      setMappedError(err);
      setCheckoutDraft(null);
    } finally {
      setAuthBusy(false);
    }
  };

  const switchMode = (nextMode: 'login' | 'signup') => {
    setShowPassword(false);
    setAuthError(null);
    setAuthNotice(null);
    setUnauthorizedHost(null);
    onSwitchMode(nextMode);
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-white flex flex-col relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(212,175,55,0.14),transparent_70%)]"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-white/[0.07] bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <button
            type="button"
            onClick={onBackHome}
            aria-label="EduCash Home"
            className="cursor-pointer"
          >
            <EduCashLogo size="md" />
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md rounded-2xl bg-[#121824]/95 border border-[#D4AF37]/35 shadow-[0_24px_60px_rgba(0,0,0,0.65)] p-6 sm:p-8">
          {pendingAdminVerifyEmail ? (
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F3DC8B] text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Founder Admin Verification</span>
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Verify Admin Email
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Admin email <span className="text-[#F3DC8B] font-semibold">{pendingAdminVerifyEmail}</span> is recognized, and requires email verification before entering the Admin Panel.
              </p>

              {authNotice && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2.5 text-xs text-emerald-300">
                  {authNotice}
                </div>
              )}
              {authError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-300">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setAuthBusy(true);
                  try {
                    const ok = onAdminVerifiedRefresh ? await onAdminVerifiedRefresh() : false;
                    if (!ok) {
                      setAuthError('Email is not verified yet. Open the verification link in your inbox, then click again.');
                    }
                  } catch (err) {
                    setMappedError(err);
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-sm cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{authBusy ? 'Checking Verification...' : "I've Verified — Open Admin Panel"}</span>
              </button>

              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  if (!auth.currentUser) return;
                  setAuthError(null);
                  setAuthBusy(true);
                  try {
                    await sendEmailVerification(auth.currentUser);
                    setAuthNotice(`Verification link sent to ${pendingAdminVerifyEmail}. Check Inbox or Spam.`);
                  } catch (err) {
                    setMappedError(err);
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                Send Verification Link Again
              </button>

              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="w-full text-center text-xs text-slate-400 hover:text-white pt-1 cursor-pointer"
              >
                Sign out / use Google Sign-In
              </button>
            </div>
          ) : pendingGoogleUser ? (
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Complete Enrollment
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-400">
                Signed in as <span className="text-[#F3DC8B]">{pendingGoogleUser.email}</span>. Choose your Skill Pack to reserve your unique EduCash referral code.
              </p>

              <form onSubmit={handleCompleteGoogleOnboarding} className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="onboard-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Full Name (First &amp; Last Name)
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="onboard-name"
                      type="text"
                      value={onboardingName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOnboardingName(val);
                        if (onboardingErrors.fullName) {
                          setOnboardingErrors((prev) => ({
                            ...prev,
                            fullName: validateFullName(val) ?? undefined,
                          }));
                        }
                      }}
                      onBlur={() => {
                        const normalized = normalizeFullName(onboardingName);
                        setOnboardingName(normalized);
                        setOnboardingErrors((prev) => ({
                          ...prev,
                          fullName: validateFullName(normalized) ?? undefined,
                        }));
                      }}
                      placeholder="e.g. Priya Sharma"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white"
                    />
                  </div>
                  {onboardingErrors.fullName && (
                    <p className="mt-1 text-xs text-rose-400">{onboardingErrors.fullName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="onboard-phone" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Mobile Number (10-digit)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="onboard-phone"
                      type="tel"
                      maxLength={13}
                      required
                      value={onboardingPhone}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setOnboardingPhone(nextVal);
                        if (onboardingErrors.phone) {
                          setOnboardingErrors((prev) => ({
                            ...prev,
                            phone: validateIndianPhone(nextVal) ?? undefined,
                          }));
                        }
                      }}
                      onBlur={() => {
                        const pErr = validateIndianPhone(onboardingPhone);
                        setOnboardingErrors((prev) => ({ ...prev, phone: pErr ?? undefined }));
                      }}
                      placeholder="9876543210"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white tabular-nums"
                    />
                  </div>
                  {onboardingErrors.phone && (
                    <p className="mt-1.5 text-xs text-rose-400">{onboardingErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="onboard-referral" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Referral Code (Optional)
                  </label>
                  <input
                    id="onboard-referral"
                    type="text"
                    value={onboardingReferral}
                    onChange={(e) => setOnboardingReferral(e.target.value.toLowerCase())}
                    placeholder="e.g. pri-7k9xm"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="onboard-pack" className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Select Skill Pack
                  </label>
                  <select
                    id="onboard-pack"
                    value={onboardingPackId}
                    onChange={(e) => setOnboardingPackId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white"
                  >
                    {CINEMATIC_COURSES.map((pack) => {
                      const tier =
                        COMMISSION_TIERS.find((t) => t.id === PACK_TO_TIER_ID[pack.id]) ??
                        COMMISSION_TIERS[0];
                      return (
                        <option key={pack.id} value={pack.id}>
                          {tier.packName} — {formatWholeRupees(tier.packagePrice)} ({tier.commissionPercent}% COMMISSION)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {authError && <p className="text-xs text-rose-400">{authError}</p>}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-sm transition-all cursor-pointer"
                >
                  <span>{authBusy ? 'Setting up Workspace...' : 'Activate Account & Enter Dashboard'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="w-full text-center text-xs text-slate-400 hover:text-white pt-1 cursor-pointer"
                >
                  Use a different Google account
                </button>
              </form>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0B0E14] border border-white/[0.08] mb-5" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={initialMode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    initialMode === 'login'
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={initialMode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    initialMode === 'signup'
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {/* Primary Firebase Google Authentication Button */}
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="w-full mb-5 inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-white hover:bg-slate-100 text-[#0B0E14] font-bold text-sm transition-colors cursor-pointer shadow-sm"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{authBusy ? 'Connecting...' : 'Continue with Google'}</span>
              </button>

              <div className="relative mb-5 flex items-center">
                <div className="flex-1 border-t border-white/10" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-slate-500">
                  Or with email
                </span>
                <div className="flex-1 border-t border-white/10" />
              </div>

              {authNotice && (
                <div className="mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2.5 text-xs text-emerald-300">
                  {authNotice}
                </div>
              )}

              {authError && (
                <div className="mb-4 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-300 space-y-2">
                  <p>{authError}</p>
                  {unauthorizedHost && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-rose-500/20">
                      <code className="text-[11px] font-mono text-rose-200 truncate">
                        {unauthorizedHost}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyUnauthorizedHost()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedHost ? 'Copied' : 'Copy Domain'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {initialMode === 'login' ? (
                <div>
                  <h1 className="text-xl font-bold text-white tracking-tight">Welcome back</h1>
                  <p className="mt-1 text-xs text-slate-400">
                    Sign in to access your EduCash courses, affiliate panel, or Founder Admin workspace.
                  </p>

                  {isFounderAdminIdentifier && (
                    <div className="mt-3 rounded-xl bg-[#D4AF37]/12 border border-[#D4AF37]/45 px-3.5 py-2.5 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#F3DC8B] shrink-0 mt-0.5" />
                      <div className="text-[11px] text-[#F3DC8B] leading-relaxed">
                        <span className="font-bold">Founder Admin Email Recognized:</span> Verify with your password or Continue with Google to open the Admin Panel directly.
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} noValidate className="mt-4 space-y-3.5">
                    <div>
                      <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-identifier"
                          type="email"
                          value={loginValues.identifier}
                          onChange={(e) => {
                            setLoginValues({ ...loginValues, identifier: e.target.value });
                            if (loginErrors.identifier) setLoginErrors({ ...loginErrors, identifier: undefined });
                          }}
                          placeholder="you@example.com"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600"
                        />
                      </div>
                      {loginErrors.identifier && (
                        <p className="mt-1.5 text-xs text-rose-400">{loginErrors.identifier}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="login-password" className="block text-xs font-semibold text-slate-300">
                          Password
                        </label>
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => void handleSendPasswordReset()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F3DC8B] hover:underline cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Set / Forgot Password?</span>
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={loginValues.password}
                          onChange={(e) => {
                            setLoginValues({ ...loginValues, password: e.target.value });
                            if (loginErrors.password) setLoginErrors({ ...loginErrors, password: undefined });
                          }}
                          placeholder="Enter your password"
                          className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {loginErrors.password && (
                        <p className="mt-1.5 text-xs text-rose-400">{loginErrors.password}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full mt-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-sm transition-all cursor-pointer"
                    >
                      <span>
                        {isFounderAdminIdentifier ? 'Verify & Open Admin Panel' : 'Login to Dashboard'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="mt-4 pt-3.5 border-t border-white/[0.08] flex flex-col items-center gap-2 text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError(null);
                        setAuthNotice(null);
                        setLoginErrors({});
                        setLoginValues((prev) => ({ ...prev, identifier: FOUNDER_ADMIN_EMAIL }));
                      }}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F3DC8B] hover:underline cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Admin Login ({FOUNDER_ADMIN_EMAIL})</span>
                    </button>
                    <p>
                      New to EduCash?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="text-[#F3DC8B] hover:underline font-semibold cursor-pointer"
                      >
                        Create an account
                      </button>
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <h1 className="text-xl font-bold text-white tracking-tight">Create your account</h1>
                  <p className="mt-1 text-xs text-slate-400">
                    Enroll in high-income skills and get your unique referral code.
                  </p>

                  <form onSubmit={handleSignUpSubmit} noValidate className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Full Name (First &amp; Last Name)
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="signup-name"
                          type="text"
                          value={signUpValues.fullName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSignUpValues({ ...signUpValues, fullName: val });
                            if (signUpErrors.fullName) {
                              setSignUpErrors({ ...signUpErrors, fullName: validateFullName(val) ?? undefined });
                            }
                          }}
                          onBlur={() => {
                            const normalized = normalizeFullName(signUpValues.fullName);
                            setSignUpValues((prev) => ({ ...prev, fullName: normalized }));
                            setSignUpErrors((prev) => ({
                              ...prev,
                              fullName: validateFullName(normalized) ?? undefined,
                            }));
                          }}
                          placeholder="e.g. Priya Sharma (min 3 characters)"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600"
                        />
                      </div>
                      {signUpErrors.fullName && (
                        <p className="mt-1 text-xs text-rose-400">{signUpErrors.fullName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Email Address (Used for Login)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="signup-email"
                          type="email"
                          value={signUpValues.email}
                          onChange={(e) => {
                            setSignUpValues({ ...signUpValues, email: e.target.value });
                            if (signUpErrors.email) setSignUpErrors({ ...signUpErrors, email: undefined });
                          }}
                          placeholder="you@example.com"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600"
                        />
                      </div>
                      {signUpErrors.email && (
                        <p className="mt-1 text-xs text-rose-400">{signUpErrors.email}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="signup-phone" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Mobile Number (10-digit)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="signup-phone"
                          type="tel"
                          maxLength={13}
                          required
                          value={signUpValues.phone}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setSignUpValues({ ...signUpValues, phone: nextVal });
                            if (signUpErrors.phone) {
                              setSignUpErrors({
                                ...signUpErrors,
                                phone: validateIndianPhone(nextVal) ?? undefined,
                              });
                            }
                          }}
                          onBlur={() => {
                            const pErr = validateIndianPhone(signUpValues.phone);
                            setSignUpErrors((prev) => ({ ...prev, phone: pErr ?? undefined }));
                          }}
                          placeholder="9876543210"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600 tabular-nums"
                        />
                      </div>
                      {signUpErrors.phone && (
                        <p className="mt-1 text-xs text-rose-400">{signUpErrors.phone}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="signup-referral" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Referral Code (Optional)
                      </label>
                      <input
                        id="signup-referral"
                        type="text"
                        value={signUpValues.referralCode}
                        onChange={(e) =>
                          setSignUpValues({
                            ...signUpValues,
                            referralCode: e.target.value.toLowerCase(),
                          })
                        }
                        placeholder="e.g. pri-7k9xm"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600 font-mono"
                      />
                    </div>

                    <div>
                      <label htmlFor="signup-pack" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Select Skill Pack
                      </label>
                      <select
                        id="signup-pack"
                        value={signUpValues.packId}
                        onChange={(e) => setSignUpValues({ ...signUpValues, packId: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white"
                      >
                        {CINEMATIC_COURSES.map((pack) => {
                          const tier =
                            COMMISSION_TIERS.find((t) => t.id === PACK_TO_TIER_ID[pack.id]) ??
                            COMMISSION_TIERS[0];
                          return (
                            <option key={pack.id} value={pack.id}>
                              {tier.packName} — {formatWholeRupees(tier.packagePrice)} ({tier.commissionPercent}% COMMISSION)
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="signup-password" className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Create Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="signup-password"
                          type={showPassword ? 'text' : 'password'}
                          value={signUpValues.password}
                          onChange={(e) => {
                            setSignUpValues({ ...signUpValues, password: e.target.value });
                            if (signUpErrors.password) setSignUpErrors({ ...signUpErrors, password: undefined });
                          }}
                          placeholder="Minimum 6 characters"
                          className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-white placeholder:text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {signUpErrors.password && (
                        <p className="mt-1 text-xs text-rose-400">{signUpErrors.password}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full mt-2 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-sm transition-all cursor-pointer"
                    >
                      <span>Create Account &amp; Enter Dashboard</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>

                  <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-center gap-2 text-[11px] text-slate-400">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>UPI &amp; NetBanking Secure &bull; ISO Certified Platform</span>
                  </div>

                  <p className="mt-4 text-center text-xs text-slate-400">
                    Already enrolled?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="text-[#F3DC8B] hover:underline font-semibold cursor-pointer"
                    >
                      Login here
                    </button>
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {checkoutDraft && (
        <FamGatewayCheckoutModal
          isOpen={Boolean(checkoutDraft)}
          packId={checkoutDraft.packId}
          buyerName={checkoutDraft.fullName}
          buyerEmail={checkoutDraft.email}
          buyerPhone={checkoutDraft.phone}
          userId={checkoutDraft.uid}
          onClose={() => setCheckoutDraft(null)}
          onPaymentConfirmed={handlePaymentConfirmed}
        />
      )}
    </div>
  );
};
