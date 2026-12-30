import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AuthPage, type PendingGoogleUser } from './components/AuthPage';
import { CertificateVerifyPage } from './components/CertificateVerifyPage';
import { FeaturedCoursesSection } from './components/FeaturedCoursesSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { PricingTiersSection } from './components/PricingTiersSection';
import { LegalTermsModal } from './components/LegalTermsModal';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { DashboardShell } from './components/dashboard/DashboardShell';
import { AdminWorkspace } from './components/admin/AdminWorkspace';
import { auth, testFirestoreConnection } from './lib/firebase';
import {
  checkIsAdminUser,
  completeUserOnboarding,
  createSponsoredUserByAdmin,
  isFounderAdminEmail,
  createSupportTicket,
  createWithdrawalRequest,
  deleteAdminCourse,
  deleteBrandCampaign,
  deleteBroadcast,
  deleteHubResource,
  fetchUserProfile,
  generateTicketCode,
  markNotificationRead,
  publishBroadcast,
  sanitizeFirestoreId,
  saveAdminCourse,
  saveAdminSettings,
  saveAffiliateOverride,
  saveBrandCampaign,
  saveHubResource,
  sendTicketMessage,
  subscribeToAdminCourses,
  subscribeToAdminSettings,
  subscribeToAffiliateOverrides,
  subscribeToAllUsersAdmin,
  subscribeToBrandCampaigns,
  subscribeToBroadcasts,
  subscribeToResources,
  subscribeToSupportTickets,
  subscribeToTicketMessages,
  subscribeToUserNotifications,
  subscribeToUserOrders,
  subscribeToUserReferrals,
  subscribeToUserWithdrawals,
  syncPartnerProgressionAndCode,
  updateOwnPhoneOrName,
  updateSupportTicketStatus,
  updateWithdrawalStatus,
  type BroadcastItem,
  type BroadcastTag,
  type HubResourceItem,
  type ReferralEventRecord,
  type ResourceCategory,
  type SupportTicketItem,
  type TicketCategory,
  type TicketMessageItem,
  type TicketStatus,
  type UserNotificationItem,
} from './services/educashRealtime';
import {
  DASHBOARD_COURSES,
  evaluateUserProgression,
  formatWholeRupees,
  routePurchaseFunds,
  type DashboardCourse,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from './utils/affiliateEngine';
import type { CreateWithdrawalParams } from './components/dashboard/AffiliateDashboardView';
import {
  captureReferralCodeInStorage,
  clearPendingReferralCode,
  extractReferralFromLocation,
  generateCandidateReferralCode,
  readPendingReferralCode,
} from './utils/referralAttribution';
import {
  normalizeFullName,
  normalizeIndianPhone,
  validateFullName,
  validateIndianPhone,
  validatePasswordUpdate,
} from './utils/authValidation';
import {
  DEFAULT_ADMIN_SETTINGS,
  buildFallbackPracticeQuiz,
  getSandboxSeedCampaigns,
  getSandboxSeedCourses,
  getSandboxSeedUsers,
  resolveAuthorizedRoute,
  type AdminCourseRecord,
  type AdminGlobalSettings,
  type AdminSectionId,
  type AffiliateOverrideRecord,
  type BrandAdPlacement,
  type BrandAdType,
  type BrandCampaignRecord,
  type BrandCampaignStatus,
} from './utils/adminWorkspace';

type ActiveView = 'landing' | 'login' | 'signup' | 'dashboard';

const STORAGE_THEME_KEY = 'educash_dashboard_theme_v1';

// Clean, zero-dummy preview profile used ONLY when ?autostart=1 is passed without a Firebase Auth session.
const SANDBOX_EMPTY_USER: UserAccount = {
  userId: 'sandbox-priya-01',
  fullName: 'Priya Verma',
  firstName: 'Priya',
  email: 'priya@educash.com',
  phone: '9876543210',
  referralCode: 'pri-7k9xm',
  referredBy: null,
  tierId: 'startup',
  totalReferrals: 0,
  withdrawalUnlocked: false,
  hasCompletedPurchase: true,
};

export default function App() {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isLocalSandboxHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const autostart = import.meta.env.DEV && isLocalSandboxHost && params?.get('autostart') === '1';
  const autostartAdmin = autostart && params?.get('admin') === '1';

  const [capturedRefCode, setCapturedRefCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const fromLoc = extractReferralFromLocation(window.location.search, window.location.pathname);
    if (fromLoc) {
      captureReferralCodeInStorage(fromLoc);
      return fromLoc;
    }
    return readPendingReferralCode();
  });

  const [authReady, setAuthReady] = useState<boolean>(autostart);
  const [isSandboxMode, setIsSandboxMode] = useState<boolean>(autostart);
  const [isAdmin, setIsAdmin] = useState<boolean>(autostartAdmin);
  const [forceStudentView, setForceStudentView] = useState<boolean>(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<PendingGoogleUser | null>(null);
  const [pendingAdminVerifyEmail, setPendingAdminVerifyEmail] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(
    autostart
      ? autostartAdmin
        ? {
            ...SANDBOX_EMPTY_USER,
            userId: 'admin-founder-01',
            fullName: 'EduCash Admin',
            firstName: 'Admin',
            email: 'admin@educash.internal',
            tierId: 'premium',
            withdrawalUnlocked: true,
          }
        : SANDBOX_EMPTY_USER
      : null,
  );
  const [activeView, setActiveView] = useState<ActiveView>(
    autostart ? 'dashboard' : 'landing',
  );

  // Live Firestore / Sandbox collections
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralEventRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>(() =>
    autostartAdmin
      ? [
          {
            id: 'wd-demo-1',
            userId: 'usr-aarav-01',
            userName: 'Aarav Sharma',
            amount: 42500,
            method: 'UPI',
            upiId: 'aarav@okicici',
            destinationLabel: 'UPI (aarav@okicici)',
            status: 'Processing',
            verificationStatus: 'Pending Verification',
            transactionId: 'EC88421A',
            createdAt: new Date(Date.now() - 1800_000).toISOString(),
          },
          {
            id: 'wd-demo-2',
            userId: 'usr-rohan-03',
            userName: 'Rohan Das',
            amount: 100000,
            method: 'Bank Transfer',
            destinationLabel: 'Bank IMPS (••••4412 • HDFC0001234)',
            status: 'Processing',
            verificationStatus: 'Verified',
            transactionId: 'EC99124B',
            createdAt: new Date(Date.now() - 7200_000).toISOString(),
          },
        ]
      : [],
  );
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>(() =>
    autostartAdmin
      ? [
          {
            id: 'bcast-demo-1',
            tag: 'PAYOUT NOTICE',
            title: 'Year-End 15% Passive Bonus Notice',
            body: 'All active Tier 2–5 affiliates qualify for accelerated IMPS settlements this week.',
            targetAudience: 'All Affiliates',
            createdByUid: 'admin-founder-01',
            createdAtIso: new Date(Date.now() - 2 * 3600_000).toISOString(),
          },
          {
            id: 'bcast-demo-2',
            tag: 'ANNOUNCEMENT',
            title: 'New Masterclass Live',
            body: 'High-Ticket Closing Masterclass curriculum updates are scheduled for rollout.',
            targetAudience: 'Tier 4 & 5',
            createdByUid: 'admin-founder-01',
            createdAtIso: new Date(Date.now() - 5 * 3600_000).toISOString(),
          },
        ]
      : [],
  );
  const [tickets, setTickets] = useState<SupportTicketItem[]>(() =>
    autostartAdmin
      ? [
          {
            id: 'tk-demo-1',
            ticketCode: '#TK-4910EC',
            userId: 'usr-aarav-01',
            userName: 'Rahul Verma',
            category: 'Affiliate Payout',
            subject: 'Issue with UPI payout',
            description: 'Checking settlement ETA for my approved UPI payout request.',
            status: 'Submitted',
            priority: 'High',
            assignedLabel: 'Queued for Support Team',
            lastMessagePreview: 'Issue with UPI payout',
            createdAtIso: new Date(Date.now() - 3 * 60_000).toISOString(),
            updatedAtIso: new Date(Date.now() - 3 * 60_000).toISOString(),
          },
          {
            id: 'tk-demo-2',
            ticketCode: '#TK-4911EC',
            userId: 'usr-sneha-04',
            userName: 'Nitya Singh',
            category: 'Course Access',
            subject: 'Pack upgrade issue',
            description: 'Upgraded to Growth Pack and waiting for Tier 2 modules.',
            status: 'Submitted',
            priority: 'Normal',
            assignedLabel: 'Queued for Support Team',
            lastMessagePreview: 'Pack upgrade issue',
            createdAtIso: new Date(Date.now() - 15 * 60_000).toISOString(),
            updatedAtIso: new Date(Date.now() - 15 * 60_000).toISOString(),
          },
          {
            id: 'tk-demo-3',
            ticketCode: '#TK-4912EC',
            userId: 'usr-priya-02',
            userName: 'Ankit Das',
            category: 'Technical/Other',
            subject: 'Quiz access issue',
            description: 'Unable to open practice quiz module 2 on mobile browser.',
            status: 'In Progress',
            priority: 'Normal',
            assignedLabel: 'Assigned to Support Specialist',
            lastMessagePreview: 'Quiz access issue',
            createdAtIso: new Date(Date.now() - 45 * 60_000).toISOString(),
            updatedAtIso: new Date(Date.now() - 45 * 60_000).toISOString(),
          },
        ]
      : [],
  );
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    autostartAdmin ? 'tk-demo-1' : null,
  );
  const [ticketMessagesById, setTicketMessagesById] = useState<Record<string, TicketMessageItem[]>>({});
  const [resources, setResources] = useState<HubResourceItem[]>(() =>
    autostart
      ? [
          {
            id: 'res-seed-fswd-1',
            slotKey: 'course_resource_fswd_m1',
            category: 'course_resource',
            courseId: 'full-stack-web',
            moduleId: 'fs-mod-1',
            moduleTitle: 'Module 1: Sigma Web Development Course (CodeWithHarry Playlist)',
            title: 'Production Architecture Diagram & Setup Template',
            description: 'Reference starter architecture & Express proxy checklist.',
            kind: 'pdf',
            filename: 'fswd-module-1-architecture.pdf',
            url: 'https://github.com/educash-academy/fullstack-saas-starter',
            sections: [
              'EduCash Full Stack Architecture Guide',
              'Verify server-side proxy endpoints before production deployment.',
            ],
            published: true,
            updatedByUid: 'admin-founder-01',
            createdAtIso: new Date(Date.now() - 86400_000).toISOString(),
            updatedAtIso: new Date(Date.now() - 86400_000).toISOString(),
          },
          {
            id: 'res-seed-dm-1',
            slotKey: 'course_resource_dm_m1',
            category: 'course_resource',
            courseId: 'digital-marketing',
            moduleId: 'dm-mod-1',
            moduleTitle: 'Module 1: Digital Funnels & Niche Clarity',
            title: 'D2C Ad Hook & Funnel Walkthrough Video',
            description: 'Short breakdown video on ICP funnel hooks and conversion tracking.',
            kind: 'video',
            url: 'https://www.youtube.com/watch?v=eIho2S0ZahI',
            published: true,
            updatedByUid: 'admin-founder-01',
            createdAtIso: new Date(Date.now() - 43200_000).toISOString(),
            updatedAtIso: new Date(Date.now() - 43200_000).toISOString(),
          },
        ]
      : [],
  );
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);

  // Admin Workspace collections
  const [adminUsersList, setAdminUsersList] = useState<UserAccount[]>(() =>
    autostartAdmin ? getSandboxSeedUsers() : [],
  );
  const [adminCourses, setAdminCourses] = useState<AdminCourseRecord[]>(() =>
    autostartAdmin ? getSandboxSeedCourses() : [],
  );
  const [brandCampaigns, setBrandCampaigns] = useState<BrandCampaignRecord[]>(() =>
    autostartAdmin ? getSandboxSeedCampaigns() : [],
  );
  const [affiliateOverrides, setAffiliateOverrides] = useState<Record<string, AffiliateOverrideRecord>>({});
  const [adminSettings, setAdminSettings] = useState<AdminGlobalSettings>(DEFAULT_ADMIN_SETTINGS);

  const [courses, setCourses] = useState<DashboardCourse[]>(DASHBOARD_COURSES);
  const [highlightedPackId, setHighlightedPackId] = useState<string | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<string>('digital-marketing');
  const [legalTopic, setLegalTopic] = useState<string | null>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
      const fromLoc = extractReferralFromLocation(window.location.search, window.location.pathname);
      if (fromLoc) {
        captureReferralCodeInStorage(fromLoc);
        setCapturedRefCode(fromLoc);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Test Firestore connectivity once on startup
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Auth state gate (real Firebase Authentication)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        if (!autostart) {
          setCurrentUser(null);
          setPendingGoogleUser(null);
          setPendingAdminVerifyEmail(null);
          setIsAdmin(false);
          setIsSandboxMode(false);
          setOrders([]);
          setReferrals([]);
          setWithdrawals([]);
          setBroadcasts([]);
          setTickets([]);
          setResources([]);
          setNotifications([]);
          setActiveView((prev) => (prev === 'dashboard' ? 'landing' : prev));
        }
        setAuthReady(true);
        return;
      }

      setIsSandboxMode(false);
      const [adminFlag, profile] = await Promise.all([
        checkIsAdminUser(fbUser.uid, fbUser.email, fbUser.emailVerified),
        fetchUserProfile(fbUser.uid),
      ]);
      setIsAdmin(adminFlag);

      if (adminFlag) {
        const displayName = profile?.fullName || fbUser.displayName || 'EduCash Admin';
        const firstName = (displayName.split(/\s+/)[0] || 'Admin').slice(0, 40);
        const adminAccount: UserAccount =
          profile ?? {
            userId: fbUser.uid,
            fullName: displayName,
            firstName,
            email: fbUser.email || '',
            phone: '9999999999',
            referralCode: 'edu-adm01',
            referredBy: null,
            tierId: 'premium',
            totalReferrals: 0,
            withdrawalUnlocked: true,
            hasCompletedPurchase: true,
            createdAt: new Date().toISOString(),
          };
        setForceStudentView(false);
        setCurrentUser(adminAccount);
        setPendingGoogleUser(null);
        setPendingAdminVerifyEmail(null);
        setActiveView('dashboard');
      } else if (
        fbUser.email &&
        !fbUser.emailVerified &&
        (await isFounderAdminEmail(fbUser.email))
      ) {
        setCurrentUser(null);
        setPendingGoogleUser(null);
        setPendingAdminVerifyEmail(fbUser.email);
        setActiveView('login');
      } else if (profile && profile.hasCompletedPurchase) {
        setCurrentUser(profile);
        setPendingGoogleUser(null);
        setPendingAdminVerifyEmail(null);
        setActiveView('dashboard');
      } else {
        setCurrentUser(null);
        setPendingAdminVerifyEmail(null);
        setPendingGoogleUser({
          uid: fbUser.uid,
          displayName: profile?.fullName || fbUser.displayName || 'EduCash Learner',
          email: profile?.email || fbUser.email || '',
        });
        setActiveView('signup');
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, [autostart]);

  // Attach real-time Firestore listeners ONLY when authenticated with a real Firebase user
  useEffect(() => {
    if (isSandboxMode || !currentUser || !auth.currentUser) return;

    const uid = currentUser.userId;
      const unsubs = [
      subscribeToBroadcasts(isAdmin, setBroadcasts),
      subscribeToSupportTickets(uid, isAdmin, (list) => {
        setTickets(list);
        setSelectedTicketId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0]?.id ?? null));
      }),
      subscribeToResources(isAdmin, setResources),
      subscribeToUserReferrals(uid, isAdmin, setReferrals),
      subscribeToUserOrders(uid, isAdmin, setOrders),
      subscribeToUserWithdrawals(uid, isAdmin, setWithdrawals),
      subscribeToUserNotifications(uid, setNotifications),
      subscribeToAdminCourses(isAdmin, setAdminCourses),
      subscribeToBrandCampaigns(isAdmin, setBrandCampaigns),
      subscribeToAdminSettings(setAdminSettings),
    ];

    if (isAdmin) {
      unsubs.push(
        subscribeToAllUsersAdmin(setAdminUsersList),
        subscribeToAffiliateOverrides(setAffiliateOverrides),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isSandboxMode, currentUser?.userId, isAdmin]);

  // Real-time messages listener for the active support ticket
  useEffect(() => {
    if (isSandboxMode || !currentUser || !auth.currentUser || !selectedTicketId) return;
    return subscribeToTicketMessages(selectedTicketId, (msgs) => {
      setTicketMessagesById((prev) => ({ ...prev, [selectedTicketId]: msgs }));
    });
  }, [isSandboxMode, currentUser?.userId, selectedTicketId]);

  // Keep Firestore /users/{uid} progression & /referralCodes/{code}.activeTierId synced with live direct referrals
  useEffect(() => {
    if (isSandboxMode || !currentUser || !auth.currentUser || auth.currentUser.uid !== currentUser.userId) return;
    if (referrals.length === 0) return;

    let cancelled = false;
    void syncPartnerProgressionAndCode({ user: currentUser, referrals }).then((res) => {
      if (cancelled || !res) return;
      if (
        res.totalReferrals > currentUser.totalReferrals ||
        (res.withdrawalUnlocked && !currentUser.withdrawalUnlocked)
      ) {
        setCurrentUser((prev) =>
          prev && prev.userId === currentUser.userId
            ? {
                ...prev,
                totalReferrals: Math.max(prev.totalReferrals, res.totalReferrals),
                withdrawalUnlocked: prev.withdrawalUnlocked || res.withdrawalUnlocked,
              }
            : prev,
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isSandboxMode, currentUser, referrals]);

  const navigateToPath = (nextPath: string, replace = false) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, '', `${nextPath}${window.location.search}`);
      } else {
        window.history.pushState({}, '', `${nextPath}${window.location.search}`);
      }
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0 });
  };

  // Strict Role-Based /admin/* Route Guard
  const routeDecision = resolveAuthorizedRoute({
    pathname,
    isSignedIn: Boolean(currentUser),
    isAdmin: isAdmin && !forceStudentView,
  });

  useEffect(() => {
    if (!authReady) return;
    if (pathname.startsWith('/verify')) return;
    if (!isAdmin && /^\/admin(\/|$)/i.test(pathname) && activeView === 'dashboard') {
      setActiveView('landing');
    }
    if (routeDecision.redirectTo && routeDecision.redirectTo !== pathname) {
      navigateToPath(routeDecision.redirectTo, true);
    }
  }, [authReady, pathname, routeDecision.redirectTo, isAdmin, activeView]);

  useEffect(() => {
    const root = document.documentElement;
    if ((isAdmin && !forceStudentView && activeView === 'dashboard') || pathname.startsWith('/admin')) {
      root.classList.remove('dark');
      return;
    }
    if (activeView !== 'dashboard' || theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [activeView, theme, isAdmin, forceStudentView, pathname]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const handleNavigateAuth = (mode: 'login' | 'signup', packId?: string) => {
    if (packId) setSelectedPackId(packId);
    setActiveView(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCompleteOnboarding = async (onboardingParams: {
    uid: string;
    fullName: string;
    email: string;
    phone: string;
    packId: TierId;
    referralCodeInput: string;
    paymentOrderId: string;
    utrNumber: string | null;
    paymentReceipt: unknown;
  }) => {
    const { account, order } = await completeUserOnboarding(onboardingParams);
    clearPendingReferralCode();
    setCapturedRefCode('');
    setPendingGoogleUser(null);
    setCurrentUser(account);
    if (order) {
      setOrders((prev) => [order, ...prev]);
    }
    setActiveView('dashboard');
    window.scrollTo({ top: 0 });
  };

  const handleLogout = async (redirectTo: 'landing' | 'login' = 'landing') => {
    if (auth.currentUser) {
      await signOut(auth);
    }
    setCurrentUser(null);
    setPendingGoogleUser(null);
    setIsSandboxMode(false);
    setIsAdmin(false);
    setActiveView(redirectTo);
    window.scrollTo({ top: 0 });
  };

  const handleUpdateProfile = async (fullName: string, phone: string) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await updateOwnPhoneOrName(currentUser.userId, fullName, phone);
    }
    const cleanFull = fullName.trim().slice(0, 80);
    const firstName = (cleanFull.split(/\s+/)[0] || 'Learner').slice(0, 40);
    setCurrentUser((prev) =>
      prev ? { ...prev, fullName: cleanFull, firstName, phone: phone.trim().slice(0, 20) } : prev,
    );
  };

  const handleAdvanceCourse = (courseId: string) => {
    setCourses((prev) =>
      prev.map((c) =>
        c.id === courseId ? { ...c, progressPercent: Math.min(100, c.progressPercent + 15) } : c,
      ),
    );
  };

  const handleSimulatePurchase = (simParams: {
    buyerName: string;
    packId: TierId;
    referralCodeInput: string;
  }) => {
    if (!currentUser) return { ok: false, message: 'No active account.' };
    if (!isAdmin && !isSandboxMode) {
      return { ok: false, message: 'Only verified Admin can run test routing simulations.' };
    }

    const isDirect = !simParams.referralCodeInput.trim();
    const progression = evaluateUserProgression({
      startingTierId: currentUser.tierId,
      totalReferrals: currentUser.totalReferrals,
      previouslyUnlocked: currentUser.withdrawalUnlocked,
    });

    const newOrder = routePurchaseFunds({
      orderId: `ORD-${Date.now().toString().slice(-6)}`,
      userId: `USR-${Date.now().toString().slice(-5)}`,
      buyerName: simParams.buyerName,
      packId: simParams.packId,
      referredBy: isDirect ? null : currentUser.userId,
      referrerTierId: isDirect ? null : progression.activeTier.id,
    });

    setOrders((prev) => [newOrder, ...prev]);

    if (!isDirect) {
      const refEvent: ReferralEventRecord = {
        id: sanitizeFirestoreId('REF'),
        referrerUid: currentUser.userId,
        referredUid: newOrder.userId,
        referredName: simParams.buyerName,
        orderId: newOrder.orderId,
        packageName: newOrder.packageName,
        packagePrice: newOrder.packagePrice,
        commissionAmount: newOrder.affiliateCommission,
        status: 'Counted',
        createdAtIso: newOrder.createdAt,
      };
      setReferrals((prev) => [refEvent, ...prev]);

      const nextRefs = currentUser.totalReferrals + 1;
      const nextProg = evaluateUserProgression({
        startingTierId: currentUser.tierId,
        totalReferrals: nextRefs,
        previouslyUnlocked: currentUser.withdrawalUnlocked,
      });
      setCurrentUser({
        ...currentUser,
        totalReferrals: nextRefs,
        withdrawalUnlocked: nextProg.withdrawalUnlocked,
      });
      return {
        ok: true,
        message: `Referred sale recorded: ${formatWholeRupees(newOrder.affiliateCommission)} credited to affiliate (${progression.activeTier.name}), ${formatWholeRupees(newOrder.founderFundAmount)} routed to Founder Fund.`,
      };
    }

    return {
      ok: true,
      message: `Direct Organic sale recorded (referredBy: null): 100% (${formatWholeRupees(newOrder.founderFundAmount)}) routed directly to Founder Fund.`,
    };
  };

  const handleCreateWithdrawal = async (
    wParams: CreateWithdrawalParams,
  ): Promise<WithdrawalRecord> => {
    if (!currentUser) {
      throw new Error('No active partner session.');
    }
    if (!isSandboxMode && auth.currentUser) {
      const created = await createWithdrawalRequest({
        userId: currentUser.userId,
        userName: currentUser.fullName,
        ...wParams,
        currentUser,
        referrals,
      });
      if (!currentUser.withdrawalUnlocked) {
        setCurrentUser((prev) => (prev ? { ...prev, withdrawalUnlocked: true } : prev));
      }
      return created;
    }
    const id = sanitizeFirestoreId('wd');
    const txId = `EC${Date.now().toString().slice(-6)}${Math.random()
      .toString(36)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4)}`;
    const created: WithdrawalRecord = {
      id,
      userId: currentUser.userId,
      userName: currentUser.fullName,
      amount: Math.floor(wParams.amount),
      method: wParams.method,
      upiId: wParams.upiId,
      bankAccountNumber: wParams.bankAccountNumber,
      bankIfsc: wParams.bankIfsc,
      bankHolderName: wParams.bankHolderName,
      destinationLabel: wParams.destinationLabel,
      status: 'Processing',
      transactionId: txId,
      createdAt: new Date().toISOString(),
    };
    setWithdrawals((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateWithdrawalStatus = async (
    withdrawalId: string,
    status: WithdrawalStatus,
    options?: {
      verificationStatus?: 'Verified' | 'Pending Verification' | 'Flagged' | 'On Hold';
      holdReason?: string;
    },
  ) => {
    if (!isSandboxMode && auth.currentUser) {
      await updateWithdrawalStatus(withdrawalId, status, options);
      return;
    }
    setWithdrawals((prev) =>
      prev.map((w) =>
        w.id === withdrawalId
          ? {
              ...w,
              status,
              verificationStatus: options?.verificationStatus ?? w.verificationStatus,
              holdReason: options?.holdReason ?? w.holdReason,
            }
          : w,
      ),
    );
  };

  const handleBindReferralCode = (code: string) => {
    if (!currentUser) return { ok: false, message: 'No active account.' };
    if (currentUser.hasCompletedPurchase) {
      return {
        ok: false,
        message: 'Referral attribution cannot be modified after completing enrollment.',
      };
    }
    if (!code.trim()) {
      return { ok: false, message: 'Enter a valid referral code.' };
    }
    return {
      ok: false,
      message: 'Referral attribution is finalized during enrollment.',
    };
  };

  /* -------------------- Real-time / Sandbox Action Handlers -------------------- */

  const handleCreateTicket = async (ticketParams: {
    category: TicketCategory;
    subject: string;
    description: string;
    attachmentName?: string;
    attachmentDataUrl?: string;
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      const created = await createSupportTicket({
        userId: currentUser.userId,
        userName: currentUser.fullName,
        ...ticketParams,
      });
      setSelectedTicketId(created.id);
      return;
    }

    const id = sanitizeFirestoreId('ticket');
    const code = generateTicketCode();
    const nowIso = new Date().toISOString();
    const created: SupportTicketItem = {
      id,
      ticketCode: code,
      userId: currentUser.userId,
      userName: currentUser.fullName,
      category: ticketParams.category,
      subject: ticketParams.subject.trim(),
      description: ticketParams.description.trim(),
      attachmentName: ticketParams.attachmentName,
      attachmentDataUrl: ticketParams.attachmentDataUrl,
      status: 'Submitted',
      priority: ticketParams.category === 'Affiliate Payout' ? 'High' : 'Normal',
      assignedLabel: 'Queued for Support Team',
      lastMessagePreview: ticketParams.description.trim().slice(0, 120),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    const initialMsg: TicketMessageItem = {
      id: sanitizeFirestoreId('msg'),
      ticketId: id,
      senderUid: currentUser.userId,
      senderName: currentUser.fullName,
      senderRole: 'user',
      body: ticketParams.description.trim(),
      createdAtIso: nowIso,
    };
    setTickets((prev) => [created, ...prev]);
    setTicketMessagesById((prev) => ({ ...prev, [id]: [initialMsg] }));
    setSelectedTicketId(id);
  };

  const handleSendTicketReply = async (ticket: SupportTicketItem, body: string) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await sendTicketMessage({
        ticket,
        senderUid: currentUser.userId,
        senderName: currentUser.fullName,
        senderRole: 'user',
        body,
      });
      return;
    }
    if (ticket.status === 'Resolved') {
      throw new Error('This ticket has been resolved. Raise a new ticket for further help.');
    }
    const nowIso = new Date().toISOString();
    const msg: TicketMessageItem = {
      id: sanitizeFirestoreId('msg'),
      ticketId: ticket.id,
      senderUid: currentUser.userId,
      senderName: currentUser.fullName,
      senderRole: 'user',
      body: body.trim(),
      createdAtIso: nowIso,
    };
    setTicketMessagesById((prev) => ({
      ...prev,
      [ticket.id]: [...(prev[ticket.id] ?? []), msg],
    }));
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id ? { ...t, lastMessagePreview: body.trim(), updatedAtIso: nowIso } : t,
      ),
    );
  };

  const handlePublishBroadcast = async (bParams: {
    tag: BroadcastTag;
    title: string;
    body: string;
    targetAudience?: string;
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await publishBroadcast({ adminUid: currentUser.userId, ...bParams });
      return;
    }
    const item: BroadcastItem = {
      id: sanitizeFirestoreId('bcast'),
      tag: bParams.tag,
      title: bParams.title.trim(),
      body: bParams.body.trim(),
      targetAudience: bParams.targetAudience || 'All Affiliates',
      createdByUid: currentUser.userId,
      createdAtIso: new Date().toISOString(),
    };
    setBroadcasts((prev) => [item, ...prev]);
  };

  const handleDeleteBroadcast = async (broadcastId: string) => {
    if (!isSandboxMode && auth.currentUser) {
      await deleteBroadcast(broadcastId);
      return;
    }
    setBroadcasts((prev) => prev.filter((b) => b.id !== broadcastId));
  };

  const handleUpdateTicketStatus = async (ticket: SupportTicketItem, status: TicketStatus) => {
    if (!isSandboxMode && auth.currentUser) {
      await updateSupportTicketStatus({ ticket, status });
      return;
    }
    const nowIso = new Date().toISOString();
    const assignedLabel =
      status === 'Resolved'
        ? 'Resolved by Support Team'
        : status === 'In Progress'
          ? 'Assigned to Support Specialist'
          : 'Queued for Support Team';
    setTickets((prev) =>
      prev.map((t) => (t.id === ticket.id ? { ...t, status, assignedLabel, updatedAtIso: nowIso } : t)),
    );
    setNotifications((prev) => [
      {
        id: sanitizeFirestoreId('notif'),
        targetUid: ticket.userId,
        title: `Ticket ${ticket.ticketCode} is ${status}`,
        body: `"${ticket.subject}" status updated to ${status}.`,
        kind: 'ticket',
        refId: ticket.id,
        read: false,
        createdAtIso: nowIso,
      },
      ...prev,
    ]);
  };

  const handleSendSupportReply = async (ticket: SupportTicketItem, body: string) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await sendTicketMessage({
        ticket,
        senderUid: currentUser.userId,
        senderName: 'Support Team',
        senderRole: 'support',
        body,
      });
      return;
    }
    const nowIso = new Date().toISOString();
    const msg: TicketMessageItem = {
      id: sanitizeFirestoreId('msg'),
      ticketId: ticket.id,
      senderUid: currentUser.userId,
      senderName: 'Support Team',
      senderRole: 'support',
      body: body.trim(),
      createdAtIso: nowIso,
    };
    setTicketMessagesById((prev) => ({
      ...prev,
      [ticket.id]: [...(prev[ticket.id] ?? []), msg],
    }));
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? { ...t, lastMessagePreview: `Support: ${body.trim()}`, updatedAtIso: nowIso }
          : t,
      ),
    );
    setNotifications((prev) => [
      {
        id: sanitizeFirestoreId('notif'),
        targetUid: ticket.userId,
        title: `Reply on ${ticket.ticketCode}`,
        body: body.trim(),
        kind: 'ticket',
        refId: ticket.id,
        read: false,
        createdAtIso: nowIso,
      },
      ...prev,
    ]);
  };

  const handleSaveResource = async (rParams: {
    id?: string;
    slotKey: string;
    category: ResourceCategory;
    courseId?: string;
    moduleId?: string;
    moduleTitle?: string;
    title: string;
    description?: string;
    kind: 'pdf' | 'banner' | 'swipe' | 'link' | 'video';
    filename?: string;
    url?: string;
    sections?: string[];
    published: boolean;
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await saveHubResource({ ...rParams, adminUid: currentUser.userId });
      return;
    }
    const nowIso = new Date().toISOString();
    const id = rParams.id || sanitizeFirestoreId('res');
    const saved: HubResourceItem = {
      id,
      slotKey: rParams.slotKey,
      category: rParams.category,
      courseId: rParams.courseId,
      moduleId: rParams.moduleId,
      moduleTitle: rParams.moduleTitle,
      title: rParams.title,
      description: rParams.description,
      kind: rParams.kind,
      filename: rParams.filename,
      url: rParams.url,
      sections: rParams.sections,
      published: rParams.published,
      updatedByUid: currentUser.userId,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    setResources((prev) => [saved, ...prev.filter((x) => x.id !== id)]);
  };

  const handleDeleteResource = async (resourceId: string) => {
    if (!isSandboxMode && auth.currentUser) {
      await deleteHubResource(resourceId);
      return;
    }
    setResources((prev) => prev.filter((r) => r.id !== resourceId));
  };

  const handleMarkNotificationRead = async (notificationId: string) => {
    if (!isSandboxMode && auth.currentUser) {
      await markNotificationRead(notificationId);
      return;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
    );
  };

  /* -------------------- Admin Workspace CRUD Handlers -------------------- */

  const handleSaveAdminCourse = async (cParams: {
    id?: string;
    title: string;
    tierNumber: 1 | 2 | 3 | 4 | 5;
    minTierId: TierId;
    modulesCount: number;
    videosCount: number;
    published: boolean;
    aiQuizEnabled: boolean;
    aiQuizSessionsCount?: number;
    modulesSummary?: string[];
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await saveAdminCourse({ ...cParams, adminUid: currentUser.userId });
      return;
    }
    const now = new Date().toISOString();
    const id = cParams.id || sanitizeFirestoreId('crs');
    const summary = cParams.modulesSummary && cParams.modulesSummary.length > 0
      ? cParams.modulesSummary
      : ['Core Foundations'];
    const saved: AdminCourseRecord = {
      id,
      title: cParams.title,
      tierNumber: cParams.tierNumber,
      minTierId: cParams.minTierId,
      modulesCount: cParams.modulesCount,
      videosCount: cParams.videosCount,
      published: cParams.published,
      aiQuizEnabled: cParams.aiQuizEnabled,
      aiQuizSessionsCount: cParams.aiQuizSessionsCount ?? 0,
      modules: summary.map((title, idx) => ({
        id: `${id}-m-${idx + 1}`,
        title,
        videoCount: Math.max(1, Math.round(cParams.videosCount / summary.length)),
        durationMinutes: 30,
      })),
      updatedByUid: currentUser.userId,
      createdAtIso: now,
      updatedAtIso: now,
    };
    setAdminCourses((prev) => [saved, ...prev.filter((x) => x.id !== id)]);
  };

  const handleDeleteAdminCourse = async (courseId: string) => {
    if (!isSandboxMode && auth.currentUser) {
      await deleteAdminCourse(courseId);
      return;
    }
    setAdminCourses((prev) => prev.filter((c) => c.id !== courseId));
  };

  const handleSaveBrandCampaign = async (bParams: {
    id?: string;
    partnerName: string;
    badgeLabel: string;
    adType: BrandAdType;
    placement: BrandAdPlacement;
    clickRate: number;
    earningsInr: number;
    targetUrl: string;
    status: BrandCampaignStatus;
    accentColor?: string;
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await saveBrandCampaign({ ...bParams, adminUid: currentUser.userId });
      return;
    }
    const now = new Date().toISOString();
    const id = bParams.id || sanitizeFirestoreId('camp');
    const saved: BrandCampaignRecord = {
      id,
      partnerName: bParams.partnerName,
      badgeLabel: bParams.badgeLabel,
      adType: bParams.adType,
      placement: bParams.placement,
      clickRate: bParams.clickRate,
      earningsInr: bParams.earningsInr,
      targetUrl: bParams.targetUrl,
      status: bParams.status,
      accentColor: bParams.accentColor || '#673DE6',
      updatedByUid: currentUser.userId,
      createdAtIso: now,
      updatedAtIso: now,
    };
    setBrandCampaigns((prev) => [saved, ...prev.filter((x) => x.id !== id)]);
  };

  const handleDeleteBrandCampaign = async (campaignId: string) => {
    if (!isSandboxMode && auth.currentUser) {
      await deleteBrandCampaign(campaignId);
      return;
    }
    setBrandCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
  };

  const handleSaveAffiliateOverride = async (oParams: {
    userId: string;
    customDirectBonusPercent: number;
    customBonusInr: number;
    flagStatus: 'Active' | 'Flagged' | 'Hold';
    notes?: string;
  }) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await saveAffiliateOverride({ ...oParams, adminUid: currentUser.userId });
      return;
    }
    const now = new Date().toISOString();
    setAffiliateOverrides((prev) => ({
      ...prev,
      [oParams.userId]: {
        userId: oParams.userId,
        customDirectBonusPercent: oParams.customDirectBonusPercent,
        customBonusInr: oParams.customBonusInr,
        flagStatus: oParams.flagStatus,
        notes: oParams.notes ?? '',
        updatedByUid: currentUser.userId,
        updatedAtIso: now,
      },
    }));
  };

  const handleSaveAdminSettings = async (
    next: Omit<AdminGlobalSettings, 'updatedAtIso' | 'updatedByUid'>,
  ) => {
    if (!currentUser) return;
    if (!isSandboxMode && auth.currentUser) {
      await saveAdminSettings(next, currentUser.userId);
      return;
    }
    setAdminSettings({
      ...next,
      updatedByUid: currentUser.userId,
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleGenerateAiQuiz = async (qParams: { courseTitle: string; modules: string[] }) => {
    if (isSandboxMode || !auth.currentUser) {
      return {
        source: 'curriculum-engine',
        questions: buildFallbackPracticeQuiz(qParams.courseTitle, qParams.modules),
      };
    }
    const token = await auth.currentUser.getIdToken();
    const res = await fetch('/api/admin/generate-quiz', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(qParams),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      source?: string;
      questions?: { question: string; options: string[]; correctIndex: number; explanation: string }[];
      error?: string;
    };
    if (!res.ok || !json.ok || !Array.isArray(json.questions)) {
      throw new Error(json.error || 'AI quiz generation failed.');
    }
    return {
      source: json.source || 'gemini-ai',
      questions: json.questions,
    };
  };

  const handleCreateSponsoredUser = async (sParams: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    tierId: TierId;
  }): Promise<{ account: UserAccount; grantOrderId: string }> => {
    if (!isSandboxMode && auth.currentUser) {
      return createSponsoredUserByAdmin(sParams);
    }

    const nameErr = validateFullName(sParams.fullName);
    if (nameErr) {
      throw new Error(nameErr);
    }
    const cleanEmail = sParams.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Enter a valid email address for the learner.');
    }
    if (adminUsersList.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('This learner email already exists in EduCash.');
    }
    const rawPhone = (sParams.phone ?? '').trim();
    let cleanPhone = '0000000000';
    if (rawPhone) {
      const phoneErr = validateIndianPhone(rawPhone);
      if (phoneErr) {
        throw new Error(phoneErr);
      }
      cleanPhone = normalizeIndianPhone(rawPhone);
    }
    const passErr = validatePasswordUpdate(sParams.password, sParams.password);
    if (passErr) {
      throw new Error(passErr);
    }

    const trimmedName = normalizeFullName(sParams.fullName).slice(0, 80);
    const firstName = (trimmedName.split(/\s+/)[0] || 'Learner').slice(0, 40);
    const grantOrderId = sanitizeFirestoreId('ADM');
    const newAccount: UserAccount = {
      userId: sanitizeFirestoreId('usr'),
      fullName: trimmedName,
      firstName,
      email: cleanEmail,
      phone: cleanPhone,
      referralCode: generateCandidateReferralCode(trimmedName),
      referredBy: null,
      tierId: sParams.tierId,
      totalReferrals: 0,
      withdrawalUnlocked: false,
      hasCompletedPurchase: true,
      paidOrderId: grantOrderId,
      createdAt: new Date().toISOString(),
    };
    setAdminUsersList((prev) => [newAccount, ...prev]);
    return { account: newAccount, grantOrderId };
  };

  const verifyMatch = pathname.match(/^\/verify(?:\/([^/]+))?\/?$/i);
  if (verifyMatch) {
    const credentialId = decodeURIComponent(verifyMatch[1] ?? '');
    return (
      <CertificateVerifyPage
        credentialId={credentialId}
        onNavigateCredential={(nextId) => navigateToPath(`/verify/${encodeURIComponent(nextId)}`)}
        onBackHome={() => navigateToPath('/')}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-[#F3DC8B] font-medium">Loading EduCash workspace...</p>
        </div>
      </div>
    );
  }

  if (activeView === 'dashboard' && currentUser) {
    if (isAdmin && !forceStudentView) {
      const activeAdminSection: AdminSectionId = routeDecision.adminSection ?? 'dashboard';
      return (
        <AdminWorkspace
          adminUser={currentUser}
          activeSection={activeAdminSection}
          onNavigateSection={(sec) => navigateToPath(`/admin/${sec}`)}
          onSwitchToStudentPortal={() => {
            setForceStudentView(true);
            navigateToPath('/dashboard');
          }}
          onLogout={() => {
            setForceStudentView(false);
            navigateToPath('/', true);
            void handleLogout('landing');
          }}
          users={adminUsersList}
          courses={adminCourses}
          campaigns={brandCampaigns}
          overrides={affiliateOverrides}
          settings={adminSettings}
          orders={orders}
          referrals={referrals}
          withdrawals={withdrawals}
          broadcasts={broadcasts}
          tickets={tickets}
          selectedTicketId={selectedTicketId}
          onSelectTicket={setSelectedTicketId}
          ticketMessages={selectedTicketId ? ticketMessagesById[selectedTicketId] ?? [] : []}
          onSaveCourse={handleSaveAdminCourse}
          onDeleteCourse={handleDeleteAdminCourse}
          onSaveCampaign={handleSaveBrandCampaign}
          onDeleteCampaign={handleDeleteBrandCampaign}
          onSaveOverride={handleSaveAffiliateOverride}
          onSaveSettings={handleSaveAdminSettings}
          onUpdateWithdrawalStatus={handleUpdateWithdrawalStatus}
          onPublishBroadcast={handlePublishBroadcast}
          onDeleteBroadcast={handleDeleteBroadcast}
          onUpdateTicketStatus={handleUpdateTicketStatus}
          onSendSupportReply={handleSendSupportReply}
          onGenerateAiQuiz={handleGenerateAiQuiz}
          resources={resources}
          onSaveResource={handleSaveResource}
          onDeleteResource={handleDeleteResource}
          onCreateSponsoredUser={handleCreateSponsoredUser}
        />
      );
    }

    return (
      <DashboardShell
        user={currentUser}
        isAdmin={isAdmin}
        courses={courses}
        orders={orders}
        referrals={referrals}
        withdrawals={withdrawals}
        broadcasts={broadcasts}
        tickets={tickets}
        selectedTicketId={selectedTicketId}
        onSelectTicket={setSelectedTicketId}
        ticketMessages={selectedTicketId ? ticketMessagesById[selectedTicketId] ?? [] : []}
        resources={resources}
        brandCampaigns={brandCampaigns}
        notifications={notifications}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onLogout={handleLogout}
        onUpdateProfile={handleUpdateProfile}
        onAdvanceCourse={handleAdvanceCourse}
        onSimulatePurchase={handleSimulatePurchase}
        onCreateWithdrawal={handleCreateWithdrawal}
        onUpdateWithdrawalStatus={handleUpdateWithdrawalStatus}
        onBindReferralCode={handleBindReferralCode}
        onOpenVerifyRoute={(credId) => navigateToPath(`/verify/${encodeURIComponent(credId)}`)}
        onOpenAdminWorkspace={
          isAdmin
            ? () => {
                setForceStudentView(false);
                navigateToPath('/admin/dashboard');
              }
            : undefined
        }
        defaultTabOverride={isAdmin && forceStudentView ? 'home' : undefined}
        onCreateTicket={handleCreateTicket}
        onSendTicketReply={handleSendTicketReply}
        onMarkNotificationRead={handleMarkNotificationRead}
        onPublishBroadcast={handlePublishBroadcast}
        onDeleteBroadcast={handleDeleteBroadcast}
        onUpdateTicketStatus={handleUpdateTicketStatus}
        onSendSupportReply={handleSendSupportReply}
        onSaveResource={handleSaveResource}
        onDeleteResource={handleDeleteResource}
      />
    );
  }

  if (activeView === 'login' || activeView === 'signup' || pendingGoogleUser || pendingAdminVerifyEmail) {
    return (
      <AuthPage
        initialMode={pendingGoogleUser ? 'signup' : activeView === 'login' ? 'login' : 'signup'}
        preselectedPackId={selectedPackId}
        initialReferralCode={capturedRefCode}
        pendingGoogleUser={pendingGoogleUser}
        pendingAdminVerifyEmail={pendingAdminVerifyEmail}
        onAdminVerifiedRefresh={async () => {
          const fbUser = auth.currentUser;
          if (!fbUser) return false;
          await fbUser.reload();
          await fbUser.getIdToken(true);
          const refreshed = auth.currentUser;
          if (refreshed && refreshed.emailVerified) {
            const adminFlag = await checkIsAdminUser(refreshed.uid, refreshed.email, refreshed.emailVerified);
            if (adminFlag) {
              setIsAdmin(true);
              setForceStudentView(false);
              const profile = await fetchUserProfile(refreshed.uid);
              const displayName = profile?.fullName || refreshed.displayName || 'EduCash Admin';
              setCurrentUser(
                profile ?? {
                  userId: refreshed.uid,
                  fullName: displayName,
                  firstName: (displayName.split(/\s+/)[0] || 'Admin').slice(0, 40),
                  email: refreshed.email || '',
                  phone: '9999999999',
                  referralCode: 'edu-adm01',
                  referredBy: null,
                  tierId: 'premium',
                  totalReferrals: 0,
                  withdrawalUnlocked: true,
                  hasCompletedPurchase: true,
                  createdAt: new Date().toISOString(),
                },
              );
              setPendingAdminVerifyEmail(null);
              setActiveView('dashboard');
              navigateToPath('/admin/dashboard', true);
              return true;
            }
          }
          return false;
        }}
        onBackHome={() => {
          setPendingGoogleUser(null);
          setPendingAdminVerifyEmail(null);
          setActiveView('landing');
        }}
        onSwitchMode={(mode) => setActiveView(mode)}
        onCompleteOnboarding={handleCompleteOnboarding}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#080c09] text-white flex flex-col">
      <Navbar
        onNavigateAuth={(mode) => handleNavigateAuth(mode)}
        onScrollToSection={handleScrollToSection}
      />

      <main className="flex-1">
        <HeroSection onNavigateAuth={(mode) => handleNavigateAuth(mode)} />

        <PricingTiersSection
          highlightedPackId={highlightedPackId}
          onSignUpWithPack={(packId) => handleNavigateAuth('signup', packId)}
        />

        <FeaturedCoursesSection onSelectCoursePack={setHighlightedPackId} />
      </main>

      <Footer onOpenLegalNotice={setLegalTopic} />

      <LegalTermsModal topic={legalTopic} onClose={() => setLegalTopic(null)} />
      <OfflineIndicator />
    </div>
  );
}
