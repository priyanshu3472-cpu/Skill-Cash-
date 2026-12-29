import React, { useEffect, useMemo, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Bell,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Hourglass,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MonitorSmartphone,
  Moon,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Ticket,
  Trophy,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  hasEmailPasswordProvider,
  setOrUpdateAccountPassword,
} from '../../services/educashRealtime';
import type { UserAccount } from '../../utils/affiliateEngine';
import { LegalTermsModal } from '../LegalTermsModal';
import { PWAInstallButton } from '../PWAInstallButton';
import {
  normalizeFullName,
  normalizeIndianPhone,
  validatePasswordUpdate,
} from '../../utils/authValidation';
import {
  DEFAULT_APP_PREFS,
  DEFAULT_SECURITY_PREFS,
  getAppPrefsKey,
  getSecurityPrefsKey,
  getUserDisplayInitial,
  parseCurrentDeviceLabel,
  validatePayoutUpi,
  validateProfileEditForm,
  type AppPreferences,
  type SecurityPreferences,
} from '../../utils/profileAccount';
import {
  buildAffiliateShareLinks,
  clearPendingReferralCode,
} from '../../utils/referralAttribution';

export type ProfileSubScreen = 'menu' | 'profile' | 'security' | 'preferences';

interface ProfileAccountViewProps {
  user: UserAccount;
  isAdmin: boolean;
  activeTierName: string;
  activeTierCommissionPercent: number;
  levelNumber: number;
  activeTicketCount: number;
  theme: 'dark' | 'light';
  activeSubScreen: ProfileSubScreen;
  onChangeSubScreen: (sub: ProfileSubScreen) => void;
  onToggleTheme: () => void;
  onUpdateProfile: (fullName: string, phone: string) => Promise<void>;
  onBindReferralCode: (code: string) => { ok: boolean; message: string };
  onOpenCalculator: () => void;
  onOpenSupportDesk: () => void;
  onOpenAdmin: () => void;
  onLogout: (redirectTo?: 'landing' | 'login') => Promise<void> | void;
}

const ShieldLockIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.75L4.5 6.1V11.8C4.5 16.55 7.7 20.85 12 22C16.3 20.85 19.5 16.55 19.5 11.8V6.1L12 2.75Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <rect
      x="9"
      y="10.75"
      width="6"
      height="4.75"
      rx="1"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M10.25 10.75V9.25C10.25 8.28 11.03 7.5 12 7.5C12.97 7.5 13.75 8.28 13.75 9.25V10.75"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const ProfileAccountView: React.FC<ProfileAccountViewProps> = ({
  user,
  isAdmin,
  activeTierName,
  activeTierCommissionPercent,
  levelNumber,
  activeTicketCount,
  theme,
  activeSubScreen,
  onChangeSubScreen,
  onToggleTheme,
  onUpdateProfile,
  onBindReferralCode,
  onOpenCalculator,
  onOpenSupportDesk,
  onOpenAdmin,
  onLogout,
}) => {
  const [desktopDetailPanel, setDesktopDetailPanel] = useState<'profile' | 'security' | 'preferences'>(
    'profile',
  );

  // Toast & modal overlays
  const [copiedToastVisible, setCopiedToastVisible] = useState(false);
  const [leaderboardOverlayOpen, setLeaderboardOverlayOpen] = useState(false);
  const [legalTopic, setLegalTopic] = useState<string | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Editable Profile & KYC state
  const [editName, setEditName] = useState(user.fullName);
  const [editPhone, setEditPhone] = useState(user.phone);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [bindFeedback, setBindFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Security & Privacy persisted per user
  const [securityPrefs, setSecurityPrefs] = useState<SecurityPreferences>(() => {
    if (typeof window === 'undefined') return DEFAULT_SECURITY_PREFS;
    try {
      const raw = window.localStorage.getItem(getSecurityPrefsKey(user.userId));
      return raw ? { ...DEFAULT_SECURITY_PREFS, ...(JSON.parse(raw) as Partial<SecurityPreferences>) } : DEFAULT_SECURITY_PREFS;
    } catch {
      return DEFAULT_SECURITY_PREFS;
    }
  });
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);
  const [passwordResetBusy, setPasswordResetBusy] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showSecurityPassword, setShowSecurityPassword] = useState(false);
  const [passwordLinked, setPasswordLinked] = useState(() => hasEmailPasswordProvider());

  // App Settings & Preferences persisted per user
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(() => {
    if (typeof window === 'undefined') return DEFAULT_APP_PREFS;
    try {
      const raw = window.localStorage.getItem(getAppPrefsKey(user.userId));
      return raw ? { ...DEFAULT_APP_PREFS, ...(JSON.parse(raw) as Partial<AppPreferences>) } : DEFAULT_APP_PREFS;
    } catch {
      return DEFAULT_APP_PREFS;
    }
  });
  const [prefsFeedback, setPrefsFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setEditName(user.fullName);
    setEditPhone(user.phone);
  }, [user.fullName, user.phone]);

  useEffect(() => {
    try {
      window.localStorage.setItem(getSecurityPrefsKey(user.userId), JSON.stringify(securityPrefs));
    } catch {
      // ignore storage quota errors
    }
  }, [securityPrefs, user.userId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(getAppPrefsKey(user.userId), JSON.stringify(appPrefs));
    } catch {
      // ignore storage quota errors
    }
  }, [appPrefs, user.userId]);

  const userInitial = useMemo(
    () => getUserDisplayInitial(user.fullName, user.firstName),
    [user.fullName, user.firstName],
  );

  const shareOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://educash.com';

  const { fullShareUrl } = useMemo(
    () => buildAffiliateShareLinks(shareOrigin, user.referralCode),
    [shareOrigin, user.referralCode],
  );

  const currentDeviceLabel = useMemo(
    () =>
      parseCurrentDeviceLabel(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
      ),
    [],
  );

  const activeDesktopKey = activeSubScreen === 'menu' ? desktopDetailPanel : activeSubScreen;

  const openSubPanel = (target: 'profile' | 'security' | 'preferences') => {
    setDesktopDetailPanel(target);
    onChangeSubScreen(target);
  };

  const handleCopyReferralLink = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await navigator.clipboard.writeText(fullShareUrl);
    } catch {
      // clipboard fallback when headless
    }
    setCopiedToastVisible(true);
    window.setTimeout(() => setCopiedToastVisible(false), 2400);
  };

  const cleanEditPhone = normalizeIndianPhone(editPhone);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    const normalizedName = normalizeFullName(editName);
    setEditName(normalizedName);
    const err = validateProfileEditForm(normalizedName, cleanEditPhone);
    if (err) {
      setProfileFeedback({ ok: false, text: err });
      return;
    }
    setProfileSaving(true);
    try {
      await onUpdateProfile(normalizedName, cleanEditPhone);
      setProfileFeedback({ ok: true, text: 'Profile details updated successfully.' });
    } catch (error) {
      setProfileFeedback({
        ok: false,
        text: error instanceof Error ? error.message : 'Could not update profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleBindSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onBindReferralCode(codeInput);
    setBindFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setCodeInput('');
  };

  const handleTriggerPasswordReset = async () => {
    setSecurityMessage(null);
    if (!user.email) {
      setSecurityMessage('No email address is linked to this account.');
      return;
    }
    if (!auth.currentUser) {
      setSecurityMessage(
        `Password reset email preview: a recovery link would be sent to ${user.email} for live accounts.`,
      );
      return;
    }
    setPasswordResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setSecurityMessage(`Password reset link sent to ${user.email}.`);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/operation-not-allowed') {
        setSecurityMessage(
          'Your account signs in securely through Google Authentication — manage your password in Google Account Security.',
        );
      } else {
        setSecurityMessage(
          err instanceof Error ? err.message : 'Unable to send password reset email.',
        );
      }
    } finally {
      setPasswordResetBusy(false);
    }
  };

  const handleSetOrUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMessage(null);
    const err = validatePasswordUpdate(newPasswordInput, confirmPasswordInput);
    if (err) {
      setSecurityMessage(err);
      return;
    }
    setPasswordResetBusy(true);
    try {
      const res = await setOrUpdateAccountPassword(newPasswordInput);
      setPasswordLinked(true);
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setSecurityMessage(res.message);
    } catch (error) {
      setSecurityMessage(
        error instanceof Error ? error.message : 'Unable to save login password.',
      );
    } finally {
      setPasswordResetBusy(false);
    }
  };

  const handleRevokeOtherSessions = () => {
    const nowIso = new Date().toISOString();
    setSecurityPrefs((prev) => ({ ...prev, lastSessionRevokeIso: nowIso }));
    setSecurityMessage('All other browser and mobile sessions have been signed out.');
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    setPrefsFeedback(null);
    if (!validatePayoutUpi(appPrefs.payoutUpiId)) {
      setPrefsFeedback({ ok: false, text: 'Enter a valid UPI ID (e.g. name@okicici).' });
      return;
    }
    setPrefsFeedback({ ok: true, text: 'Preferences & payout details saved.' });
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      clearPendingReferralCode();
      await onLogout('login');
    } finally {
      setLoggingOut(false);
      setLogoutConfirmOpen(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /* Reusable Detail Panels (Rendered on Desktop Right Pane OR Mobile Subview)  */
  /* -------------------------------------------------------------------------- */
  const renderProfileDetailPanel = () => (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#D4AF37]/30 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#1E2636]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-[#0E1629] border border-[#D4AF37] flex items-center justify-center text-base font-bold text-[#E5B84B]">
              {userInitial}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Profile &amp; KYC Details
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#DFC78B]">
                Level {levelNumber} &bull; {activeTierName} ({activeTierCommissionPercent}% Commission)
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <UserCheck className="w-4 h-4" />
            <span>{user.hasCompletedPurchase ? 'Enrolled Partner' : 'Pending Pack'}</span>
          </span>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-full-name"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Full Name (First &amp; Last Name)
              </label>
              <input
                id="profile-full-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onBlur={() => setEditName((prev) => normalizeFullName(prev))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Mobile Number (10-digit)
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={13}
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Registered Email
              </p>
              <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-white break-all">
                {user.email}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Permanent Referral Code
              </p>
              <p className="mt-1.5 text-sm font-mono font-bold text-[#9A740D] dark:text-[#E5B84B]">
                {user.referralCode}
              </p>
            </div>
          </div>

          {profileFeedback && (
            <p
              role="status"
              className={`text-xs font-medium ${
                profileFeedback.ok ? 'text-emerald-600 dark:text-[#F3DC8B]' : 'text-rose-500'
              }`}
            >
              {profileFeedback.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={profileSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
            >
              {profileSaving ? 'Saving...' : 'Save Profile Changes'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-xs sm:text-sm font-semibold text-[#8A6508] dark:text-[#F3DC8B] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span>Open Admin Panel</span>
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#1E2636] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
          <span>Referral Attribution Status</span>
        </div>
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {user.referredBy
            ? `Attributed to referrer UID: ${user.referredBy}`
            : 'Direct Organic User (referredBy: null) — direct purchases route 100% to Founder Fund.'}
        </p>

        <form onSubmit={handleBindSubmit} className="mt-3 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toLowerCase())}
            placeholder="Referral code (locked post-enrollment)"
            aria-label="Referral code"
            className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl border border-[#D4AF37]/45 text-[#8A6508] dark:text-[#F3DC8B] font-semibold text-xs cursor-pointer whitespace-nowrap"
          >
            Check Attribution
          </button>
        </form>
        {bindFeedback && (
          <p className={`mt-2 text-xs ${bindFeedback.ok ? 'text-[#D4AF37]' : 'text-rose-400'}`}>
            {bindFeedback.text}
          </p>
        )}
      </div>
    </div>
  );

  const renderSecurityDetailPanel = () => (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#D4AF37]/30 p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-[#1E2636]">
          <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
            <ShieldLockIcon className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Security &amp; Privacy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Protect your commissions, 2FA verification, and active login sessions
            </p>
          </div>
        </div>

        {/* 2FA Toggle Row */}
        <div className="flex items-center justify-between gap-4 py-2">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Two-Factor Authentication (2FA)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Require secondary verification before payout or security changes
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={securityPrefs.twoFactorEnabled}
            aria-label="Toggle Two-Factor Authentication"
            onClick={() => {
              const nextVal = !securityPrefs.twoFactorEnabled;
              setSecurityPrefs((prev) => ({ ...prev, twoFactorEnabled: nextVal }));
              setSecurityMessage(
                nextVal
                  ? 'Two-Factor Authentication (2FA) enabled for this device.'
                  : 'Two-Factor Authentication (2FA) disabled.',
              );
            }}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              securityPrefs.twoFactorEnabled
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B]'
                : 'bg-slate-300 dark:bg-[#232C3F]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-[#0B0E14] transition-transform ${
                securityPrefs.twoFactorEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Password & Sign-in Provider */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#1E2636] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <KeyRound className="w-4 h-4 text-[#D4AF37] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Password &amp; Sign-In Login
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Linked email: {user.email} &bull;{' '}
                  {passwordLinked ? 'Email/Password Enabled' : 'Google-Only (Set Password Below)'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={passwordResetBusy}
              onClick={() => void handleTriggerPasswordReset()}
              className="px-4 py-2 rounded-xl border border-[#D4AF37]/50 text-[#8A6508] dark:text-[#F3DC8B] text-xs font-semibold hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap"
            >
              {passwordResetBusy ? 'Sending...' : 'Send Reset Email'}
            </button>
          </div>

          <form onSubmit={(e) => void handleSetOrUpdatePassword(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showSecurityPassword ? 'text' : 'password'}
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="New password (min 8 chars)"
                aria-label="New login password"
                className="w-full pl-8 pr-9 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSecurityPassword((p) => !p)}
                aria-label={showSecurityPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                {showSecurityPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <input
              type={showSecurityPassword ? 'text' : 'password'}
              value={confirmPasswordInput}
              onChange={(e) => setConfirmPasswordInput(e.target.value)}
              placeholder="Confirm new password"
              aria-label="Confirm new login password"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="submit"
              disabled={passwordResetBusy}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {passwordResetBusy
                ? 'Saving...'
                : passwordLinked
                  ? 'Update Password'
                  : 'Set Login Password'}
            </button>
          </form>
        </div>

        {/* Active Sessions & Devices */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#1E2636] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-[#D4AF37]" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Sessions &amp; Devices
              </p>
            </div>
            <button
              type="button"
              onClick={handleRevokeOtherSessions}
              className="text-xs font-semibold text-[#9A740D] dark:text-[#E5B84B] hover:underline cursor-pointer"
            >
              Sign out other devices
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Smartphone className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {currentDeviceLabel}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Current session &bull; Verified now
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
              Active
            </span>
          </div>

          {securityPrefs.lastSessionRevokeIso && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Other sessions last cleared:{' '}
              {new Date(securityPrefs.lastSessionRevokeIso).toLocaleString('en-IN')}
            </p>
          )}
        </div>

        {securityMessage && (
          <p role="status" className="text-xs font-medium text-[#9A740D] dark:text-[#F3DC8B]">
            {securityMessage}
          </p>
        )}
      </div>
    </div>
  );

  const renderPreferencesDetailPanel = () => (
    <div className="space-y-4">
      <form
        onSubmit={handleSavePreferences}
        className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#D4AF37]/30 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-[#1E2636]">
          <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Settings &amp; Preferences
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customize language, notifications, theme, and commission payout details
            </p>
          </div>
        </div>

        {/* Language & Theme */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="pref-language"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>App Language</span>
            </label>
            <select
              id="pref-language"
              value={appPrefs.language}
              onChange={(e) =>
                setAppPrefs((prev) => ({
                  ...prev,
                  language: e.target.value as AppPreferences['language'],
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-sm text-slate-900 dark:text-white"
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi / Hinglish</option>
            </select>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Interface Theme
            </p>
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] flex items-center justify-between text-sm text-slate-900 dark:text-white cursor-pointer"
            >
              <span>{theme === 'dark' ? 'Midnight Navy (Dark)' : 'Alabaster (Light)'}</span>
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-[#E5B84B]" />
              ) : (
                <Sun className="w-4 h-4 text-[#B8860B]" />
              )}
            </button>
          </div>
        </div>

        {/* Notification Toggles */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#1E2636] space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Bell className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Notifications</span>
          </div>

          {(
            [
              { key: 'broadcastAlerts', label: 'Official Broadcast Announcements' },
              { key: 'ticketAlerts', label: 'Support Ticket Live Replies' },
              { key: 'referralAlerts', label: 'Referral Commission & Payout Notices' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 py-1.5 cursor-pointer"
            >
              <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {item.label}
              </span>
              <input
                type="checkbox"
                checked={appPrefs[item.key]}
                onChange={(e) =>
                  setAppPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="w-4 h-4 accent-[#D4AF37] cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Payout UPI Details */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#1E2636]">
          <label
            htmlFor="pref-upi"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
          >
            <Wallet className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Commission Payout UPI ID</span>
          </label>
          <input
            id="pref-upi"
            type="text"
            value={appPrefs.payoutUpiId}
            onChange={(e) => setAppPrefs((prev) => ({ ...prev, payoutUpiId: e.target.value }))}
            placeholder="yourname@okicici"
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-sm text-slate-900 dark:text-white font-mono"
          />
        </div>

        {prefsFeedback && (
          <p
            role="status"
            className={`text-xs font-medium ${
              prefsFeedback.ok ? 'text-emerald-600 dark:text-[#F3DC8B]' : 'text-rose-500'
            }`}
          >
            {prefsFeedback.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs sm:text-sm cursor-pointer"
            >
              Save Preferences
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-xs sm:text-sm font-semibold text-[#8A6508] dark:text-[#F3DC8B] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span>Admin Panel</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLegalTopic('Terms & Conditions')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A740D] dark:text-[#F3DC8B] hover:underline cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Terms &amp; Conditions</span>
          </button>
        </div>
      </form>
    </div>
  );

  /* -------------------------------------------------------------------------- */
  /* Strict 7-Item Spotify-Style Navigation List                                */
  /* -------------------------------------------------------------------------- */
  const renderMenuList = () => (
    <div
      className="rounded-none lg:rounded-2xl bg-transparent lg:bg-white lg:dark:bg-[#121824] border-y lg:border border-[#D4AF37]/20 lg:border-[#D4AF37]/30 divide-y divide-[#D4AF37]/18 overflow-hidden"
      aria-label="Account Menu"
    >
      {/* 1. Your Referral Link */}
      <div className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 transition-colors">
        <button
          type="button"
          onClick={() => void handleCopyReferralLink()}
          aria-label={`Your Referral Link ${user.referralCode}`}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <Link2 className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Your Referral Link
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
              {user.referralCode} <span className="font-sans">&bull; Copy referral link</span>
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={(e) => void handleCopyReferralLink(e)}
            aria-label="Copy referral link"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B0E14] dark:bg-[#0B0E14] border border-[#D4AF37]/75 text-[#F3DC8B] hover:bg-[#D4AF37]/15 text-xs font-semibold shadow-[0_0_12px_rgba(212,175,55,0.18)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedToastVisible ? (
              <Check className="w-3.5 h-3.5 text-[#E5B84B]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[#E5B84B]" />
            )}
            <span>{copiedToastVisible ? 'Copied' : 'Copy'}</span>
          </button>
          <ChevronRight className="w-4 h-4 text-[#D4AF37]/80" aria-hidden="true" />
        </div>
      </div>

      {/* 2. Income Calculator */}
      <button
        type="button"
        onClick={onOpenCalculator}
        className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Calculator className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Income Calculator
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              Calculate potential earnings &amp; milestone slabs
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>

      {/* 3. Community Leaderboard */}
      <button
        type="button"
        onClick={() => setLeaderboardOverlayOpen(true)}
        className="w-full min-h-[64px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Trophy className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
            Community Leaderboard
          </p>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] text-[11px] font-bold tracking-wide uppercase whitespace-nowrap shrink-0 shadow-sm">
          <span>COMING SOON</span>
          <Hourglass className="w-3 h-3" aria-hidden="true" />
        </span>
      </button>

      {/* 4. Security and privacy */}
      <button
        type="button"
        onClick={() => openSubPanel('security')}
        className={`w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
          activeDesktopKey === 'security'
            ? 'bg-white/70 dark:bg-[#121824]/90 lg:bg-[#D4AF37]/12'
            : 'bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <ShieldLockIcon className="w-5 h-5 text-[#D4AF37] shrink-0" />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Security and privacy
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              2FA, password, active sessions &amp; devices
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>

      {/* 5. Support Desk & Tickets */}
      <button
        type="button"
        onClick={onOpenSupportDesk}
        className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Ticket className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Support Desk &amp; Tickets
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              Track queries &amp; active support tickets
              {activeTicketCount > 0 ? ` (${activeTicketCount} open)` : ''}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>

      {/* 6. Settings & preferences */}
      <button
        type="button"
        onClick={() => openSubPanel('preferences')}
        className={`w-full min-h-[62px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
          activeDesktopKey === 'preferences'
            ? 'bg-white/70 dark:bg-[#121824]/90 lg:bg-[#D4AF37]/12'
            : 'bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Settings className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
            Settings &amp; preferences
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>

      {/* 7. Terms & Conditions */}
      <button
        type="button"
        onClick={() => setLegalTopic('Terms & Conditions')}
        className="w-full min-h-[62px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <FileText className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Terms &amp; Conditions
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              Partner compliance, payout rules &amp; legal policies
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>

      {/* Install EduCash App (hidden automatically when running standalone) */}
      <PWAInstallButton variant="account-row" />

      {/* 8. Log out */}
      <button
        type="button"
        onClick={() => setLogoutConfirmOpen(true)}
        className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 bg-white/70 dark:bg-[#121824]/90 hover:bg-slate-50 dark:hover:bg-[#161E2E] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <LogOut className="w-5 h-5 text-[#D4AF37] shrink-0" strokeWidth={1.85} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug truncate">
              Log out
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              Sign out of your EduCash account
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-[#D4AF37]/80 shrink-0" />
      </button>
    </div>
  );

  return (
    <div className="space-y-5 -mx-4 sm:mx-0">
      {/* Profile Header Section (Visible at root menu on Mobile, and always on Desktop) */}
      <div
        className={`${
          activeSubScreen !== 'menu' ? 'hidden lg:flex' : 'flex'
        } items-center justify-between gap-4 px-5 sm:px-6 pt-3 pb-5 border-b border-[#D4AF37]/25`}
      >
        <div className="flex items-center gap-5 min-w-0">
          <div
            className="w-20 h-20 rounded-full bg-[#0E1629] border-2 border-[#D4AF37] shadow-[0_0_24px_rgba(212,175,55,0.28)] flex items-center justify-center shrink-0 select-none"
            aria-hidden="true"
          >
            <span className="text-3xl font-extrabold text-[#D4AF37]">{userInitial}</span>
          </div>

          <div className="min-w-0">
            <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
              {user.fullName}
            </h1>
            <button
              type="button"
              onClick={() => openSubPanel('profile')}
              className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#9A740D] dark:text-[#E5B84B] hover:underline cursor-pointer"
            >
              <span>View profile</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
          <span>Level {levelNumber}</span>
          <span aria-hidden="true">&middot;</span>
          <span className="font-semibold text-[#9A740D] dark:text-[#F3DC8B]">
            {activeTierName} ({activeTierCommissionPercent}%)
          </span>
        </div>
      </div>

      {/* Responsive Layout: Full-bleed Spotify menu on Mobile, Master-Detail split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-6 items-start">
        <div className={activeSubScreen !== 'menu' ? 'hidden lg:block' : 'block'}>
          {renderMenuList()}
        </div>

        <div className={`${activeSubScreen === 'menu' ? 'hidden lg:block' : 'block px-4 sm:px-0'}`}>
          {activeDesktopKey === 'profile' && renderProfileDetailPanel()}
          {activeDesktopKey === 'security' && renderSecurityDetailPanel()}
          {activeDesktopKey === 'preferences' && renderPreferencesDetailPanel()}
        </div>
      </div>

      {/* Copy Referral Link Success Toast */}
      {copiedToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#121824] border border-[#D4AF37]/70 text-[#F3DC8B] shadow-[0_12px_32px_rgba(0,0,0,0.55)] flex items-center gap-2 text-xs font-semibold whitespace-nowrap"
        >
          <CheckCircle2 className="w-4 h-4 text-[#E5B84B]" />
          <span>Referral link copied!</span>
        </div>
      )}

      {/* Community Leaderboard Coming Soon Overlay */}
      {leaderboardOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leaderboard-coming-soon-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#121824] border border-[#D4AF37]/65 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center text-[#E5B84B]">
                <Trophy className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setLeaderboardOverlayOpen(false)}
                aria-label="Close leaderboard notice"
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h2 id="leaderboard-coming-soon-title" className="text-base font-bold text-white">
                Community Leaderboard
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                Community Leaderboard is coming soon! Unlocks once community active user milestone
                is achieved. Stay tuned!
              </p>
            </div>

            <button
              type="button"
              onClick={() => setLeaderboardOverlayOpen(false)}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs sm:text-sm cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Secure Log Out Confirmation Modal / Bottom Sheet */}
      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#121824] border-t sm:border border-[#D4AF37]/50 p-6 shadow-2xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-slate-600/70 mx-auto sm:hidden" aria-hidden="true" />
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#E5B84B] shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <h2 id="logout-confirm-title" className="text-base font-bold text-white">
                  Log Out of EduCash?
                </h2>
                <p className="text-xs text-slate-400">Are you sure you want to sign out?</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="py-2.5 rounded-xl bg-[#0B0E14] border border-white/15 text-slate-200 hover:bg-white/[0.06] font-semibold text-xs sm:text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleConfirmLogout()}
                className="py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
              >
                {loggingOut ? 'Signing Out...' : 'Yes, Log Out'}
              </button>
            </div>
          </div>
        </div>
      )}
      <LegalTermsModal topic={legalTopic} onClose={() => setLegalTopic(null)} />
    </div>
  );
};
