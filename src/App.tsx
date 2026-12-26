import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { X } from 'lucide-react';
import { AuthPage, type PendingGoogleUser } from './components/AuthPage';
import { CertificateVerifyPage } from './components/CertificateVerifyPage';
import { CinematicCourseShowcase } from './components/CinematicCourseShowcase';
import { FeaturedCoursesSection } from './components/FeaturedCoursesSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { Navbar } from './components/Navbar';
import { DashboardShell } from './components/dashboard/DashboardShell';
import { auth, testFirestoreConnection } from './lib/firebase';
import {
  checkIsAdminUser,
  completeUserOnboarding,
  createSupportTicket,
  createWithdrawalRequest,
  deleteBroadcast,
  deleteHubResource,
  fetchUserProfile,
  generateTicketCode,
  markNotificationRead,
  publishBroadcast,
  sanitizeFirestoreId,
  saveHubResource,
  sendTicketMessage,
  subscribeToBroadcasts,
  subscribeToResources,
  subscribeToSupportTickets,
  subscribeToTicketMessages,
  subscribeToUserNotifications,
  subscribeToUserOrders,
  subscribeToUserReferrals,
  subscribeToUserWithdrawals,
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
  readPendingReferralCode,
} from './utils/referralAttribution';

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
  const [pendingGoogleUser, setPendingGoogleUser] = useState<PendingGoogleUser | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(
    autostart ? SANDBOX_EMPTY_USER : null,
  );
  const [activeView, setActiveView] = useState<ActiveView>(
    autostart ? 'dashboard' : 'landing',
  );

  // Live Firestore / Sandbox collections (start 100% empty — ZERO dummy data)
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralEventRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketMessagesById, setTicketMessagesById] = useState<Record<string, TicketMessageItem[]>>({});
  const [resources, setResources] = useState<HubResourceItem[]>([]);
  const [notifications, setNotifications] = useState<UserNotificationItem[]>([]);

  const [courses, setCourses] = useState<DashboardCourse[]>(DASHBOARD_COURSES);
  const [activeSlide, setActiveSlide] = useState(0);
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
        checkIsAdminUser(fbUser.uid, fbUser.email),
        fetchUserProfile(fbUser.uid),
      ]);
      setIsAdmin(adminFlag);

      if (profile && profile.hasCompletedPurchase) {
        setCurrentUser(profile);
        setPendingGoogleUser(null);
        setActiveView('dashboard');
      } else {
        setCurrentUser(null);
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
    ];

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

  const navigateToPath = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const root = document.documentElement;
    if (activeView !== 'dashboard' || theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [activeView, theme]);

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
      return createWithdrawalRequest({
        userId: currentUser.userId,
        userName: currentUser.fullName,
        ...wParams,
      });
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
  ) => {
    if (!isSandboxMode && auth.currentUser) {
      await updateWithdrawalStatus(withdrawalId, status);
      return;
    }
    setWithdrawals((prev) =>
      prev.map((w) => (w.id === withdrawalId ? { ...w, status } : w)),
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
    title: string;
    description?: string;
    kind: 'pdf' | 'banner' | 'swipe' | 'link';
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

  if (activeView === 'login' || activeView === 'signup' || pendingGoogleUser) {
    return (
      <AuthPage
        initialMode={pendingGoogleUser ? 'signup' : activeView === 'login' ? 'login' : 'signup'}
        preselectedPackId={selectedPackId}
        initialReferralCode={capturedRefCode}
        pendingGoogleUser={pendingGoogleUser}
        onBackHome={() => {
          setPendingGoogleUser(null);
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

        <CinematicCourseShowcase
          activeSlide={activeSlide}
          onChangeSlide={setActiveSlide}
          onSignUpWithPack={(packId) => handleNavigateAuth('signup', packId)}
        />

        <FeaturedCoursesSection onSelectCourseSlide={setActiveSlide} />
      </main>

      <Footer onOpenLegalNotice={setLegalTopic} />

      {legalTopic && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#101612] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4">
              <h2 id="legal-modal-title" className="text-lg font-bold text-white">
                {legalTopic}
              </h2>
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                aria-label="Close dialog"
                className="w-8 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              EduCash {legalTopic.toLowerCase()} policies govern verified partner enrollments,
              referral attribution, and course access.
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                className="px-4 py-2 rounded-lg bg-[#22c55e] text-[#031408] font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
