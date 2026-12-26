import React, { useState } from 'react';
import {
  CheckCircle2,
  FolderUp,
  Megaphone,
  Send,
  ShieldCheck,
  Ticket,
  Trash2,
} from 'lucide-react';
import type {
  BroadcastItem,
  BroadcastTag,
  HubResourceItem,
  ResourceCategory,
  SupportTicketItem,
  TicketMessageItem,
  TicketStatus,
} from '../../services/educashRealtime';
import {
  COMMISSION_TIERS,
  DASHBOARD_COURSES,
  formatWholeRupees,
  type PurchaseOrderRecord,
  type TierId,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../../utils/affiliateEngine';
import { PROMO_RESOURCE_SLOTS } from '../../utils/affiliateDashboardData';

interface AdminPanelViewProps {
  adminUid: string;
  broadcasts: BroadcastItem[];
  tickets: SupportTicketItem[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  ticketMessages: TicketMessageItem[];
  resources: HubResourceItem[];
  orders: PurchaseOrderRecord[];
  withdrawals: WithdrawalRecord[];
  adminReferralCode: string;
  onSimulatePurchase: (params: {
    buyerName: string;
    packId: TierId;
    referralCodeInput: string;
  }) => { ok: boolean; message: string };
  onUpdateWithdrawalStatus: (withdrawalId: string, status: WithdrawalStatus) => Promise<void>;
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
    kind: 'pdf' | 'banner' | 'swipe' | 'link';
    filename?: string;
    url?: string;
    sections?: string[];
    published: boolean;
  }) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  broadcasts,
  tickets,
  selectedTicketId,
  onSelectTicket,
  ticketMessages,
  resources,
  orders,
  withdrawals,
  adminReferralCode,
  onSimulatePurchase,
  onUpdateWithdrawalStatus,
  onPublishBroadcast,
  onDeleteBroadcast,
  onUpdateTicketStatus,
  onSendSupportReply,
  onSaveResource,
  onDeleteResource,
}) => {
  const [adminTab, setAdminTab] = useState<'broadcasts' | 'tickets' | 'resources' | 'ledger'>('broadcasts');

  // Broadcast form
  const [bTag, setBTag] = useState<BroadcastTag>('ANNOUNCEMENT');
  const [bTitle, setBTitle] = useState('');
  const [bBody, setBBody] = useState('');
  const [bFeedback, setBFeedback] = useState<string | null>(null);
  const [publishingBcast, setPublishingBcast] = useState(false);

  // Ticket reply
  const [supportReply, setSupportReply] = useState('');
  const [ticketFilter, setTicketFilter] = useState<'ALL' | TicketStatus>('ALL');

  // Resource Hub form
  const [resSlotKey, setResSlotKey] = useState<string>(PROMO_RESOURCE_SLOTS[0].slotKey);
  const [resCourseId, setResCourseId] = useState<string>('full-stack-web');
  const [resTitle, setResTitle] = useState('');
  const [resFilename, setResFilename] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resSectionsText, setResSectionsText] = useState('');
  const [resPublished, setResPublished] = useState(true);
  const [resFeedback, setResFeedback] = useState<string | null>(null);
  const [savingResource, setSavingResource] = useState(false);

  // Founder QA Order Simulator & Withdrawal Queue state
  const [simBuyerName, setSimBuyerName] = useState('');
  const [simPackId, setSimPackId] = useState<TierId>('standard');
  const [simAttribution, setSimAttribution] = useState<'referred' | 'direct'>('referred');
  const [simFeedback, setSimFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [updatingWdId, setUpdatingWdId] = useState<string | null>(null);

  const totalFounderFund = orders.reduce((sum, o) => sum + o.founderFundAmount, 0);
  const totalRevenue = orders.reduce((sum, o) => sum + o.packagePrice, 0);
  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'Processing').length;

  const selectedTicket =
    tickets.find((t) => t.id === selectedTicketId) ?? tickets[0] ?? null;
  const visibleTickets =
    ticketFilter === 'ALL'
      ? tickets
      : tickets.filter((t) => t.status === ticketFilter);

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBFeedback(null);
    if (bTitle.trim().length < 2 || bBody.trim().length < 2) {
      setBFeedback('Enter both a title and broadcast message body.');
      return;
    }
    setPublishingBcast(true);
    try {
      await onPublishBroadcast({ tag: bTag, title: bTitle, body: bBody });
      setBTitle('');
      setBBody('');
      setBFeedback('Broadcast published live to all user Chats.');
    } catch (err) {
      setBFeedback(err instanceof Error ? err.message : 'Failed to publish broadcast.');
    } finally {
      setPublishingBcast(false);
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !supportReply.trim()) return;
    await onSendSupportReply(selectedTicket, supportReply);
    setSupportReply('');
  };

  const handleSaveResourceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setResFeedback(null);
    if (resTitle.trim().length < 2) {
      setResFeedback('Enter a resource title (minimum 2 characters).');
      return;
    }

    const promoSlot = PROMO_RESOURCE_SLOTS.find((s) => s.slotKey === resSlotKey);
    const category: ResourceCategory = promoSlot ? promoSlot.category : 'course_resource';
    const kind: 'pdf' | 'banner' | 'swipe' | 'link' = promoSlot
      ? promoSlot.kind === 'banners'
        ? 'banner'
        : promoSlot.kind === 'swipes'
          ? 'swipe'
          : 'pdf'
      : resUrl.trim()
        ? 'link'
        : 'pdf';

    const sections = resSectionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 25);

    const existingForSlot = resources.find((r) => r.slotKey === resSlotKey);

    setSavingResource(true);
    try {
      await onSaveResource({
        id: existingForSlot?.id,
        slotKey: resSlotKey,
        category,
        courseId: promoSlot ? undefined : resCourseId,
        title: resTitle.trim(),
        filename: resFilename.trim() || `${resSlotKey}.pdf`,
        url: resUrl.trim() || undefined,
        sections: sections.length > 0 ? sections : undefined,
        kind,
        published: resPublished,
      });
      setResFeedback('Resource saved and synced live.');
    } catch (err) {
      setResFeedback(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setSavingResource(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Founder Admin Panel
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Publish Broadcasts, resolve Support Tickets, and manage the Resource Hub in real time.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Admin Panel Sections"
          className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#0E1529] border border-slate-200 dark:border-[#D4AF37]/30"
        >
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'broadcasts'}
            onClick={() => setAdminTab('broadcasts')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              adminTab === 'broadcasts'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Broadcasts ({broadcasts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'tickets'}
            onClick={() => setAdminTab('tickets')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              adminTab === 'tickets'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Support Queue ({tickets.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'resources'}
            onClick={() => setAdminTab('resources')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              adminTab === 'resources'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Resource Hub ({resources.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={adminTab === 'ledger'}
            onClick={() => setAdminTab('ledger')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              adminTab === 'ledger'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Payouts &amp; Ledger ({pendingWithdrawalsCount})
          </button>
        </div>
      </div>

      {/* TAB 1: BROADCAST COMPOSER */}
      {adminTab === 'broadcasts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateBroadcast}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#D4AF37]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Compose Official Broadcast
              </h2>
            </div>

            <div>
              <label htmlFor="admin-bcast-tag" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Category Tag
              </label>
              <select
                id="admin-bcast-tag"
                value={bTag}
                onChange={(e) => setBTag(e.target.value as BroadcastTag)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              >
                <option value="ANNOUNCEMENT">ANNOUNCEMENT</option>
                <option value="RESOURCE UPDATE">RESOURCE UPDATE</option>
                <option value="PAYOUT NOTICE">PAYOUT NOTICE</option>
              </select>
            </div>

            <div>
              <label htmlFor="admin-bcast-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Headline
              </label>
              <input
                id="admin-bcast-title"
                type="text"
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                placeholder="e.g. Weekly Payout Batch Notice"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="admin-bcast-body" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Message Body
              </label>
              <textarea
                id="admin-bcast-body"
                rows={4}
                value={bBody}
                onChange={(e) => setBBody(e.target.value)}
                placeholder="Write announcement for all EduCash learners & affiliates..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
            </div>

            {bFeedback && (
              <p className="text-xs font-medium text-[#9A740D] dark:text-[#F3DC8B]">{bFeedback}</p>
            )}

            <button
              type="submit"
              disabled={publishingBcast}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer"
            >
              {publishingBcast ? 'Publishing...' : 'Publish to Broadcast Channel'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Published Broadcasts ({broadcasts.length})
            </h2>
            {broadcasts.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No broadcasts published yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {broadcasts.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-[#D4AF37]/25 p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-[#D4AF37]">{b.tag}</span>
                      <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                        {b.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{b.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteBroadcast(b.id)}
                      aria-label={`Delete broadcast ${b.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUPPORT TICKET QUEUE */}
      {adminTab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#D4AF37]" />
                <span>Ticket Queue</span>
              </h2>
              <select
                value={ticketFilter}
                onChange={(e) => setTicketFilter(e.target.value as 'ALL' | TicketStatus)}
                aria-label="Filter ticket status"
                className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              >
                <option value="ALL">All Status</option>
                <option value="Submitted">Submitted</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            {visibleTickets.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No support tickets in this view.
              </p>
            ) : (
              <div className="space-y-2 max-h-[450px] overflow-y-auto">
                {visibleTickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTicket(t.id)}
                    className={`w-full text-left rounded-xl p-3 border cursor-pointer ${
                      selectedTicket?.id === t.id
                        ? 'bg-[#D4AF37]/10 border-[#D4AF37]'
                        : 'bg-slate-50 dark:bg-[#0B0E14] border-slate-200 dark:border-[#242E42]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {t.ticketCode} &bull; {t.userName}
                      </span>
                      <span className="text-[10px] font-bold text-[#D4AF37]">{t.status}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300 truncate">
                      {t.subject}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-5 space-y-4">
            {!selectedTicket ? (
              <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                Select a support ticket from the queue to inspect and reply.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-[#242E42]">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {selectedTicket.ticketCode}: {selectedTicket.subject}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      From {selectedTicket.userName} &bull; {selectedTicket.category}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(['Submitted', 'In Progress', 'Resolved'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateTicketStatus(selectedTicket, st)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          selectedTicket.status === st
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#0B0E14]'
                            : 'bg-slate-50 dark:bg-[#0B0E14] border-slate-200 dark:border-[#242E42] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedTicket.attachmentDataUrl && (
                  <img
                    src={selectedTicket.attachmentDataUrl}
                    alt={selectedTicket.attachmentName || 'User attachment'}
                    className="max-h-40 rounded-xl border border-[#D4AF37]/30 object-contain"
                  />
                )}

                <div className="space-y-2.5 max-h-[260px] overflow-y-auto">
                  {ticketMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3 text-xs border ${
                        m.senderRole === 'support'
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37]/40 ml-6'
                          : 'bg-slate-50 dark:bg-[#0B0E14] border-slate-200 dark:border-[#242E42] mr-6'
                      }`}
                    >
                      <p className="font-bold text-slate-900 dark:text-white mb-0.5">
                        {m.senderRole === 'support' ? 'Support Team' : m.senderName}
                      </p>
                      <p className="text-slate-700 dark:text-slate-200">{m.body}</p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendAdminReply} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={supportReply}
                    onChange={(e) => setSupportReply(e.target.value)}
                    placeholder={`Reply to ${selectedTicket.userName}...`}
                    aria-label="Support team reply"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Reply</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RESOURCE & MARKETING HUB */}
      {adminTab === 'resources' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleSaveResourceForm}
            className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <FolderUp className="w-4 h-4 text-[#D4AF37]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Publish Promo Tool or Course Resource
              </h2>
            </div>

            <div>
              <label htmlFor="res-slot" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Target Resource Slot
              </label>
              <select
                id="res-slot"
                value={resSlotKey}
                onChange={(e) => setResSlotKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              >
                {PROMO_RESOURCE_SLOTS.map((slot) => (
                  <option key={slot.slotKey} value={slot.slotKey}>
                    Promo Tool: {slot.title}
                  </option>
                ))}
                <option value="course_custom_pdf">Course Resource PDF / Link</option>
              </select>
            </div>

            {resSlotKey === 'course_custom_pdf' && (
              <div>
                <label htmlFor="res-course" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Course Track
                </label>
                <select
                  id="res-course"
                  value={resCourseId}
                  onChange={(e) => setResCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
                >
                  {DASHBOARD_COURSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="res-title" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Resource Title
              </label>
              <input
                id="res-title"
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="e.g. EduCash Q1 Course Brochure PDF"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="res-file" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Download Filename
                </label>
                <input
                  id="res-file"
                  type="text"
                  value={resFilename}
                  onChange={(e) => setResFilename(e.target.value)}
                  placeholder="EduCash-Brochure.pdf"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="res-url" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  External PDF/Asset URL (Optional)
                </label>
                <input
                  id="res-url"
                  type="url"
                  value={resUrl}
                  onChange={(e) => setResUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="res-sections" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                PDF Content Lines / Swipe Copy (One line per paragraph)
              </label>
              <textarea
                id="res-sections"
                rows={4}
                value={resSectionsText}
                onChange={(e) => setResSectionsText(e.target.value)}
                placeholder="Paste brochure highlights, swipe text copy, or checklist steps..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={resPublished}
                onChange={(e) => setResPublished(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              <span>Publish immediately to all users</span>
            </label>

            {resFeedback && (
              <p className="text-xs font-medium text-[#9A740D] dark:text-[#F3DC8B]">{resFeedback}</p>
            )}

            <button
              type="submit"
              disabled={savingResource}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer"
            >
              {savingResource ? 'Saving Resource...' : 'Save & Publish Resource'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Resource Hub Inventory ({resources.length})
            </h2>

            {resources.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No resources published yet. Users clicking un-uploaded Promo Tool slots see &ldquo;Resource not uploaded yet. Check back soon.&rdquo;
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {r.title}
                        </span>
                        {r.published && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Live
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Slot: {r.slotKey} &bull; {r.kind.toUpperCase()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteResource(r.id)}
                      aria-label={`Delete resource ${r.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: FOUNDER PAYOUTS & ORDER ROUTING LEDGER */}
      {adminTab === 'ledger' && (
        <div className="space-y-5">
          {/* Founder Protected Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Gross Package Revenue
              </p>
              <p
                className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatWholeRupees(totalRevenue)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Protected Founder Fund (29%–100%)
              </p>
              <p
                className="mt-1 text-2xl font-bold text-[#9A740D] dark:text-[#F3DC8B] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatWholeRupees(totalFounderFund)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/40 p-4">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Pending Payout Requests
              </p>
              <p
                className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {pendingWithdrawalsCount}
              </p>
            </div>
          </div>

          {/* Affiliate Withdrawal Approval Queue */}
          <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242E42]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Partner Withdrawal Queue ({withdrawals.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Approve UPI ID or Bank Transfer (IMPS/NEFT) payout requests or mark failures.
              </p>
            </div>

            {withdrawals.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No withdrawal requests queued yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0E14] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#242E42]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Partner</th>
                      <th className="px-4 py-2.5 font-semibold">Amount</th>
                      <th className="px-4 py-2.5 font-semibold">Destination</th>
                      <th className="px-4 py-2.5 font-semibold">Transaction ID</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E2636]">
                    {withdrawals.map((w) => (
                      <tr key={w.id} className="text-slate-800 dark:text-slate-200">
                        <td className="px-4 py-3 whitespace-nowrap font-semibold">
                          {w.userName || w.userId}
                        </td>
                        <td
                          className="px-4 py-3 font-mono font-bold tabular-nums whitespace-nowrap"
                        >
                          {formatWholeRupees(w.amount)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{w.destinationLabel}</td>
                        <td className="px-4 py-3 font-mono whitespace-nowrap">{w.transactionId}</td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold">{w.status}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-right space-x-1.5">
                          <button
                            type="button"
                            disabled={updatingWdId === w.id || w.status === 'Completed'}
                            onClick={async () => {
                              setUpdatingWdId(w.id);
                              try {
                                await onUpdateWithdrawalStatus(w.id, 'Completed');
                              } finally {
                                setUpdatingWdId(null);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mark Completed
                          </button>
                          <button
                            type="button"
                            disabled={updatingWdId === w.id || w.status === 'Failed'}
                            onClick={async () => {
                              setUpdatingWdId(w.id);
                              try {
                                await onUpdateWithdrawalStatus(w.id, 'Failed');
                              } finally {
                                setUpdatingWdId(null);
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mark Failed
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Founder QA Purchase Routing Simulator + Complete Order Ledger */}
          <div className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Order Routing &amp; Founder Fund Ledger ({orders.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify 55%–71% commission splits, 5% Tier-1 passive override deduction, and Direct-to-Founder margin protection.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = onSimulatePurchase({
                  buyerName: simBuyerName.trim() || 'New Learner',
                  packId: simPackId,
                  referralCodeInput: simAttribution === 'referred' ? adminReferralCode : '',
                });
                setSimFeedback({ ok: res.ok, text: res.message });
                if (res.ok) setSimBuyerName('');
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                value={simBuyerName}
                onChange={(e) => setSimBuyerName(e.target.value)}
                placeholder="Buyer Name (e.g. Aarav)"
                aria-label="Buyer Name"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              />
              <select
                value={simPackId}
                onChange={(e) => setSimPackId(e.target.value as TierId)}
                aria-label="Select Package"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              >
                {COMMISSION_TIERS.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.packName} ({formatWholeRupees(tier.packagePrice)})
                  </option>
                ))}
              </select>
              <select
                value={simAttribution}
                onChange={(e) => setSimAttribution(e.target.value as 'referred' | 'direct')}
                aria-label="Attribution Type"
                className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
              >
                <option value="referred">With Referral ({adminReferralCode})</option>
                <option value="direct">Without Referral (Direct Organic)</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E5C76B] text-[#0B0E14] font-bold text-xs cursor-pointer"
              >
                Record QA Order
              </button>
            </form>

            {simFeedback && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  simFeedback.ok ? 'text-[#9A740D] dark:text-[#F3DC8B]' : 'text-rose-500'
                }`}
              >
                {simFeedback.text}
              </p>
            )}

            {orders.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B0E14] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#242E42]">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Order ID</th>
                      <th className="px-3 py-2.5 font-semibold">Package</th>
                      <th className="px-3 py-2.5 font-semibold">Price</th>
                      <th className="px-3 py-2.5 font-semibold">Direct Active</th>
                      <th className="px-3 py-2.5 font-semibold">5% Passive T1</th>
                      <th className="px-3 py-2.5 font-semibold">Founder Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E2636]">
                    {orders.map((order) => (
                      <tr key={order.orderId} className="text-slate-800 dark:text-slate-200">
                        <td className="px-3 py-2.5 font-mono whitespace-nowrap">{order.orderId}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{order.packageName}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                          {formatWholeRupees(order.packagePrice)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                          {formatWholeRupees(order.affiliateCommission)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                          {formatWholeRupees(order.passiveOverrideCommission ?? 0)}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums font-semibold whitespace-nowrap text-[#9A740D] dark:text-[#F3DC8B]">
                          {formatWholeRupees(order.founderFundAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
