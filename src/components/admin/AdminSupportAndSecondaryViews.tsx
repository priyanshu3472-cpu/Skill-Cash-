import React, { useMemo, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Megaphone,
  MessageSquare,
  Phone,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  hasEmailPasswordProvider,
  setOrUpdateAccountPassword,
  type BroadcastItem,
  type BroadcastTag,
  type SupportTicketItem,
  type TicketMessageItem,
  type TicketStatus,
} from '../../services/educashRealtime';
import {
  COMMISSION_TIERS,
  formatWholeRupees,
  getTierById,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
} from '../../utils/affiliateEngine';
import {
  validateFullName,
  validateIndianPhone,
  validatePasswordUpdate,
} from '../../utils/authValidation';
import {
  buildLearnerProgressRows,
  type AdminCourseRecord,
  type AdminGlobalSettings,
  type AffiliateOverrideRecord,
} from '../../utils/adminWorkspace';

/* -------------------------------------------------------------------------- */
/* Page E: 3-Column Live Chat & Support Center                                */
/* -------------------------------------------------------------------------- */

interface AdminSupportCenterViewProps {
  users: UserAccount[];
  tickets: SupportTicketItem[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  ticketMessages: TicketMessageItem[];
  searchQuery: string;
  onSendSupportReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
  onUpdateTicketStatus: (ticket: SupportTicketItem, status: TicketStatus) => Promise<void>;
}

const QUICK_REPLIES = [
  'Your UPI payout verification is complete and scheduled in today’s IMPS batch.',
  'Course modules have been refreshed for your active pack. Please reload your dashboard.',
  'Your referral attribution is verified. Two completed referrals unlock instant withdrawals.',
];

export const AdminSupportCenterView: React.FC<AdminSupportCenterViewProps> = ({
  users,
  tickets,
  selectedTicketId,
  onSelectTicket,
  ticketMessages,
  searchQuery,
  onSendSupportReply,
  onUpdateTicketStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | TicketStatus>('ALL');
  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);

  const visibleTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (
        q &&
        !t.userName.toLowerCase().includes(q) &&
        !t.subject.toLowerCase().includes(q) &&
        !t.ticketCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  const activeTicket =
    visibleTickets.find((t) => t.id === selectedTicketId) ?? visibleTickets[0] ?? null;

  const studentAccount = useMemo(
    () => (activeTicket ? users.find((u) => u.userId === activeTicket.userId) ?? null : null),
    [activeTicket, users],
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyBody.trim()) return;
    setSending(true);
    try {
      await onSendSupportReply(activeTicket, replyBody.trim());
      if (activeTicket.status === 'Submitted') {
        await onUpdateTicketStatus(activeTicket, 'In Progress');
      }
      setReplyBody('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
      {/* Column 1: Ticket Inbox */}
      <section className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">Support Tickets ({visibleTickets.length})</h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TicketStatus)}
            aria-label="Filter tickets by status"
            className="h-8 px-2 rounded-lg border border-slate-200 text-xs text-slate-700"
          >
            <option value="ALL">All</option>
            <option value="Submitted">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        <div className="space-y-2 overflow-y-auto max-h-[500px] pr-1">
          {visibleTickets.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No support tickets found.</p>
          ) : (
            visibleTickets.map((t) => {
              const isSelected = activeTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTicket(t.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#C9A227] bg-amber-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{t.userName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        t.status === 'Resolved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : t.status === 'In Progress'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 mt-1 truncate">{t.subject}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {t.ticketCode} &bull; {t.lastMessagePreview}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Column 2: Active Conversation Thread */}
      <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
        {!activeTicket ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 py-12">
            <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-700">Select a Ticket to Respond</p>
          </div>
        ) : (
          <>
            <div className="pb-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{activeTicket.subject}</p>
                <p className="text-[11px] text-slate-500">
                  {activeTicket.ticketCode} &bull; {activeTicket.category}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeTicket.status !== 'Resolved' && (
                  <button
                    type="button"
                    onClick={() => void onUpdateTicketStatus(activeTicket, 'Resolved')}
                    className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Resolved</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2.5 max-h-[340px]">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <p className="font-semibold text-slate-900 mb-1">Initial Issue Description</p>
                <p>{activeTicket.description}</p>
              </div>
              {ticketMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-xl text-xs max-w-[85%] ${
                    msg.senderRole === 'support'
                      ? 'ml-auto bg-[#1E232A] text-white'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  <p className="text-[10px] opacity-75 mb-0.5 font-semibold">{msg.senderName}</p>
                  <p>{msg.body}</p>
                </div>
              ))}
            </div>

            {/* Quick Replies */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {QUICK_REPLIES.map((qr, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReplyBody(qr)}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-amber-50 text-[10px] text-slate-700 font-medium cursor-pointer truncate max-w-[200px]"
                  >
                    Quick Reply #{i + 1}
                  </button>
                ))}
              </div>
              <form onSubmit={(e) => void handleSend(e)} className="flex gap-2">
                <input
                  type="text"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Write official support reply..."
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#C9A227]"
                />
                <button
                  type="submit"
                  disabled={sending || !replyBody.trim()}
                  className="h-9 px-4 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </>
        )}
      </section>

      {/* Column 3: Student Account Summary */}
      <section className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Student Context</h2>
        {activeTicket ? (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-[#F8F9FB] border border-slate-200 space-y-1">
              <p className="font-bold text-slate-900">{activeTicket.userName}</p>
              <p className="text-slate-600 flex items-center gap-1.5 break-all">
                <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                <span>{studentAccount?.email || 'Verified EduCash Member'}</span>
              </p>
              {studentAccount?.phone && (
                <a
                  href={`tel:+91${studentAccount.phone}`}
                  className="text-slate-700 font-medium flex items-center gap-1.5 hover:text-[#9E7B16] tabular-nums"
                >
                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>+91 {studentAccount.phone}</span>
                </a>
              )}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-500">Enrolled Tier</span>
                <span className="font-semibold text-slate-900">
                  {studentAccount ? getTierById(studentAccount.tierId).name : 'Active Learner'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Referrals</span>
                <span className="font-semibold text-slate-900">
                  {studentAccount?.totalReferrals ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Withdrawals</span>
                <span className="font-semibold text-emerald-700">
                  {studentAccount?.withdrawalUnlocked ? 'Unlocked' : 'Locked (<2 refs)'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Priority</span>
                <span className="font-semibold text-[#9E7B16]">{activeTicket.priority}</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Select a ticket to inspect learner details.</p>
        )}
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Learner Tracking Full Page                                                 */
/* -------------------------------------------------------------------------- */

export const AdminLearnersView: React.FC<{
  users: UserAccount[];
  courses: AdminCourseRecord[];
  searchQuery: string;
  onCreateSponsoredUser?: (params: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    tierId: TierId;
  }) => Promise<{ account: UserAccount; grantOrderId: string }>;
}> = ({ users, courses, searchQuery, onCreateSponsoredUser }) => {
  const [packFilter, setPackFilter] = useState<'ALL' | 1 | 2 | 3 | 4 | 5>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [tierId, setTierId] = useState<TierId>('pro');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [createdBanner, setCreatedBanner] = useState<{
    fullName: string;
    email: string;
    packName: string;
    price: number;
    referralCode: string;
    grantOrderId: string;
  } | null>(null);

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setShowPassword(false);
    setTierId('pro');
    setFormError('');
  };

  const handleOpenModal = () => {
    resetForm();
    setModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateSponsoredUser || submitting) return;
    setFormError('');

    const nameErr = validateFullName(fullName);
    if (nameErr) {
      setFormError(nameErr);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Enter a valid email address for the learner.');
      return;
    }

    if (phone.trim()) {
      const phoneErr = validateIndianPhone(phone);
      if (phoneErr) {
        setFormError(phoneErr);
        return;
      }
    }

    const passErr = validatePasswordUpdate(password, password);
    if (passErr) {
      setFormError(passErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await onCreateSponsoredUser({
        fullName: fullName.trim(),
        email: cleanEmail,
        phone: phone.trim() || undefined,
        password,
        tierId,
      });
      const grantedTier = getTierById(res.account.tierId);
      setCreatedBanner({
        fullName: res.account.fullName,
        email: res.account.email,
        packName: grantedTier.packName,
        price: grantedTier.packagePrice,
        referralCode: res.account.referralCode,
        grantOrderId: res.grantOrderId,
      });
      setModalOpen(false);
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create sponsored learner account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const rows = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return buildLearnerProgressRows(users, courses).filter((r) => {
      if (packFilter !== 'ALL' && r.tierNumber !== packFilter) return false;
      if (
        q &&
        !r.fullName.toLowerCase().includes(q) &&
        !r.email.toLowerCase().includes(q) &&
        !r.phone.toLowerCase().includes(q) &&
        !r.currentCourseTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, courses, packFilter, localSearch, searchQuery]);

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 mr-1">Pack Tier:</span>
          {(['ALL', 1, 2, 3, 4, 5] as const).map((val) => (
            <button
              key={String(val)}
              type="button"
              onClick={() => setPackFilter(val)}
              className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                packFilter === val ? 'bg-[#C9A227] text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {val === 'ALL' ? 'All Tiers' : `Tier ${val}`}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter learners..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-xs text-slate-800"
            />
          </div>
          {onCreateSponsoredUser && (
            <button
              type="button"
              onClick={handleOpenModal}
              data-testid="open-add-sponsored-user-btn"
              className="h-9 px-3.5 rounded-lg bg-[#C9A227] hover:bg-[#B28D1D] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Sponsored User</span>
            </button>
          )}
        </div>
      </div>

      {createdBanner && (
        <div
          data-testid="sponsored-user-created-banner"
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-start justify-between gap-3 text-xs text-emerald-900"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Sponsored Account Activated: {createdBanner.fullName} ({createdBanner.email})
              </p>
              <p className="text-emerald-800 mt-0.5">
                {createdBanner.packName} ({formatWholeRupees(createdBanner.price)} value) unlocked •
                Referral Code: <span className="font-mono font-bold">{createdBanner.referralCode}</span> •
                Grant ID: <span className="font-mono">{createdBanner.grantOrderId}</span>. Ready for direct Email &amp; Password sign-in.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreatedBanner(null)}
            aria-label="Dismiss notice"
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <th className="py-2.5 pr-2">Learner Name</th>
              <th className="py-2.5 px-2">Email ID &amp; Mobile Number</th>
              <th className="py-2.5 px-2">Enrollment Status</th>
              <th className="py-2.5 px-2">Joined Date</th>
              <th className="py-2.5 px-2">Current Course</th>
              <th className="py-2.5 px-2">Progress</th>
              <th className="py-2.5 px-2">Quiz Score</th>
              <th className="py-2.5 px-2">Referrals</th>
              <th className="py-2.5 pl-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {rows.map((r) => (
              <tr key={r.userId} className="hover:bg-slate-50/70">
                <td className="py-3 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                  {r.fullName}
                </td>
                <td className="py-3 px-2 whitespace-nowrap">
                  <div className="flex flex-col gap-0.5 text-[11px]">
                    <a
                      href={`mailto:${r.email}`}
                      className="inline-flex items-center gap-1.5 text-slate-700 hover:text-[#9E7B16]"
                    >
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{r.email || '—'}</span>
                    </a>
                    {r.phone && r.phone !== '0000000000' ? (
                      <a
                        href={`tel:+91${r.phone}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-[#9E7B16] tabular-nums"
                      >
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>+91 {r.phone}</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">Not provided</span>
                    )}
                  </div>
                </td>
                <td className="py-3 px-2 whitespace-nowrap">
                  <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-medium">
                    {r.enrollmentStatus}
                  </span>
                </td>
                <td className="py-3 px-2 text-slate-600 whitespace-nowrap tabular-nums">
                  {r.joinedDateLabel}
                </td>
                <td className="py-3 px-2 text-slate-700 max-w-[160px]">{r.currentCourseTitle}</td>
                <td className="py-3 px-2">
                  <div className="flex items-center gap-1.5">
                    <div className="w-12 h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C9A227]"
                        style={{ width: `${r.progressPercent}%` }}
                      />
                    </div>
                    <span className="font-semibold text-slate-700">{r.progressPercent}%</span>
                  </div>
                </td>
                <td className="py-3 px-2 font-medium text-slate-800">{r.quizScorePercent}%</td>
                <td className="py-3 px-2 font-semibold text-slate-800">{r.totalReferrals}</td>
                <td className="py-3 pl-2 text-right whitespace-nowrap">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      r.status === 'Completed'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-sponsored-user-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-[#FAFBFC]">
              <div>
                <h2
                  id="add-sponsored-user-title"
                  className="text-sm font-bold text-slate-900 flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[#B28D1D]" />
                  Add Sponsored User (Free Pack Grant)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Create login credentials &amp; unlock a pack at ₹0 without signing out of Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-3.5 text-xs">
              <div className="rounded-lg bg-amber-50 border border-amber-200/80 px-3 py-2 text-[11px] text-amber-900">
                Grants immediate course &amp; referral access with ₹0 FamGateway charge (logged as Admin Grant, excluded from revenue totals).
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Learner Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  data-testid="sponsor-fullname-input"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="learner@example.com"
                  data-testid="sponsor-email-input"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mobile Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit Indian mobile number"
                  data-testid="sponsor-phone-input"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Login Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars with letter & number"
                    data-testid="sponsor-password-input"
                    className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skill Pack Tier to Unlock
                </label>
                <select
                  value={tierId}
                  onChange={(e) => setTierId(e.target.value as TierId)}
                  data-testid="sponsor-tier-select"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-900 font-medium"
                >
                  {COMMISSION_TIERS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.packName} ({formatWholeRupees(t.packagePrice)} • {t.commissionPercent}% Commission)
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <p
                  data-testid="sponsor-form-error"
                  className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                >
                  {formError}
                </p>
              )}

              <div className="pt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="sponsor-submit-btn"
                  className="h-9 px-4 rounded-lg bg-[#C9A227] hover:bg-[#B28D1D] disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Creating Account...' : 'Create & Unlock Pack'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* Broadcast & Announcements Full Page                                        */
/* -------------------------------------------------------------------------- */

export const AdminBroadcastsView: React.FC<{
  broadcasts: BroadcastItem[];
  onPublishBroadcast: (params: {
    tag: BroadcastTag;
    title: string;
    body: string;
    targetAudience?: string;
  }) => Promise<void>;
  onDeleteBroadcast: (broadcastId: string) => Promise<void>;
}> = ({ broadcasts, onPublishBroadcast, onDeleteBroadcast }) => {
  const [tag, setTag] = useState<BroadcastTag>('ANNOUNCEMENT');
  const [targetAudience, setTargetAudience] = useState('All Affiliates');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [publishing, setPublishing] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2 || body.trim().length < 2) return;
    setPublishing(true);
    try {
      await onPublishBroadcast({ tag, title: title.trim(), body: body.trim(), targetAudience });
      setTitle('');
      setBody('');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#C9A227]" />
          <h2 className="text-[15px] font-bold text-slate-900">Compose Official Broadcast</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category Tag</label>
            <select
              value={tag}
              onChange={(e) => setTag(e.target.value as BroadcastTag)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
            >
              <option value="ANNOUNCEMENT">ANNOUNCEMENT</option>
              <option value="RESOURCE UPDATE">RESOURCE UPDATE</option>
              <option value="PAYOUT NOTICE">PAYOUT NOTICE</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Audience</label>
            <select
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-900"
            >
              <option value="All Affiliates">All Affiliates</option>
              <option value="All Learners">All Learners</option>
              <option value="Tier 4 & 5">Tier 4 &amp; 5</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Year-End 15% Passive Bonus Notice"
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Message Body</label>
          <textarea
            rows={4}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Broadcast message visible to all users..."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900"
          />
        </div>

        <button
          type="submit"
          disabled={publishing}
          className="w-full h-9 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold cursor-pointer"
        >
          {publishing ? 'Publishing...' : 'Publish Live Broadcast'}
        </button>
      </form>

      <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-[15px] font-bold text-slate-900 mb-3">
          Published Broadcasts ({broadcasts.length})
        </h2>
        <div className="space-y-3">
          {broadcasts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No broadcasts published yet.</p>
          ) : (
            broadcasts.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-xl border border-slate-200 bg-[#F8F9FB] flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-[#8A680E] text-[10px] font-bold">
                      {b.tag}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {b.targetAudience || 'All Affiliates'}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 mt-1.5">{b.title}</p>
                  <p className="text-xs text-slate-600 mt-1">{b.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteBroadcast(b.id)}
                  aria-label={`Delete broadcast ${b.title}`}
                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Leaderboard & Bonus Page                                                   */
/* -------------------------------------------------------------------------- */

export const AdminLeaderboardBonusView: React.FC<{
  users: UserAccount[];
  orders: PurchaseOrderRecord[];
  overrides: Record<string, AffiliateOverrideRecord>;
  onSaveOverride: (params: {
    userId: string;
    customDirectBonusPercent: number;
    customBonusInr: number;
    flagStatus: 'Active' | 'Flagged' | 'Hold';
    notes?: string;
  }) => Promise<void>;
}> = ({ users, orders, overrides, onSaveOverride }) => {
  const ranked = useMemo(() => {
    return users
      .map((u) => {
        const directInr = orders
          .filter((o) => o.referredBy === u.userId)
          .reduce((s, o) => s + o.affiliateCommission, 0);
        const passiveInr = orders
          .filter((o) => o.passiveReferrerUid === u.userId)
          .reduce((s, o) => s + o.passiveOverrideCommission, 0);
        const bonusInr = overrides[u.userId]?.customBonusInr ?? 0;
        const totalInr = directInr + passiveInr + bonusInr;
        return { user: u, totalInr, bonusInr };
      })
      .sort((a, b) => b.user.totalReferrals - a.user.totalReferrals || b.totalInr - a.totalInr);
  }, [users, orders, overrides]);

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-[#C9A227]" />
          <h2 className="text-[15px] font-bold text-slate-900">
            Top Affiliates Leaderboard &amp; Performance Bonus Pool
          </h2>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <th className="py-2.5 pr-3">Rank</th>
              <th className="py-2.5 px-3">Partner</th>
              <th className="py-2.5 px-3">Tier</th>
              <th className="py-2.5 px-3">Referrals</th>
              <th className="py-2.5 px-3">Attributed + Bonus (₹)</th>
              <th className="py-2.5 pl-3 text-right">Quick Reward</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {ranked.map((row, idx) => (
              <tr key={row.user.userId} className="hover:bg-slate-50/70">
                <td className="py-3 pr-3 font-bold text-[#9E7B16]">#{idx + 1}</td>
                <td className="py-3 px-3 font-semibold text-slate-900">{row.user.fullName}</td>
                <td className="py-3 px-3 text-slate-600">{getTierById(row.user.tierId).name}</td>
                <td className="py-3 px-3 font-bold text-slate-900 tabular-nums">
                  {row.user.totalReferrals}
                </td>
                <td className="py-3 px-3 font-bold text-slate-900 tabular-nums">
                  {formatWholeRupees(row.totalInr)}
                </td>
                <td className="py-3 pl-3 text-right">
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveOverride({
                        userId: row.user.userId,
                        customDirectBonusPercent:
                          overrides[row.user.userId]?.customDirectBonusPercent ?? 0,
                        customBonusInr: row.bonusInr + 500,
                        flagStatus: overrides[row.user.userId]?.flagStatus ?? 'Active',
                        notes: 'Leaderboard ₹500 milestone bonus',
                      })
                    }
                    className="h-7 px-3 rounded-md bg-[#C9A227] hover:bg-[#B48E1B] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    + ₹500 Bonus
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* Admin Platform Settings                                                    */
/* -------------------------------------------------------------------------- */

export const AdminSettingsView: React.FC<{
  settings: AdminGlobalSettings;
  onSaveSettings: (
    next: Omit<AdminGlobalSettings, 'updatedAtIso' | 'updatedByUid'>,
  ) => Promise<void>;
}> = ({ settings, onSaveSettings }) => {
  const [aiAutoQuizEnabled, setAiAutoQuizEnabled] = useState(settings.aiAutoQuizEnabled);
  const [minWithdrawalInr, setMinWithdrawalInr] = useState(settings.minWithdrawalInr);
  const [referralsRequired, setReferralsRequired] = useState(settings.referralsRequiredToUnlock);
  const [passiveOverridePercent, setPassiveOverridePercent] = useState(
    settings.passiveOverridePercent,
  );
  const [maintenanceBanner, setMaintenanceBanner] = useState(settings.maintenanceBanner);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordLinked, setPasswordLinked] = useState(() => hasEmailPasswordProvider());
  const [passwordStatus, setPasswordStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const signedInEmail = auth.currentUser?.email ?? '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedToast(false);
    try {
      await onSaveSettings({
        aiAutoQuizEnabled,
        minWithdrawalInr,
        referralsRequiredToUnlock: referralsRequired,
        passiveOverridePercent,
        maintenanceBanner,
      });
      setSavedToast(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    const err = validatePasswordUpdate(newPassword, confirmPassword);
    if (err) {
      setPasswordStatus({ ok: false, text: err });
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await setOrUpdateAccountPassword(newPassword);
      setPasswordLinked(true);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus({ ok: true, text: res.message });
    } catch (error) {
      setPasswordStatus({
        ok: false,
        text: error instanceof Error ? error.message : 'Unable to update login password.',
      });
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSendAdminResetEmail = async () => {
    setPasswordStatus(null);
    if (!signedInEmail) {
      setPasswordStatus({ ok: false, text: 'No active Admin email session detected.' });
      return;
    }
    setPasswordBusy(true);
    try {
      await sendPasswordResetEmail(auth, signedInEmail);
      setPasswordStatus({
        ok: true,
        text: `Password setup/reset email sent to ${signedInEmail}. Check Inbox or Spam.`,
      });
    } catch (error) {
      setPasswordStatus({
        ok: false,
        text: error instanceof Error ? error.message : 'Unable to send reset email.',
      });
    } finally {
      setPasswordBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-[#C9A227]" />
          <h2 className="text-base font-bold text-slate-900">EduCash Platform Rules &amp; AI Settings</h2>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F8F9FB] border border-slate-200">
          <div>
            <p className="text-xs font-bold text-slate-900">AI Automated Quiz Engine</p>
            <p className="text-[11px] text-slate-500">
              Automatically generate module practice quizzes across published courses
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={aiAutoQuizEnabled}
            onClick={() => setAiAutoQuizEnabled((p) => !p)}
            className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
              aiAutoQuizEnabled ? 'bg-[#C9A227]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                aiAutoQuizEnabled ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Min Withdrawal (₹)
            </label>
            <input
              type="number"
              min={1}
              max={50000}
              value={minWithdrawalInr}
              onChange={(e) => setMinWithdrawalInr(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Referrals Unlock Gate
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={referralsRequired}
              onChange={(e) => setReferralsRequired(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Passive T1 Override (%)
            </label>
            <input
              type="number"
              min={0}
              max={10}
              value={passiveOverridePercent}
              onChange={(e) => setPassiveOverridePercent(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Optional Portal Notice Banner
          </label>
          <input
            type="text"
            value={maintenanceBanner}
            onChange={(e) => setMaintenanceBanner(e.target.value)}
            placeholder="Leave blank unless announcing scheduled maintenance..."
            className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-900"
          />
        </div>

        {savedToast && (
          <p className="text-xs font-semibold text-emerald-700">Platform settings saved.</p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      <form
        onSubmit={(e) => void handleSaveAdminPassword(e)}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C9A227]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Admin Email &amp; Password Login
              </h2>
              <p className="text-[11px] text-slate-500">
                Set or update a password so you can sign in with Email &amp; Password in addition to Google Sign-In.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              passwordLinked
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <KeyRound className="w-3 h-3" />
            <span>{passwordLinked ? 'Password Enabled' : 'Google-Only (Not Set)'}</span>
          </span>
        </div>

        {signedInEmail && (
          <div className="px-3.5 py-2.5 rounded-lg bg-[#F8F9FB] border border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">Signed-in Admin Account</span>
            <span className="font-semibold text-slate-900">{signedInEmail}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="admin-new-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {passwordLinked ? 'New Password' : 'Create Login Password'}
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-new-password"
                type={showAdminPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars (letters + numbers)"
                className="w-full h-9 pl-8 pr-9 rounded-lg border border-slate-300 text-xs text-slate-900 focus:border-[#C9A227] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowAdminPassword((p) => !p)}
                aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-confirm-password"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-confirm-password"
                type={showAdminPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-300 text-xs text-slate-900 focus:border-[#C9A227] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {passwordStatus && (
          <p
            role="status"
            className={`text-xs font-semibold ${
              passwordStatus.ok ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {passwordStatus.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={passwordBusy}
            onClick={() => void handleSendAdminResetEmail()}
            className="h-9 px-3.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Send Password Reset Email</span>
          </button>

          <button
            type="submit"
            disabled={passwordBusy}
            className="h-9 px-4 rounded-lg bg-[#C9A227] hover:bg-[#B48E1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>
              {passwordBusy
                ? 'Saving Password...'
                : passwordLinked
                  ? 'Update Password'
                  : 'Set Login Password'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};

