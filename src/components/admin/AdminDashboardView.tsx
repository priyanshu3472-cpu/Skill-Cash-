import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  IndianRupee,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Target,
  Users,
  X,
} from 'lucide-react';
import type {
  BroadcastItem,
  BroadcastTag,
  SupportTicketItem,
  TicketStatus,
} from '../../services/educashRealtime';
import {
  formatWholeRupees,
  type TierId,
  type UserAccount,
  type WithdrawalRecord,
} from '../../utils/affiliateEngine';
import {
  buildLearnerProgressRows,
  tierNumberToId,
  type AdminCourseRecord,
  type AdminSectionId,
} from '../../utils/adminWorkspace';

interface AdminDashboardViewProps {
  users: UserAccount[];
  courses: AdminCourseRecord[];
  tickets: SupportTicketItem[];
  withdrawals: WithdrawalRecord[];
  broadcasts: BroadcastItem[];
  kpis: {
    activeLearnersCount: number;
    completionPercent: number;
    openTicketsCount: number;
    pendingPayoutTotalInr: number;
    pendingPayoutCount: number;
  };
  searchQuery: string;
  onNavigateSection: (section: AdminSectionId) => void;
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
  onSendSupportReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
  onUpdateTicketStatus: (ticket: SupportTicketItem, status: TicketStatus) => Promise<void>;
  onPublishBroadcast: (params: {
    tag: BroadcastTag;
    title: string;
    body: string;
    targetAudience?: string;
  }) => Promise<void>;
}

function formatRelativeShort(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hours ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  users,
  courses,
  tickets,
  broadcasts,
  kpis,
  searchQuery,
  onNavigateSection,
  onSaveCourse,
  onSendSupportReply,
  onUpdateTicketStatus,
  onPublishBroadcast,
}) => {
  const [courseSearch, setCourseSearch] = useState('');
  const [togglingCourseId, setTogglingCourseId] = useState<string | null>(null);

  // Quick Add Course modal
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseTier, setNewCourseTier] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [newCourseModules, setNewCourseModules] = useState(6);
  const [newCourseVideos, setNewCourseVideos] = useState(24);
  const [savingCourse, setSavingCourse] = useState(false);

  // Quick Reply modal
  const [replyTicket, setReplyTicket] = useState<SupportTicketItem | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);

  // New Broadcast modal
  const [broadcastModalOpen, setBroadcastModalOpen] = useState(false);
  const [bTag, setBTag] = useState<BroadcastTag>('ANNOUNCEMENT');
  const [bAudience, setBAudience] = useState('All Affiliates');
  const [bTitle, setBTitle] = useState('');
  const [bBody, setBBody] = useState('');
  const [publishingBroadcast, setPublishingBroadcast] = useState(false);

  const learnerRows = useMemo(() => {
    const all = buildLearnerProgressRows(users, courses);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all.slice(0, 5);
    return all
      .filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q) ||
          r.enrolledPackLabel.toLowerCase().includes(q) ||
          r.currentCourseTitle.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [users, courses, searchQuery]);

  const filteredCourses = useMemo(() => {
    const q = (courseSearch || searchQuery).trim().toLowerCase();
    const list = q ? courses.filter((c) => c.title.toLowerCase().includes(q)) : courses;
    return list.slice(0, 3);
  }, [courses, courseSearch, searchQuery]);

  const latestTickets = useMemo(() => tickets.slice(0, 3), [tickets]);
  const latestBroadcasts = useMemo(() => broadcasts.slice(0, 3), [broadcasts]);

  const handleTogglePublished = async (course: AdminCourseRecord) => {
    setTogglingCourseId(course.id);
    try {
      await onSaveCourse({
        id: course.id,
        title: course.title,
        tierNumber: course.tierNumber,
        minTierId: course.minTierId,
        modulesCount: course.modulesCount,
        videosCount: course.videosCount,
        published: !course.published,
        aiQuizEnabled: course.aiQuizEnabled,
        aiQuizSessionsCount: course.aiQuizSessionsCount,
        modulesSummary: course.modules.map((m) => m.title),
      });
    } finally {
      setTogglingCourseId(null);
    }
  };

  const handleCreateQuickCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCourseTitle.trim().length < 2) return;
    setSavingCourse(true);
    try {
      await onSaveCourse({
        title: newCourseTitle.trim(),
        tierNumber: newCourseTier,
        minTierId: tierNumberToId(newCourseTier),
        modulesCount: newCourseModules,
        videosCount: newCourseVideos,
        published: true,
        aiQuizEnabled: true,
        aiQuizSessionsCount: 0,
        modulesSummary: ['Module 1: Core Foundations', 'Module 2: Execution Playbook'],
      });
      setNewCourseTitle('');
      setAddCourseOpen(false);
    } finally {
      setSavingCourse(false);
    }
  };

  const handleSubmitQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTicket || !replyText.trim()) return;
    setReplySending(true);
    try {
      await onSendSupportReply(replyTicket, replyText.trim());
      if (replyTicket.status === 'Submitted') {
        await onUpdateTicketStatus(replyTicket, 'In Progress');
      }
      setReplyText('');
      setReplyTicket(null);
    } finally {
      setReplySending(false);
    }
  };

  const handleSubmitBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bTitle.trim().length < 2 || bBody.trim().length < 2) return;
    setPublishingBroadcast(true);
    try {
      await onPublishBroadcast({
        tag: bTag,
        title: bTitle.trim(),
        body: bBody.trim(),
        targetAudience: bAudience,
      });
      setBTitle('');
      setBBody('');
      setBroadcastModalOpen(false);
    } finally {
      setPublishingBroadcast(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Row 1: 4 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Active Learners */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-700">Active Learners</span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#C9A227]">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {kpis.activeLearnersCount.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] font-medium text-emerald-600 mt-0.5">+12% this month</p>
            </div>
            <svg viewBox="0 0 64 26" className="w-16 h-7 shrink-0" aria-hidden="true">
              <path
                d="M4 22 Q 16 14, 28 17 T 58 6"
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path d="M53 6 L59 5 L58 11" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Card 2: Course Completion */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-700">Course Completion</span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#C9A227]">
              <Target className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{kpis.completionPercent}%</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Avg 4.2h</p>
            </div>
            <svg viewBox="0 0 64 26" className="w-16 h-7 shrink-0" aria-hidden="true">
              <path
                d="M4 21 Q 18 10, 32 16 T 58 7"
                fill="none"
                stroke="#C9A227"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path d="M53 7 L59 6 L58 12" fill="none" stroke="#C9A227" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Card 3: Active Chat Tickets */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-700">Active Chat Tickets</span>
            <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#C9A227]">
              <MessageSquare className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {kpis.openTicketsCount} Open
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Avg response: 11 mins</p>
            </div>
          </div>
        </div>

        {/* Card 4: Pending Payouts (INR ₹) */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-slate-700">Pending Payouts</span>
            <span className="w-7 h-7 rounded-full bg-amber-50 border border-[#C9A227]/60 flex items-center justify-center text-[#C9A227]">
              <IndianRupee className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatWholeRupees(kpis.pendingPayoutTotalInr)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {kpis.pendingPayoutCount} requests waiting
              </p>
            </div>
            <svg viewBox="0 0 64 26" className="w-16 h-7 shrink-0" aria-hidden="true">
              <path
                d="M4 9 Q 20 18, 36 12 T 58 20"
                fill="none"
                stroke="#C9A227"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path d="M53 20 L59 21 L58 15" fill="none" stroke="#C9A227" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </div>

      {/* Row 2: Learner Tracking Table (8 cols) + Course & Quiz Management Widget (4 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-8 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-[15px] font-bold text-slate-900">Learner Tracking &amp; Progress</h2>
            <button
              type="button"
              onClick={() => onNavigateSection('learners')}
              className="text-xs font-semibold text-[#9E7B16] hover:text-[#C9A227] flex items-center gap-1 cursor-pointer"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 pr-1.5">Learner</th>
                  <th className="py-2.5 px-1.5">Mobile &amp; Joined</th>
                  <th className="py-2.5 px-1.5">Enrollment Status</th>
                  <th className="py-2.5 px-1.5">Course</th>
                  <th className="py-2.5 px-1.5">Progress</th>
                  <th className="py-2.5 px-1.5 whitespace-nowrap">Quiz</th>
                  <th className="py-2.5 pl-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {learnerRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No learners match the current search.
                    </td>
                  </tr>
                ) : (
                  learnerRows.map((row) => (
                    <tr key={row.userId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 pr-1.5 max-w-[128px]">
                        <p className="font-semibold text-slate-900 truncate">{row.fullName}</p>
                        {row.email && (
                          <a
                            href={`mailto:${row.email}`}
                            title={row.email}
                            className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500 hover:text-[#9E7B16] min-w-0"
                          >
                            <Mail className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{row.email}</span>
                          </a>
                        )}
                      </td>
                      <td className="py-2.5 px-1.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 text-[10px]">
                          {row.phone ? (
                            <a
                              href={`tel:+91${row.phone}`}
                              className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-[#9E7B16] tabular-nums"
                            >
                              <Phone className="w-2.5 h-2.5 shrink-0" />
                              <span>+91 {row.phone}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">Not provided</span>
                          )}
                          <span className="text-slate-500">Joined {row.joinedDateLabel}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 whitespace-nowrap">
                        <span className="inline-flex px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium">
                          {row.enrollmentStatus}
                        </span>
                      </td>
                      <td
                        title={row.currentCourseTitle}
                        className="py-2.5 px-1.5 text-slate-700 max-w-[90px] truncate text-[11px]"
                      >
                        {row.currentCourseTitle}
                      </td>
                      <td className="py-2.5 px-1.5 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <div className="w-7 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#C9A227]"
                              style={{ width: `${row.progressPercent}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-700 tabular-nums">
                            {row.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-1.5 font-medium text-slate-700 tabular-nums text-[11px]">
                        {row.quizScorePercent}%
                      </td>
                      <td className="py-2.5 pl-1.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            row.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Course & Quiz Management Quick Widget */}
        <section className="xl:col-span-4 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col">
          <h2 className="text-[15px] font-bold text-slate-900">Course &amp; Quiz Management</h2>

          <div className="mt-3 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                placeholder="Search"
                aria-label="Filter dashboard courses"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-[#F8F9FB] text-xs text-slate-800 focus:outline-none focus:border-[#C9A227]"
              />
            </div>
            <button
              type="button"
              onClick={() => setAddCourseOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Course / Quiz</span>
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100 flex-1">
            {filteredCourses.map((course) => (
              <div key={course.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 leading-snug">
                    {course.title} (Tier {course.tierNumber})
                  </p>
                  <p
                    className={`text-[11px] font-medium mt-0.5 ${
                      course.published ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  >
                    {course.published ? 'Published' : 'Draft'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={course.published}
                  aria-label={`Toggle ${course.title} published status`}
                  disabled={togglingCourseId === course.id}
                  onClick={() => void handleTogglePublished(course)}
                  className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                    course.published ? 'bg-[#C9A227]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                      course.published ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection('courses')}
            className="mt-2 pt-3 border-t border-slate-100 w-full flex items-center justify-between text-xs font-semibold text-slate-800 hover:text-[#C9A227] cursor-pointer"
          >
            <span>Manage Quizzes &amp; Certifications</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>
      </div>

      {/* Row 3: Live Support & Chat Center (6 cols) + Broadcast & Announcement Hub (6 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-[15px] font-bold text-slate-900">Live Support &amp; Chat Center</h2>
            <button
              type="button"
              onClick={() => onNavigateSection('support')}
              className="text-xs font-semibold text-[#9E7B16] hover:text-[#C9A227] cursor-pointer"
            >
              Open Full Inbox &rsaquo;
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 px-3">Last Message</th>
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {latestTickets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No active support tickets right now.
                    </td>
                  </tr>
                ) : (
                  latestTickets.map((t) => {
                    const statusLabel =
                      t.status === 'Submitted'
                        ? 'Open'
                        : t.status === 'In Progress'
                          ? 'Pending'
                          : 'Resolved';
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3 font-medium text-slate-900 whitespace-nowrap">
                          {t.userName}
                        </td>
                        <td className="py-3 px-3 text-slate-600 max-w-[180px] truncate">
                          {t.lastMessagePreview || t.subject}
                        </td>
                        <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                          {formatRelativeShort(t.updatedAtIso)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              statusLabel === 'Open'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : statusLabel === 'Pending'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setReplyTicket(t)}
                            className="px-3 py-1 rounded-md border border-slate-300 hover:border-[#C9A227] hover:bg-amber-50 text-xs font-medium text-slate-800 cursor-pointer"
                          >
                            Reply
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Broadcast & Announcement Hub */}
        <section className="xl:col-span-6 bg-white rounded-xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold text-slate-900">
              Broadcast &amp; Announcement Hub
            </h2>
            <button
              type="button"
              onClick={() => setBroadcastModalOpen(true)}
              className="h-8 px-3 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Broadcast</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#F8F9FB] border border-slate-200/80">
              <p className="text-xs font-bold text-slate-900">Target Audience</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                All Learners | Elite Master Pack
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBroadcastModalOpen(true)}
              className="p-3 rounded-lg bg-[#F8F9FB] hover:bg-amber-50/70 border border-slate-200/80 hover:border-[#C9A227]/60 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs font-bold text-slate-900">Compose Announcement</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Send push, banner, or app notice
              </p>
            </button>
          </div>

          <div className="mt-4">
            <p className="text-xs font-bold text-slate-800 mb-2">Recent Broadcasts</p>
            <div className="divide-y divide-slate-100">
              {latestBroadcasts.length === 0 ? (
                <p className="py-3 text-xs text-slate-500">
                  No broadcasts sent yet. Click &ldquo;+ New Broadcast&rdquo; to notify learners.
                </p>
              ) : (
                latestBroadcasts.map((b) => (
                  <div
                    key={b.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-medium text-slate-800 truncate">{b.title}</span>
                    <div className="flex items-center gap-4 shrink-0 text-[11px] text-slate-500">
                      <span>{b.targetAudience || 'All Affiliates'}</span>
                      <span>{formatRelativeShort(b.createdAtIso)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Modal: Quick Add Course */}
      {addCourseOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-course-title"
        >
          <form
            onSubmit={(e) => void handleCreateQuickCourse(e)}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="quick-add-course-title" className="text-base font-bold text-slate-900">
                Add Course &amp; Quiz Module
              </h3>
              <button
                type="button"
                onClick={() => setAddCourseOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Course Title
              </label>
              <input
                type="text"
                required
                value={newCourseTitle}
                onChange={(e) => setNewCourseTitle(e.target.value)}
                placeholder="e.g. Performance Marketing Blueprint"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pack Tier</label>
                <select
                  value={newCourseTier}
                  onChange={(e) => setNewCourseTier(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value={1}>Tier 1</option>
                  <option value={2}>Tier 2</option>
                  <option value={3}>Tier 3</option>
                  <option value={4}>Tier 4</option>
                  <option value={5}>Tier 5</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Modules</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={newCourseModules}
                  onChange={(e) => setNewCourseModules(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Videos</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={newCourseVideos}
                  onChange={(e) => setNewCourseVideos(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddCourseOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCourse}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingCourse ? 'Saving...' : 'Publish Course'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Quick Ticket Reply */}
      {replyTicket && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-reply-title"
        >
          <form
            onSubmit={(e) => void handleSubmitQuickReply(e)}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 id="quick-reply-title" className="text-base font-bold text-slate-900">
                  Reply to {replyTicket.userName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {replyTicket.ticketCode} &bull; {replyTicket.subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTicket(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              {replyTicket.description}
            </p>
            <textarea
              rows={3}
              required
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write official support response..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setReplyTicket(null);
                  onNavigateSection('support');
                }}
                className="text-xs font-semibold text-[#9E7B16] hover:underline cursor-pointer"
              >
                Open Full Thread
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReplyTicket(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={replySending}
                  className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{replySending ? 'Sending...' : 'Send Reply'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: New Broadcast */}
      {broadcastModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-broadcast-title"
        >
          <form
            onSubmit={(e) => void handleSubmitBroadcast(e)}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 id="new-broadcast-title" className="text-base font-bold text-slate-900">
                Publish New Broadcast
              </h3>
              <button
                type="button"
                onClick={() => setBroadcastModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tag</label>
                <select
                  value={bTag}
                  onChange={(e) => setBTag(e.target.value as BroadcastTag)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value="ANNOUNCEMENT">ANNOUNCEMENT</option>
                  <option value="RESOURCE UPDATE">RESOURCE UPDATE</option>
                  <option value="PAYOUT NOTICE">PAYOUT NOTICE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Audience
                </label>
                <select
                  value={bAudience}
                  onChange={(e) => setBAudience(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
                >
                  <option value="All Affiliates">All Affiliates</option>
                  <option value="All Learners">All Learners</option>
                  <option value="Tier 4 & 5">Tier 4 &amp; 5</option>
                  <option value="Tier 1 Starter">Tier 1 Starter</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="e.g. Sunday Live Q&A & Payout Batch Notice"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                value={bBody}
                onChange={(e) => setBBody(e.target.value)}
                placeholder="Enter official announcement details..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBroadcastModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishingBroadcast}
                className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {publishingBroadcast ? 'Publishing...' : 'Publish Broadcast'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
