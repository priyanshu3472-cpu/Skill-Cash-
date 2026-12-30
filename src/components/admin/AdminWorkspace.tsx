import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Users,
  UserCheck,
  X,
  ArrowUpRight,
} from 'lucide-react';
import type {
  BroadcastItem,
  BroadcastTag,
  HubResourceItem,
  ReferralEventRecord,
  ResourceCategory,
  SupportTicketItem,
  TicketMessageItem,
  TicketStatus,
} from '../../services/educashRealtime';
import type {
  PurchaseOrderRecord,
  TierId,
  UserAccount,
  WithdrawalRecord,
  WithdrawalStatus,
} from '../../utils/affiliateEngine';
import {
  ADMIN_NAV_ITEMS,
  computeAdminDashboardKpis,
  type AdminCourseRecord,
  type AdminGlobalSettings,
  type AdminSectionId,
  type AffiliateOverrideRecord,
  type BrandAdPlacement,
  type BrandAdType,
  type BrandCampaignRecord,
  type BrandCampaignStatus,
} from '../../utils/adminWorkspace';
import { AdminDashboardView } from './AdminDashboardView';
import { AdminCoursesQuizzesView } from './AdminCoursesQuizzesView';
import { AdminAffiliatesView, AdminPayoutsView } from './AdminAffiliatesPayoutsViews';
import {
  AdminBroadcastsView,
  AdminLeaderboardBonusView,
  AdminLearnersView,
  AdminSettingsView,
  AdminSupportCenterView,
} from './AdminSupportAndSecondaryViews';

export interface AdminWorkspaceProps {
  adminUser: UserAccount;
  activeSection: AdminSectionId;
  onNavigateSection: (section: AdminSectionId) => void;
  onSwitchToStudentPortal: () => void;
  onLogout: () => void;
  users: UserAccount[];
  courses: AdminCourseRecord[];
  campaigns: BrandCampaignRecord[];
  overrides: Record<string, AffiliateOverrideRecord>;
  settings: AdminGlobalSettings;
  orders: PurchaseOrderRecord[];
  referrals: ReferralEventRecord[];
  withdrawals: WithdrawalRecord[];
  broadcasts: BroadcastItem[];
  tickets: SupportTicketItem[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  ticketMessages: TicketMessageItem[];
  onSaveCourse: (params: {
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
  }) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
  onSaveCampaign: (params: {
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
  }) => Promise<void>;
  onDeleteCampaign: (campaignId: string) => Promise<void>;
  onSaveOverride: (params: {
    userId: string;
    customDirectBonusPercent: number;
    customBonusInr: number;
    flagStatus: 'Active' | 'Flagged' | 'Hold';
    notes?: string;
  }) => Promise<void>;
  onSaveSettings: (
    next: Omit<AdminGlobalSettings, 'updatedAtIso' | 'updatedByUid'>,
  ) => Promise<void>;
  onUpdateWithdrawalStatus: (
    withdrawalId: string,
    status: WithdrawalStatus,
    options?: {
      verificationStatus?: 'Verified' | 'Pending Verification' | 'Flagged' | 'On Hold';
      holdReason?: string;
    },
  ) => Promise<void>;
  onPublishBroadcast: (params: {
    tag: BroadcastTag;
    title: string;
    body: string;
    targetAudience?: string;
  }) => Promise<void>;
  onDeleteBroadcast: (broadcastId: string) => Promise<void>;
  onUpdateTicketStatus: (ticket: SupportTicketItem, status: TicketStatus) => Promise<void>;
  onSendSupportReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
  onGenerateAiQuiz: (params: { courseTitle: string; modules: string[] }) => Promise<{
    source: string;
    questions: { question: string; options: string[]; correctIndex: number; explanation: string }[];
  }>;
  resources: HubResourceItem[];
  onSaveResource: (params: {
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
  }) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
  onCreateSponsoredUser?: (params: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    tierId: TierId;
  }) => Promise<{ account: UserAccount; grantOrderId: string }>;
}

const SECTION_META: Record<AdminSectionId, { title: string; breadcrumb?: string }> = {
  dashboard: { title: 'Dashboard' },
  learners: { title: 'Learner Tracking', breadcrumb: 'Admin > Learner Tracking' },
  courses: {
    title: 'Courses, Quizzes & Brand Advertisement Tool',
    breadcrumb: 'Admin > Courses & Quizzes',
  },
  affiliates: { title: 'Affiliates & Overrides', breadcrumb: 'Admin > Affiliates & Overrides' },
  payouts: { title: 'Payout Oversight Queue', breadcrumb: 'Admin > Payout Oversight' },
  support: { title: 'Live Support & Chat Center', breadcrumb: 'Admin > Live Chat & Support' },
  broadcasts: { title: 'Broadcast & Announcements', breadcrumb: 'Admin > Broadcast & Announcements' },
  leaderboard: { title: 'Leaderboard & Bonus', breadcrumb: 'Admin > Leaderboard & Bonus' },
  settings: { title: 'Settings', breadcrumb: 'Admin > Settings' },
};

function getNavIcon(id: AdminSectionId) {
  switch (id) {
    case 'dashboard':
      return LayoutDashboard;
    case 'learners':
      return Users;
    case 'courses':
      return BookOpen;
    case 'affiliates':
      return UserCheck;
    case 'payouts':
      return CreditCard;
    case 'support':
      return MessageSquare;
    case 'broadcasts':
      return Megaphone;
    case 'leaderboard':
      return Award;
    case 'settings':
      return Settings;
  }
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = (props) => {
  const {
    adminUser,
    activeSection,
    onNavigateSection,
    onSwitchToStudentPortal,
    onLogout,
    users,
    courses,
    campaigns,
    overrides,
    settings,
    orders,
    referrals,
    withdrawals,
    broadcasts,
    tickets,
    selectedTicketId,
    onSelectTicket,
    ticketMessages,
    onSaveCourse,
    onDeleteCourse,
    onSaveCampaign,
    onDeleteCampaign,
    onSaveOverride,
    onSaveSettings,
    onUpdateWithdrawalStatus,
    onPublishBroadcast,
    onDeleteBroadcast,
    onUpdateTicketStatus,
    onSendSupportReply,
    onGenerateAiQuiz,
    resources,
    onSaveResource,
    onDeleteResource,
    onCreateSponsoredUser,
  } = props;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const openTicketsCount = useMemo(
    () => tickets.filter((t) => t.status !== 'Resolved').length,
    [tickets],
  );

  const kpis = useMemo(
    () =>
      computeAdminDashboardKpis({
        users,
        courses,
        ticketsCount: tickets.length,
        openTicketsCount,
        withdrawals,
        orders,
        campaigns,
      }),
    [users, courses, tickets.length, openTicketsCount, withdrawals, orders, campaigns],
  );

  const pageMeta = SECTION_META[activeSection];

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full bg-[#1E232A] text-white select-none">
      {/* Brand Header */}
      <div className="h-[68px] px-5 flex items-center justify-between border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#9E7B16] flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-5 h-5 text-[#1E232A]" />
          </div>
          <span className="text-[17px] font-bold tracking-tight text-[#E5B84B]">
            EduCash Admin
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 9-Item Admin Nav */}
      <nav aria-label="Admin Workspace Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = getNavIcon(item.id);
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigateSection(item.id);
                setMobileMenuOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#C9A227] text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-[#C9A227]/85'
                  }`}
                />
                <span className="text-left leading-snug">{item.label}</span>
              </span>
              {item.id === 'support' && openTicketsCount > 0 && (
                <span
                  className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                    isActive ? 'bg-[#1E232A] text-[#F3DC8B]' : 'bg-[#C9A227] text-[#1E232A]'
                  }`}
                >
                  {openTicketsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Portal Actions */}
      <div className="p-3 border-t border-white/[0.08] space-y-1.5">
        <button
          type="button"
          onClick={onSwitchToStudentPortal}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
        >
          <span>Student / Affiliate Portal</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-[#C9A227]" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/10 hover:text-rose-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 border-r border-[#1E232A]">
        <div className="sticky top-0 h-screen">{renderSidebarNav()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-[260px] max-w-[85vw] h-full shadow-2xl">
            {renderSidebarNav()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top White Bar */}
        <header className="sticky top-0 z-30 h-[68px] bg-white border-b border-slate-200/80 px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-[18px] sm:text-[21px] font-bold text-slate-900 tracking-tight truncate lg:hidden">
              {pageMeta.title}
            </h1>
            {activeSection === 'dashboard' && (
              <h1 className="hidden lg:block text-[22px] font-bold text-slate-900 tracking-tight truncate">
                Dashboard
              </h1>
            )}
          </div>

          <div
            className={`flex items-center gap-3 sm:gap-4 ${
              activeSection === 'dashboard' ? 'ml-auto' : 'flex-1 lg:justify-between'
            }`}
          >
            {/* Search Bar (left on subpages per 28e9d9dc.jpg, right group on Dashboard per JmfonXUTLP.jpg) */}
            <div className="relative hidden md:block w-64 lg:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search learners, courses, payouts..."
                aria-label="Search workspace"
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F8F9FB] border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#C9A227]"
              />
            </div>

            <div className="flex items-center gap-2 sm:gap-3 ml-auto lg:ml-0">

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                aria-label="Admin notifications"
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {(openTicketsCount > 0 || kpis.pendingPayoutCount > 0) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#C9A227]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-xl p-3 z-40">
                  <p className="text-xs font-bold text-slate-900 mb-2">Admin Alerts</p>
                  <div className="space-y-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigateSection('support');
                      }}
                      className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-amber-50 transition-colors cursor-pointer"
                    >
                      <p className="font-semibold text-slate-800">
                        {openTicketsCount} Open Support Tickets
                      </p>
                      <p className="text-slate-500">Click to open Live Chat & Support</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigateSection('payouts');
                      }}
                      className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-amber-50 transition-colors cursor-pointer"
                    >
                      <p className="font-semibold text-slate-800">
                        {kpis.pendingPayoutCount} Pending Payout Requests
                      </p>
                      <p className="text-slate-500">Click to review Payout Oversight</p>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Settings Gear */}
            <button
              type="button"
              onClick={() => onNavigateSection('settings')}
              aria-label="Open platform settings"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#1E232A] text-[#E5B84B] flex items-center justify-center text-xs font-bold border border-[#C9A227]/60">
                  {adminUser.firstName.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-bold text-slate-900">Admin</p>
                  <p className="text-[11px] text-slate-500">Super (Super Admin)</p>
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-2 z-40 text-xs">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="font-bold text-slate-900 truncate">{adminUser.fullName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{adminUser.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onSwitchToStudentPortal();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
                  >
                    Switch to Student / Affiliate View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-600 font-semibold cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
            </div>
          </div>
        </header>

        {/* Subpage Title & Breadcrumb */}
        {activeSection !== 'dashboard' && (
          <div className="px-4 sm:px-7 pt-5 pb-1">
            <h1 className="hidden lg:block text-[21px] font-bold text-slate-900 tracking-tight">
              {pageMeta.title}
            </h1>
            {pageMeta.breadcrumb && (
              <p className="text-xs text-slate-500 mt-0.5">{pageMeta.breadcrumb}</p>
            )}
          </div>
        )}

        {/* Active Page Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:px-7 lg:py-5">
          {activeSection === 'dashboard' && (
            <AdminDashboardView
              users={users}
              courses={courses}
              tickets={tickets}
              withdrawals={withdrawals}
              broadcasts={broadcasts}
              kpis={kpis}
              searchQuery={globalSearch}
              onNavigateSection={onNavigateSection}
              onSaveCourse={onSaveCourse}
              onSendSupportReply={onSendSupportReply}
              onUpdateTicketStatus={onUpdateTicketStatus}
              onPublishBroadcast={onPublishBroadcast}
            />
          )}

          {activeSection === 'learners' && (
            <AdminLearnersView
              users={users}
              courses={courses}
              searchQuery={globalSearch}
              onCreateSponsoredUser={onCreateSponsoredUser}
            />
          )}

          {activeSection === 'courses' && (
            <AdminCoursesQuizzesView
              courses={courses}
              campaigns={campaigns}
              settings={settings}
              kpis={kpis}
              searchQuery={globalSearch}
              onSaveCourse={onSaveCourse}
              onDeleteCourse={onDeleteCourse}
              onSaveCampaign={onSaveCampaign}
              onDeleteCampaign={onDeleteCampaign}
              onToggleGlobalAiQuiz={async (enabled) => {
                await onSaveSettings({
                  aiAutoQuizEnabled: enabled,
                  minWithdrawalInr: settings.minWithdrawalInr,
                  referralsRequiredToUnlock: settings.referralsRequiredToUnlock,
                  passiveOverridePercent: settings.passiveOverridePercent,
                  maintenanceBanner: settings.maintenanceBanner,
                });
              }}
              onGenerateAiQuiz={onGenerateAiQuiz}
              resources={resources}
              onSaveResource={onSaveResource}
              onDeleteResource={onDeleteResource}
            />
          )}

          {activeSection === 'affiliates' && (
            <AdminAffiliatesView
              users={users}
              orders={orders}
              referrals={referrals}
              overrides={overrides}
              searchQuery={globalSearch}
              onSaveOverride={onSaveOverride}
            />
          )}

          {activeSection === 'payouts' && (
            <AdminPayoutsView
              users={users}
              withdrawals={withdrawals}
              searchQuery={globalSearch}
              onUpdateWithdrawalStatus={onUpdateWithdrawalStatus}
            />
          )}

          {activeSection === 'support' && (
            <AdminSupportCenterView
              users={users}
              tickets={tickets}
              selectedTicketId={selectedTicketId}
              onSelectTicket={onSelectTicket}
              ticketMessages={ticketMessages}
              searchQuery={globalSearch}
              onSendSupportReply={onSendSupportReply}
              onUpdateTicketStatus={onUpdateTicketStatus}
            />
          )}

          {activeSection === 'broadcasts' && (
            <AdminBroadcastsView
              broadcasts={broadcasts}
              onPublishBroadcast={onPublishBroadcast}
              onDeleteBroadcast={onDeleteBroadcast}
            />
          )}

          {activeSection === 'leaderboard' && (
            <AdminLeaderboardBonusView
              users={users}
              orders={orders}
              overrides={overrides}
              onSaveOverride={onSaveOverride}
            />
          )}

          {activeSection === 'settings' && (
            <AdminSettingsView
              settings={settings}
              onSaveSettings={onSaveSettings}
            />
          )}
        </main>
      </div>
    </div>
  );
};
