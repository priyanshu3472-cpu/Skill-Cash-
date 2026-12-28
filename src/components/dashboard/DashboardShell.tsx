import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Calculator,
  Clock,
  FolderOpen,
  GitFork,
  Handshake,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Trophy,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  BroadcastItem,
  BroadcastTag,
  HubResourceItem,
  ReferralEventRecord,
  ResourceCategory,
  SupportTicketItem,
  TicketCategory,
  TicketMessageItem,
  TicketStatus,
  UserNotificationItem,
} from '../../services/educashRealtime';
import {
  evaluateUserProgression,
  getDefaultCourseIdForTier,
  getTierIndex,
  type DashboardCourse,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../../utils/affiliateEngine';
import {
  createInitialProgressMap,
  evaluateWatchHeartbeat,
  formatWatchHoursSummary,
  getCourseWorkspace,
  type CourseProgressState,
  type ModuleWatchRecord,
} from '../../utils/learningWorkspace';
import type { BrandCampaignRecord } from '../../utils/adminWorkspace';
import { AdminPanelView } from './AdminPanelView';
import {
  AffiliateDashboardView,
  type CreateWithdrawalParams,
} from './AffiliateDashboardView';
import { ChatsSupportView } from './ChatsSupportView';
import { CoursesWorkspaceView } from './CoursesWorkspaceView';
import { DashboardHome } from './DashboardHome';
import { GoldEduCashLogo, UserAvatar } from './DashboardIcons';
import { LeaderboardView } from './DashboardSubviews';
import { IncomeCalculatorModal } from './IncomeCalculatorModal';
import { ProfileAccountView, type ProfileSubScreen } from './ProfileAccountView';

export type DashboardTab =
  | 'home'
  | 'courses'
  | 'affiliate'
  | 'leaderboard'
  | 'chats'
  | 'settings'
  | 'admin';

interface DashboardShellProps {
  user: UserAccount;
  isAdmin: boolean;
  courses: DashboardCourse[];
  orders: PurchaseOrderRecord[];
  referrals: ReferralEventRecord[];
  withdrawals: WithdrawalRecord[];
  broadcasts: BroadcastItem[];
  tickets: SupportTicketItem[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  ticketMessages: TicketMessageItem[];
  resources: HubResourceItem[];
  notifications: UserNotificationItem[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLogout: (redirectTo?: 'landing' | 'login') => Promise<void> | void;
  onUpdateProfile: (fullName: string, phone: string) => Promise<void>;
  onAdvanceCourse: (courseId: string) => void;
  onSimulatePurchase: (params: {
    buyerName: string;
    packId: TierId;
    referralCodeInput: string;
  }) => { ok: boolean; message: string };
  onCreateWithdrawal: (params: CreateWithdrawalParams) => Promise<WithdrawalRecord>;
  onUpdateWithdrawalStatus: (withdrawalId: string, status: WithdrawalStatus) => Promise<void>;
  onBindReferralCode: (code: string) => { ok: boolean; message: string };
  onOpenVerifyRoute: (credentialId: string) => void;
  onCreateTicket: (params: {
    category: TicketCategory;
    subject: string;
    description: string;
    attachmentName?: string;
    attachmentDataUrl?: string;
  }) => Promise<void>;
  onSendTicketReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
  onMarkNotificationRead: (notificationId: string) => Promise<void> | void;
  onPublishBroadcast: (params: {
    tag: BroadcastTag;
    title: string;
    body: string;
  }) => Promise<void>;
  onDeleteBroadcast: (broadcastId: string) => Promise<void>;
  onUpdateTicketStatus: (ticket: SupportTicketItem, status: TicketStatus) => Promise<void>;
  onSendSupportReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
  onSaveResource: (params: {
    id?: string;
    slotKey: string;
    category: ResourceCategory;
    courseId?: string;
    title: string;
    description?: string;
    kind: 'pdf' | 'banner' | 'swipe' | 'link' | 'video';
    filename?: string;
    url?: string;
    sections?: string[];
    published: boolean;
  }) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
  brandCampaigns?: BrandCampaignRecord[];
  onOpenAdminWorkspace?: () => void;
  defaultTabOverride?: DashboardTab;
}

const STORAGE_PROGRESS_KEY = 'educash_learning_progress_v1';

function loadSavedProgressMap(): Record<string, CourseProgressState> {
  const defaults = createInitialProgressMap();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, Partial<CourseProgressState>>;
    const merged: Record<string, CourseProgressState> = { ...defaults };
    const now = Date.now();

    for (const [courseId, baseState] of Object.entries(defaults)) {
      const saved = parsed?.[courseId];
      if (!saved) continue;

      const mergedWatchMap: Record<string, ModuleWatchRecord> = { ...baseState.moduleWatchMap };
      if (saved.moduleWatchMap) {
        for (const [modId, baseRec] of Object.entries(baseState.moduleWatchMap)) {
          const savedRec = saved.moduleWatchMap[modId];
          if (savedRec) {
            mergedWatchMap[modId] = {
              ...baseRec,
              ...savedRec,
              lastHeartbeatWallMs: now,
            };
          }
        }
      }

      merged[courseId] = {
        ...baseState,
        ...saved,
        bookmarkedLessons: Array.isArray(saved.bookmarkedLessons)
          ? saved.bookmarkedLessons
          : baseState.bookmarkedLessons,
        personalNotes: saved.personalNotes
          ? { ...baseState.personalNotes, ...saved.personalNotes }
          : baseState.personalNotes,
        checkedChecklistItems: saved.checkedChecklistItems
          ? { ...(baseState.checkedChecklistItems ?? {}), ...saved.checkedChecklistItems }
          : baseState.checkedChecklistItems ?? {},
        passedModuleQuizzes: Array.isArray(saved.passedModuleQuizzes)
          ? saved.passedModuleQuizzes
          : baseState.passedModuleQuizzes ?? [],
        moduleWatchMap: mergedWatchMap,
      };
    }
    return merged;
  } catch {
    return defaults;
  }
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  user,
  isAdmin,
  courses,
  orders,
  referrals,
  withdrawals,
  broadcasts,
  tickets,
  selectedTicketId,
  onSelectTicket,
  ticketMessages,
  resources,
  notifications,
  theme,
  onToggleTheme,
  onLogout,
  onUpdateProfile,
  onAdvanceCourse,
  onSimulatePurchase,
  onCreateWithdrawal,
  onUpdateWithdrawalStatus,
  onBindReferralCode,
  onOpenVerifyRoute,
  onCreateTicket,
  onSendTicketReply,
  onMarkNotificationRead,
  onPublishBroadcast,
  onDeleteBroadcast,
  onUpdateTicketStatus,
  onSendSupportReply,
  onSaveResource,
  onDeleteResource,
  brandCampaigns = [],
  onOpenAdminWorkspace,
  defaultTabOverride,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>(isAdmin ? 'admin' : 'home');

  useEffect(() => {
    if (defaultTabOverride) {
      setActiveTab(defaultTabOverride);
      return;
    }
    if (isAdmin) {
      setActiveTab('admin');
    }
  }, [isAdmin, user.userId, defaultTabOverride]);
  const [affiliateFocus, setAffiliateFocus] = useState<'tree' | 'promo' | null>(null);
  const [chatsInitialTab, setChatsInitialTab] = useState<'broadcast' | 'tickets'>('broadcast');
  const [profileSubScreen, setProfileSubScreen] = useState<ProfileSubScreen>('menu');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(() =>
    getDefaultCourseIdForTier(user.tierId, courses),
  );
  useEffect(() => {
    setSelectedCourseId(getDefaultCourseIdForTier(user.tierId, courses));
  }, [user.userId]);
  const [courseSwitcherOpen, setCourseSwitcherOpen] = useState(false);
  const [progressByCourse, setProgressByCourse] = useState<Record<string, CourseProgressState>>(
    () => loadSavedProgressMap(),
  );
  const progressRef = useRef(progressByCourse);
  progressRef.current = progressByCourse;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progressByCourse));
    } catch {
      // ignore storage errors
    }
  }, [progressByCourse]);

  useEffect(() => {
    const flushProgress = () => {
      try {
        window.localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progressRef.current));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('beforeunload', flushProgress);
    window.addEventListener('pagehide', flushProgress);
    return () => {
      window.removeEventListener('beforeunload', flushProgress);
      window.removeEventListener('pagehide', flushProgress);
    };
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const effectiveReferralCount = Math.max(
    user.totalReferrals,
    referrals.filter(
      (r) => r.referrerUid === user.userId && r.status === 'Counted' && r.overrideType !== 'passive_t1',
    ).length,
    orders.filter((o) => !o.isDirectFounderSale && o.referredBy === user.userId).length,
  );

  const progression = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: effectiveReferralCount,
    previouslyUnlocked: user.withdrawalUnlocked,
  });
  const levelNumber = getTierIndex(progression.activeTier.id) + 1;

  const activeWorkspace = getCourseWorkspace(selectedCourseId);
  const activeProgress =
    progressByCourse[activeWorkspace.courseId] ?? createInitialProgressMap()[activeWorkspace.courseId];

  const unreadNotifications = notifications.filter((n) => !n.read);
  const activeTicketsCount = tickets.filter((t) => t.status !== 'Resolved').length;
  const chatsBadgeCount = activeTicketsCount + unreadNotifications.filter((n) => n.kind === 'ticket' || n.kind === 'broadcast').length;

  const handleOpenCourse = (course: DashboardCourse) => {
    setSelectedCourseId(course.id);
    setCourseSwitcherOpen(false);
    setActiveTab('courses');
  };

  const handleOpenCalculator = () => {
    setCalculatorOpen(true);
  };

  const handleNavTab = (tab: DashboardTab, focus: 'tree' | 'promo' | null = null) => {
    setCourseSwitcherOpen(false);
    setAffiliateFocus(focus);
    if (tab === 'settings') {
      setProfileSubScreen('menu');
    }
    if (tab === 'chats') {
      setChatsInitialTab('broadcast');
    }
    setActiveTab(tab);
  };

  const updateActiveProgress = (updater: (prev: CourseProgressState) => CourseProgressState) => {
    const cId = activeWorkspace.courseId;
    setProgressByCourse((prev) => {
      const current = prev[cId] ?? activeProgress;
      return { ...prev, [cId]: updater(current) };
    });
  };

  return (
    <div className="min-h-screen flex bg-[#F8F9FA] dark:bg-[#0B0E14] text-slate-900 dark:text-white transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-[240px] shrink-0 bg-white dark:bg-[#0B0F1A] border-r border-slate-200 dark:border-[#1E2636]">
        {/* Top Gold Logo */}
        <div className="h-[72px] px-6 flex items-center border-b border-slate-200/70 dark:border-[#1E2636]/70">
          <button
            type="button"
            onClick={() => handleNavTab('home')}
            className="cursor-pointer focus:outline-none"
            aria-label="EduCash Dashboard Home"
          >
            <GoldEduCashLogo />
          </button>
        </div>

        {/* User Snippet */}
        <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-[#1E2636]/70 flex items-center gap-3">
          <UserAvatar name={user.fullName} />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              Hi, {user.firstName}!
            </p>
            <p className="text-[11px] text-[#8A6508] dark:text-[#D4AF37] truncate">
              Level {levelNumber} &bull; {progression.activeTier.shortName}
            </p>
          </div>
        </div>

        {/* Exact Ordered Menu Items */}
        <nav aria-label="Dashboard Sidebar" className="flex-1 px-3.5 py-4 space-y-1 overflow-y-auto">
          <button
            type="button"
            onClick={() => handleNavTab('home')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'home'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <Home className={`w-4 h-4 shrink-0 ${activeTab === 'home' ? 'text-[#D4AF37]' : ''}`} />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('courses')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'courses'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <BookOpen className={`w-4 h-4 shrink-0 ${activeTab === 'courses' ? 'text-[#D4AF37]' : ''}`} />
            <span>Courses</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('affiliate', null)}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'affiliate' && !affiliateFocus
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <Users
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'affiliate' && !affiliateFocus ? 'text-[#D4AF37]' : ''
              }`}
            />
            <span>Affiliate Panel</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('leaderboard')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <Trophy className={`w-4 h-4 shrink-0 ${activeTab === 'leaderboard' ? 'text-[#D4AF37]' : ''}`} />
            <span>Leaderboard</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('affiliate', 'tree')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'affiliate' && affiliateFocus === 'tree'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <GitFork
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'affiliate' && affiliateFocus === 'tree' ? 'text-[#D4AF37]' : ''
              }`}
            />
            <span>Referrals Tree</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('affiliate', 'promo')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'affiliate' && affiliateFocus === 'promo'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <FolderOpen
              className={`w-4 h-4 shrink-0 ${
                activeTab === 'affiliate' && affiliateFocus === 'promo' ? 'text-[#D4AF37]' : ''
              }`}
            />
            <span className="truncate">Promo Tools &amp; PDFs</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('chats')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'chats'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <span className="flex items-center gap-3">
              <MessageSquare className={`w-4 h-4 shrink-0 ${activeTab === 'chats' ? 'text-[#D4AF37]' : ''}`} />
              <span>Chats</span>
            </span>
            {chatsBadgeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#D4AF37] text-[#0B0E14] text-[10px] font-bold leading-none">
                {chatsBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenCalculator}
            className="w-full flex flex-col items-start gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-all cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Calculator className="w-4 h-4 shrink-0" />
              <span>Income Calculator</span>
            </span>
            <span className="ml-7 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/35 text-[10px] font-semibold text-[#8A6508] dark:text-[#E5C76B]">
              <Zap className="w-2.5 h-2.5 text-[#D4AF37]" />
              <span>Calculator</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('settings')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-gradient-to-r from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40 text-[#8A6508] dark:text-[#E5C76B]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04]'
            }`}
          >
            <User className={`w-4 h-4 shrink-0 ${activeTab === 'settings' ? 'text-[#D4AF37]' : ''}`} />
            <span>Profile</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNavTab('admin')}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-gradient-to-r from-[#D4AF37]/20 to-transparent border border-[#D4AF37]/50 text-[#8A6508] dark:text-[#F3DC8B]'
                  : 'text-[#9A740D] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Panel</span>
            </button>
          )}
        </nav>

        <div className="p-3.5 border-t border-slate-200 dark:border-[#1E2636]">
          <button
            type="button"
            onClick={() => void onLogout('login')}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0D111A]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2636]">
          <div className="h-[64px] sm:h-[72px] px-3 sm:px-7 flex items-center justify-between gap-2 sm:gap-3">
            {activeTab === 'courses' ? (
              <>
                <div className="flex lg:hidden items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleNavTab('home')}
                    aria-label="Back to Home Dashboard"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseSwitcherOpen((o) => !o)}
                    className="min-w-0 text-left cursor-pointer"
                  >
                    <p className="text-[13.5px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                      {activeWorkspace.shortTitle}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      <Award className="w-3 h-3 text-[#D4AF37] shrink-0" />
                      <span className="truncate">
                        Certificate Course &bull; {progression.activeTier.name}
                      </span>
                    </p>
                  </button>
                </div>

                <div className="hidden lg:flex items-center gap-3 min-w-0">
                  <UserAvatar name={user.fullName} />
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                      Hi, {user.firstName}!
                    </p>
                    <span className="mt-0.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/35 text-[10px] sm:text-[11px] font-medium text-[#8A6508] dark:text-[#DFC78B] whitespace-nowrap">
                      {progression.activeTier.name} &bull; EduCash
                    </span>
                  </div>
                </div>
              </>
            ) : activeTab === 'affiliate' || activeTab === 'chats' ? (
              <>
                <div className="flex lg:hidden items-center min-w-0">
                  <button
                    type="button"
                    onClick={() => handleNavTab('home')}
                    aria-label="EduCash Home"
                    className="cursor-pointer"
                  >
                    <GoldEduCashLogo />
                  </button>
                </div>
                <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleNavTab('home')}
                    className="hover:text-[#D4AF37] transition-colors cursor-pointer"
                  >
                    EduCash
                  </button>
                  <span>/</span>
                  <span className="font-semibold text-[#9A740D] dark:text-[#F3DC8B]">
                    {activeTab === 'chats' ? 'Chats & Support' : 'Affiliate Dashboard'}
                  </span>
                </div>
              </>
            ) : activeTab === 'settings' ? (
              <>
                {/* Mobile Header matching exact Spotify-style reference: Gold Back Arrow left + centered Gold EduCash Logo */}
                <div className="flex lg:hidden items-center justify-between w-full">
                  <button
                    type="button"
                    onClick={() => {
                      if (profileSubScreen !== 'menu') {
                        setProfileSubScreen('menu');
                      } else {
                        handleNavTab('home');
                      }
                    }}
                    aria-label={profileSubScreen !== 'menu' ? 'Back to Profile Menu' : 'Back to Home'}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#D4AF37] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavTab('home')}
                    aria-label="EduCash Home"
                    className="cursor-pointer"
                  >
                    <GoldEduCashLogo />
                  </button>
                  <div className="w-9 shrink-0" aria-hidden="true" />
                </div>

                {/* Desktop Breadcrumb */}
                <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleNavTab('home')}
                    className="hover:text-[#D4AF37] transition-colors cursor-pointer"
                  >
                    EduCash
                  </button>
                  <span>/</span>
                  <span className="font-semibold text-[#9A740D] dark:text-[#F3DC8B]">
                    Account &amp; Profile
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar name={user.fullName} />
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                    Hi, {user.firstName}!
                  </p>
                  <span className="mt-0.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/35 text-[10px] sm:text-[11px] font-medium text-[#8A6508] dark:text-[#DFC78B] whitespace-nowrap">
                    {progression.activeTier.name} &bull; EduCash
                  </span>
                </div>
              </div>
            )}

            {/* Center: Desktop Search Bar */}
            <div className="hidden lg:flex flex-1 max-w-md mx-auto">
              <div className="relative w-full">
                <Search className="w-4 h-4 text-[#D4AF37]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeTab === 'chats'
                      ? 'Search broadcasts or tickets...'
                      : activeTab === 'courses'
                        ? 'Search topics, lessons, resources...'
                        : activeTab === 'affiliate'
                          ? 'Search courses, topics, or referrals...'
                          : 'Search courses, topics...'
                  }
                  aria-label="Search EduCash workspace"
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-100 dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37]/60 focus:outline-none text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Right: Watch Time Pill + Live Bell + Chats + Profile Pill + Single Sun/Moon Toggle */}
            <div
              className={`relative items-center gap-1 sm:gap-2.5 shrink-0 ${
                activeTab === 'settings' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              {activeTab === 'courses' && (
                <div className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                  <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    Total Watch Time:{' '}
                    {formatWatchHoursSummary(activeProgress.watchedMinutes, activeWorkspace.totalHours)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-label="Toggle search"
                className="lg:hidden w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-label="Notifications"
                className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>

              {(activeTab === 'affiliate' || activeTab === 'chats') && (
                <>
                  <button
                    type="button"
                    onClick={() => handleNavTab('chats')}
                    aria-label="Chats"
                    className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    {chatsBadgeCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavTab('settings')}
                    className="hidden sm:inline-flex items-center gap-2 px-2 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                    aria-label="Open Profile"
                  >
                    <UserAvatar name={user.fullName} />
                    <div className="hidden xl:block text-left leading-tight">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {user.fullName}
                      </p>
                      <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9.5px] font-semibold text-[#8A6508] dark:text-[#F3DC8B]">
                        Lvl {levelNumber}
                      </span>
                    </div>
                  </button>
                </>
              )}

              {/* Single Compact Sun/Moon Toggle */}
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-pressed={theme === 'light'}
                className="h-8 px-1.5 rounded-full border border-slate-300 dark:border-[#252E42] bg-slate-100 dark:bg-[#121824] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                    theme === 'light' ? 'bg-white text-[#B8860B] shadow-sm' : 'text-slate-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                </span>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                    theme === 'dark' ? 'bg-[#1F2737] text-[#E5C76B]' : 'text-slate-500'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                </span>
              </button>

              {/* Live Notification Popover */}
              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-72 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] shadow-xl p-4 z-50">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Activity Updates
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      aria-label="Close notifications"
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                      No notifications yet.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 max-h-64 overflow-y-auto">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.read) void onMarkNotificationRead(n.id);
                            if (n.kind === 'ticket' || n.kind === 'broadcast') {
                              handleNavTab('chats');
                              setNotificationsOpen(false);
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            n.read
                              ? 'bg-slate-50 dark:bg-[#0B0E14] border-slate-200 dark:border-[#1E2636]'
                              : 'bg-[#D4AF37]/10 border-[#D4AF37]/45'
                          }`}
                        >
                          <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {n.body}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Mobile Expandable Search Input */}
          {mobileSearchOpen && (
            <div className="lg:hidden px-4 pb-3">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'chats'
                    ? 'Search broadcasts or tickets...'
                    : activeTab === 'affiliate'
                      ? 'Search referrals, orders...'
                      : 'Search courses, topics...'
                }
                aria-label="Search EduCash workspace"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
            </div>
          )}
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 px-4 py-5 sm:px-7 sm:py-6 pb-24 lg:pb-8 max-w-[1220px] w-full mx-auto">
          {activeTab === 'home' && (
            <DashboardHome
              searchQuery={searchQuery}
              onClearSearch={() => setSearchQuery('')}
              onOpenCourse={handleOpenCourse}
              onShowAllCourses={() => handleNavTab('courses')}
            />
          )}

          {activeTab === 'courses' && (
            <CoursesWorkspaceView
              user={user}
              activeTierId={progression.activeTier.id}
              courses={courses}
              selectedCourseId={activeWorkspace.courseId}
              searchQuery={searchQuery}
              courseSwitcherOpen={courseSwitcherOpen}
              onToggleCourseSwitcher={setCourseSwitcherOpen}
              onClearSearch={() => setSearchQuery('')}
              onSelectCourse={setSelectedCourseId}
              progressState={activeProgress}
              onSelectModule={(modId) =>
                updateActiveProgress((curr) => {
                  const mod = activeWorkspace.modules.find((m) => m.id === modId);
                  return {
                    ...curr,
                    activeModuleId: modId,
                    activeChapterId: mod?.chapters?.[0]?.id,
                  };
                })
              }
              onSelectChapter={(chapterId) =>
                updateActiveProgress((curr) => ({ ...curr, activeChapterId: chapterId }))
              }
              onToggleChecklistItem={(moduleId, item) =>
                updateActiveProgress((curr) => {
                  const prevMap = curr.checkedChecklistItems ?? {};
                  const prevList = prevMap[moduleId] ?? [];
                  const nextList = prevList.includes(item)
                    ? prevList.filter((i) => i !== item)
                    : [...prevList, item];
                  return {
                    ...curr,
                    checkedChecklistItems: {
                      ...prevMap,
                      [moduleId]: nextList,
                    },
                  };
                })
              }
              onToggleBookmark={(modId) =>
                updateActiveProgress((curr) => ({
                  ...curr,
                  bookmarkedLessons: curr.bookmarkedLessons.includes(modId)
                    ? curr.bookmarkedLessons.filter((id) => id !== modId)
                    : [...curr.bookmarkedLessons, modId],
                }))
              }
              onUpdateNote={(modId, noteText) =>
                updateActiveProgress((curr) => ({
                  ...curr,
                  personalNotes: { ...curr.personalNotes, [modId]: noteText },
                }))
              }
              onHeartbeat={(modId, currentAbsPositionSeconds, playbackRate) => {
                const modSpec = activeWorkspace.modules.find((m) => m.id === modId);
                if (!modSpec) return { seekBlocked: false, completedNow: false };

                const prevState =
                  progressRef.current[activeWorkspace.courseId] ?? activeProgress;
                const prevRecord: ModuleWatchRecord = prevState.moduleWatchMap[modId] ?? {
                  moduleId: modId,
                  totalSecondsWatched: modSpec.initialElapsedSeconds,
                  lastPositionSeconds: modSpec.startSeconds + modSpec.initialElapsedSeconds,
                  maxSecondsReached: modSpec.startSeconds + modSpec.initialElapsedSeconds,
                  lastHeartbeatWallMs: Date.now(),
                  completed: modSpec.lessonsCompleted >= modSpec.totalLessons,
                };

                const evalRes = evaluateWatchHeartbeat({
                  prev: prevRecord,
                  currentPositionSeconds: currentAbsPositionSeconds,
                  nowWallMs: Date.now(),
                  chapterStartSeconds: modSpec.startSeconds,
                  chapterEndSeconds: modSpec.endSeconds,
                  playbackRate,
                });

                const completedNow = !prevRecord.completed && evalRes.next.completed;
                if (completedNow) {
                  onAdvanceCourse(activeWorkspace.courseId);
                }

                updateActiveProgress((curr) => {
                  const totalMins = activeWorkspace.totalHours * 60;
                  const nextWatched = Math.min(
                    totalMins,
                    curr.watchedMinutes + evalRes.creditedSeconds / 60,
                  );
                  const nextMap = {
                    ...curr.moduleWatchMap,
                    [modId]: evalRes.next,
                  };
                  const completedModsCount = activeWorkspace.modules.filter(
                    (m) => nextMap[m.id]?.completed || m.lessonsCompleted >= m.totalLessons,
                  ).length;
                  const computedPercent = Math.max(
                    curr.courseProgressPercent,
                    Math.round((completedModsCount / activeWorkspace.modules.length) * 100),
                  );
                  return {
                    ...curr,
                    watchedMinutes: nextWatched,
                    courseProgressPercent: Math.min(100, computedPercent),
                    moduleWatchMap: nextMap,
                  };
                });

                return {
                  seekBlocked: evalRes.seekBlocked,
                  completedNow,
                };
              }}
              onCompleteLessonBoost={() => {
                onAdvanceCourse(activeWorkspace.courseId);
                updateActiveProgress((curr) => {
                  const totalMins = activeWorkspace.totalHours * 60;
                  const nextMins = Math.min(totalMins, curr.watchedMinutes + 120);
                  return {
                    ...curr,
                    watchedMinutes: nextMins,
                    courseProgressPercent: Math.min(100, curr.courseProgressPercent + 15),
                  };
                });
              }}
              onPassQuiz={(moduleId) =>
                updateActiveProgress((curr) => {
                  const prevPassed = curr.passedModuleQuizzes ?? [];
                  const nextPassed =
                    moduleId && !prevPassed.includes(moduleId)
                      ? [...prevPassed, moduleId]
                      : prevPassed;
                  const nextCount = moduleId
                    ? Math.max(curr.quizzesPassed, nextPassed.length)
                    : Math.min(activeWorkspace.totalQuizzes, curr.quizzesPassed + 1);
                  return {
                    ...curr,
                    passedModuleQuizzes: nextPassed,
                    quizzesPassed: Math.min(activeWorkspace.totalQuizzes, nextCount),
                  };
                })
              }
              onIssueCredential={(credentialId) =>
                updateActiveProgress((curr) => ({
                  ...curr,
                  issuedCredentialId: credentialId,
                }))
              }
              onOpenVerifyRoute={onOpenVerifyRoute}
              onUnlockCertificateDemo={() =>
                updateActiveProgress((curr) => {
                  const allChecklists: Record<string, string[]> = {
                    ...(curr.checkedChecklistItems ?? {}),
                  };
                  for (const m of activeWorkspace.modules) {
                    if (m.quickChecklist && m.quickChecklist.length > 0) {
                      allChecklists[m.id] = [...m.quickChecklist];
                    }
                  }
                  return {
                    ...curr,
                    watchedMinutes: activeWorkspace.totalHours * 60,
                    courseProgressPercent: 100,
                    quizzesPassed: activeWorkspace.totalQuizzes,
                    passedModuleQuizzes: activeWorkspace.modules.map((m) => m.id),
                    checkedChecklistItems: allChecklists,
                  };
                })
              }
              hubResources={resources}
            />
          )}

          {activeTab === 'affiliate' && (
            <AffiliateDashboardView
              user={user}
              orders={orders}
              referrals={referrals}
              withdrawals={withdrawals}
              broadcasts={broadcasts}
              resources={resources}
              brandCampaigns={brandCampaigns}
              focusSection={affiliateFocus}
              globalSearchQuery={searchQuery}
              onOpenChats={() => handleNavTab('chats')}
              onOpenCalculator={handleOpenCalculator}
              onCreateWithdrawal={onCreateWithdrawal}
            />
          )}

          {activeTab === 'leaderboard' && (
            <LeaderboardView user={user} orders={orders} referrals={referrals} />
          )}

          {activeTab === 'chats' && (
            <ChatsSupportView
              currentUserId={user.userId}
              currentUserName={user.fullName}
              broadcasts={broadcasts}
              tickets={tickets}
              selectedTicketId={selectedTicketId}
              onSelectTicket={onSelectTicket}
              ticketMessages={ticketMessages}
              searchQuery={searchQuery}
              initialTab={chatsInitialTab}
              onCreateTicket={onCreateTicket}
              onSendTicketReply={onSendTicketReply}
            />
          )}

          {activeTab === 'settings' && (
            <ProfileAccountView
              user={user}
              isAdmin={isAdmin}
              activeTierName={progression.activeTier.name}
              activeTierCommissionPercent={progression.activeTier.commissionPercent}
              levelNumber={levelNumber}
              activeTicketCount={activeTicketsCount}
              theme={theme}
              activeSubScreen={profileSubScreen}
              onChangeSubScreen={setProfileSubScreen}
              onToggleTheme={onToggleTheme}
              onUpdateProfile={onUpdateProfile}
              onBindReferralCode={onBindReferralCode}
              onOpenCalculator={handleOpenCalculator}
              onOpenSupportDesk={() => {
                setChatsInitialTab('tickets');
                setActiveTab('chats');
              }}
              onOpenAdmin={() => {
                if (onOpenAdminWorkspace) onOpenAdminWorkspace();
                else handleNavTab('admin');
              }}
              onLogout={onLogout}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminPanelView
              adminUid={user.userId}
              broadcasts={broadcasts}
              tickets={tickets}
              selectedTicketId={selectedTicketId}
              onSelectTicket={onSelectTicket}
              ticketMessages={ticketMessages}
              resources={resources}
              orders={orders}
              withdrawals={withdrawals}
              adminReferralCode={user.referralCode}
              onSimulatePurchase={onSimulatePurchase}
              onUpdateWithdrawalStatus={onUpdateWithdrawalStatus}
              onPublishBroadcast={onPublishBroadcast}
              onDeleteBroadcast={onDeleteBroadcast}
              onUpdateTicketStatus={onUpdateTicketStatus}
              onSendSupportReply={onSendSupportReply}
              onSaveResource={onSaveResource}
              onDeleteResource={onDeleteResource}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar (Home, Courses, Affiliate, Chats, Profile — Strictly NO Menu Tab) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0B0F1A]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E2636]"
      >
        <div className="grid grid-cols-5 h-16">
          <button
            type="button"
            onClick={() => handleNavTab('home')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeTab === 'home'
                ? 'text-[#B8860B] dark:text-[#D4AF37]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {activeTab === 'home' && (
              <span className="absolute top-0 inset-x-3 h-0.5 bg-[#D4AF37] rounded-full" />
            )}
            <Home className="w-5 h-5" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('courses')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeTab === 'courses'
                ? 'text-[#B8860B] dark:text-[#D4AF37]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {activeTab === 'courses' && (
              <span className="absolute top-0 inset-x-3 h-0.5 bg-[#D4AF37] rounded-full" />
            )}
            <BookOpen className="w-5 h-5" />
            <span>Courses</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('affiliate')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeTab === 'affiliate'
                ? 'text-[#B8860B] dark:text-[#F3DC8B] bg-[#D4AF37]/[0.07]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {activeTab === 'affiliate' && (
              <span className="absolute top-0 inset-x-2 h-[2.5px] bg-gradient-to-r from-[#B8860B] via-[#F7E49E] to-[#B8860B] rounded-full shadow-[0_0_8px_rgba(212,175,55,0.65)]" />
            )}
            <Handshake className="w-5 h-5" />
            <span>Affiliate</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('chats')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeTab === 'chats'
                ? 'text-[#B8860B] dark:text-[#D4AF37]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {activeTab === 'chats' && (
              <span className="absolute top-0 inset-x-3 h-0.5 bg-[#D4AF37] rounded-full" />
            )}
            <span className="relative">
              <MessageSquare className="w-5 h-5" />
              {chatsBadgeCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500" />
              )}
            </span>
            <span>Chats</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavTab('settings')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] cursor-pointer ${
              activeTab === 'settings' || activeTab === 'leaderboard' || activeTab === 'admin'
                ? 'text-[#B8860B] dark:text-[#E5B84B] font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            {(activeTab === 'settings' || activeTab === 'leaderboard' || activeTab === 'admin') && (
              <span className="absolute top-0 inset-x-2 h-[2.5px] bg-gradient-to-r from-[#B8860B] via-[#F7E49E] to-[#B8860B] rounded-full shadow-[0_0_8px_rgba(212,175,55,0.65)]" />
            )}
            <User className="w-5 h-5" />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      {/* Menu-Only Income Calculator Modal */}
      <IncomeCalculatorModal
        isOpen={calculatorOpen}
        initialTierId={progression.activeTier.id}
        onClose={() => setCalculatorOpen(false)}
      />
    </div>
  );
};
