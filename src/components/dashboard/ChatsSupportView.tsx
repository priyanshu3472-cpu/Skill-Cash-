import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Ticket,
  X,
} from 'lucide-react';
import type {
  BroadcastItem,
  SupportTicketItem,
  TicketCategory,
  TicketMessageItem,
} from '../../services/educashRealtime';
import { isSafeRasterImageDataUrl } from '../../utils/authValidation';

// Modular channel registry so future modules (e.g., 'meetings') can plug in cleanly.
export type ChatsTabKey = 'broadcast' | 'tickets';

interface ChatsSupportViewProps {
  currentUserId: string;
  currentUserName: string;
  broadcasts: BroadcastItem[];
  tickets: SupportTicketItem[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  ticketMessages: TicketMessageItem[];
  searchQuery?: string;
  initialTab?: ChatsTabKey;
  onCreateTicket: (params: {
    category: TicketCategory;
    subject: string;
    description: string;
    attachmentName?: string;
    attachmentDataUrl?: string;
  }) => Promise<void>;
  onSendTicketReply: (ticket: SupportTicketItem, body: string) => Promise<void>;
}

const TICKET_CATEGORIES: TicketCategory[] = [
  'Affiliate Payout',
  'Course Access',
  'Certificate Issue',
  'Technical/Other',
];

function formatRelativeOrShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) {
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

async function compressImageToSafeDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process attachment image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.65);
        resolve(compressed.slice(0, 265000));
      };
      img.onerror = () => reject(new Error('Unsupported image file.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

const TicketStatusBadge: React.FC<{ status: SupportTicketItem['status'] }> = ({ status }) => {
  if (status === 'Resolved') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shrink-0">
        Resolved
      </span>
    );
  }
  if (status === 'In Progress') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-[#D4AF37]/18 border border-[#D4AF37]/55 text-[#8A6508] dark:text-[#F3DC8B] shrink-0">
        In Progress
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-sky-500/15 border border-sky-400/40 text-sky-700 dark:text-sky-300 shrink-0">
      Submitted
    </span>
  );
};

const TicketLiveStepper: React.FC<{ status: SupportTicketItem['status'] }> = ({ status }) => {
  const stepIndex = status === 'Resolved' ? 2 : status === 'In Progress' ? 1 : 0;
  const steps = ['Submitted', 'In Progress', 'Resolved'] as const;

  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      {steps.map((label, idx) => {
        const isDone = idx < stepIndex || (idx === 2 && status === 'Resolved');
        const isActive = idx === stepIndex && status !== 'Resolved';
        return (
          <React.Fragment key={label}>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`font-semibold ${
                  isDone || isActive
                    ? 'text-[#8A6508] dark:text-[#F3DC8B]'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {label}
              </span>
              {isDone ? (
                <span className="w-4 h-4 rounded-full bg-[#D4AF37] text-[#0B0E14] inline-flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              ) : isActive ? (
                <span
                  className="w-2.5 h-2.5 rounded-full bg-[#E5B84B] shadow-[0_0_8px_rgba(229,184,75,0.8)]"
                  aria-hidden="true"
                />
              ) : null}
            </div>
            {idx < 2 && (
              <div
                className={`h-[2px] flex-1 rounded-full ${
                  idx < stepIndex
                    ? 'bg-[#D4AF37]'
                    : 'bg-slate-200 dark:bg-[#232C3F]'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export const ChatsSupportView: React.FC<ChatsSupportViewProps> = ({
  currentUserId,
  broadcasts,
  tickets,
  selectedTicketId,
  onSelectTicket,
  ticketMessages,
  searchQuery = '',
  initialTab,
  onCreateTicket,
  onSendTicketReply,
}) => {
  const [activeTab, setActiveTab] = useState<ChatsTabKey>(initialTab ?? 'broadcast');
  const [mobileTicketDetailOpen, setMobileTicketDetailOpen] = useState(false);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Raise Ticket Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState<TicketCategory>('Affiliate Payout');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [modalError, setModalError] = useState<string | null>(null);
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Reply input state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredBroadcasts = useMemo(() => {
    if (!normalizedSearch) return broadcasts;
    return broadcasts.filter(
      (b) =>
        b.title.toLowerCase().includes(normalizedSearch) ||
        b.body.toLowerCase().includes(normalizedSearch) ||
        b.tag.toLowerCase().includes(normalizedSearch),
    );
  }, [broadcasts, normalizedSearch]);

  const filteredTickets = useMemo(() => {
    if (!normalizedSearch) return tickets;
    return tickets.filter(
      (t) =>
        t.ticketCode.toLowerCase().includes(normalizedSearch) ||
        t.subject.toLowerCase().includes(normalizedSearch) ||
        t.category.toLowerCase().includes(normalizedSearch) ||
        t.description.toLowerCase().includes(normalizedSearch),
    );
  }, [tickets, normalizedSearch]);

  const activeTicketCount = useMemo(
    () => tickets.filter((t) => t.status !== 'Resolved').length,
    [tickets],
  );

  const selectedTicket =
    filteredTickets.find((t) => t.id === selectedTicketId) ??
    tickets.find((t) => t.id === selectedTicketId) ??
    tickets[0] ??
    null;

  const latestActiveTicket =
    tickets.find((t) => t.status !== 'Resolved') ?? tickets[0] ?? null;
  const resolvedTickets = tickets.filter((t) => t.id !== latestActiveTicket?.id);

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModalError(null);
    try {
      const compressed = await compressImageToSafeDataUrl(file);
      setAttachmentName(file.name);
      setAttachmentDataUrl(compressed);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  };

  const handleSubmitNewTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (subject.trim().length < 3) {
      setModalError('Enter a clear subject (minimum 3 characters).');
      return;
    }
    if (description.trim().length < 5) {
      setModalError('Describe your issue (minimum 5 characters).');
      return;
    }

    setSubmittingTicket(true);
    try {
      await onCreateTicket({
        category,
        subject,
        description,
        attachmentName,
        attachmentDataUrl,
      });
      setSubject('');
      setDescription('');
      setAttachmentName(undefined);
      setAttachmentDataUrl(undefined);
      setModalOpen(false);
      setActiveTab('tickets');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to submit support ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    if (selectedTicket.status === 'Resolved') return;
    setReplyError(null);
    setSendingReply(true);
    try {
      await onSendTicketReply(selectedTicket, replyText);
      setReplyText('');
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Chats Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Chats
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
            Chats &amp; Messages
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] hover:brightness-105 text-[#0B0E14] font-bold text-xs sm:text-[13px] shadow-[0_0_16px_rgba(212,175,55,0.28)] transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span className="sm:hidden">Support Ticket</span>
          <span className="hidden sm:inline">Raise Support Ticket</span>
        </button>
      </div>

      {/* MOBILE VIEW (< lg): Matches Reference Mobile 9:16 Layout */}
      <div className="lg:hidden space-y-4">
        {/* Strictly TWO Tabs Only: Broadcast | Support Tickets (N) */}
        <div
          role="tablist"
          aria-label="Chats Channels"
          className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0E1529] border border-slate-200 dark:border-[#D4AF37]/25"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'broadcast'}
            onClick={() => {
              setActiveTab('broadcast');
              setMobileTicketDetailOpen(false);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'broadcast'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Broadcast
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tickets'}
            onClick={() => {
              setActiveTab('tickets');
              setMobileTicketDetailOpen(false);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'tickets'
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Support Tickets ({activeTicketCount || tickets.length})
          </button>
        </div>

        {activeTab === 'broadcast' ? (
          <div className="space-y-4">
            {/* Broadcast Section */}
            <section aria-label="Broadcast Channel" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#D4AF37]" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Broadcast
                  </h2>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[10px] font-bold text-[#8A6508] dark:text-[#F3DC8B] uppercase">
                  READ-ONLY
                </span>
              </div>

              {filteredBroadcasts.length === 0 ? (
                <div className="rounded-xl bg-white dark:bg-[#121824] border border-[#D4AF37]/30 p-4 text-center space-y-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    No broadcasts yet
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Official updates, resource drops, and payout notices will appear here live.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredBroadcasts.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] border-l-[3px] border-l-[#D4AF37] p-3.5 flex items-start gap-3"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[#D4AF37]/12 border border-[#D4AF37]/35 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A740D] dark:text-[#E5B84B]">
                            {item.tag}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatRelativeOrShortTime(item.createdAtIso)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0E1529] border border-slate-200 dark:border-[#242E42] flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <Lock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                <span>Broadcast channel is read-only &bull; Replies disabled</span>
              </div>
            </section>

            {/* Active Support Ticket Summary Card on Mobile */}
            <section aria-label="Active Support Ticket" className="space-y-2.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Active Support Ticket
              </h2>

              {!latestActiveTicket ? (
                <div className="rounded-xl bg-white dark:bg-[#121824] border border-[#D4AF37]/30 p-4 text-center space-y-2">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No active support tickets &mdash; tap &ldquo;+ Support Ticket&rdquo; if you need help
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-white dark:bg-[#121824] border border-[#D4AF37]/55 p-4 space-y-3 shadow-[0_0_20px_rgba(212,175,55,0.08)]">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      Ticket {latestActiveTicket.ticketCode}: {latestActiveTicket.subject}
                    </p>
                    <TicketStatusBadge status={latestActiveTicket.status} />
                  </div>

                  <TicketLiveStepper status={latestActiveTicket.status} />

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Live Update &bull; {latestActiveTicket.assignedLabel} &bull;{' '}
                    {formatRelativeOrShortTime(latestActiveTicket.updatedAtIso)}
                  </p>

                  {latestActiveTicket.lastMessagePreview && (
                    <div className="rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] px-3 py-2 text-xs text-slate-700 dark:text-slate-200">
                      {latestActiveTicket.lastMessagePreview}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onSelectTicket(latestActiveTicket.id);
                      setActiveTab('tickets');
                      setMobileTicketDetailOpen(true);
                    }}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer"
                  >
                    Open Ticket Chat to Message Support &rarr;
                  </button>
                </div>
              )}

              {resolvedTickets.slice(0, 2).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onSelectTicket(t.id);
                    setActiveTab('tickets');
                    setMobileTicketDetailOpen(true);
                  }}
                  className="w-full text-left rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Ticket {t.ticketCode}: {t.subject}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.category} &bull; {formatRelativeOrShortTime(t.updatedAtIso)}
                    </p>
                  </div>
                  <TicketStatusBadge status={t.status} />
                </button>
              ))}
            </section>
          </div>
        ) : (
          /* Mobile Support Tickets Tab */
          <div className="space-y-3">
            {mobileTicketDetailOpen && selectedTicket ? (
              <div className="rounded-xl bg-white dark:bg-[#121824] border border-[#D4AF37]/45 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-[#242E42] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileTicketDetailOpen(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A6508] dark:text-[#F3DC8B] cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>All Tickets</span>
                  </button>
                  <TicketStatusBadge status={selectedTicket.status} />
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Ticket {selectedTicket.ticketCode}: {selectedTicket.subject}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedTicket.category} &bull; {selectedTicket.assignedLabel}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] p-3">
                    <TicketLiveStepper status={selectedTicket.status} />
                  </div>

                  {selectedTicket.attachmentDataUrl &&
                    isSafeRasterImageDataUrl(selectedTicket.attachmentDataUrl) && (
                      <div className="rounded-xl border border-[#D4AF37]/30 p-2 bg-slate-50 dark:bg-[#0B0E14]">
                        <img
                          src={selectedTicket.attachmentDataUrl}
                          alt={selectedTicket.attachmentName || 'Ticket attachment'}
                          className="max-h-40 rounded-lg object-contain mx-auto"
                        />
                      </div>
                    )}

                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                    {ticketMessages.map((msg) => {
                      const isOwn = msg.senderRole === 'user' && msg.senderUid === currentUserId;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                        >
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {msg.senderRole === 'support' ? 'Support Team' : msg.senderName}
                          </span>
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                              isOwn
                                ? 'bg-[#0E1529] text-white border-[#D4AF37]/45'
                                : 'bg-slate-100 dark:bg-[#1B2335] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-[#2B364D]'
                            }`}
                          >
                            {msg.body}
                          </div>
                          <span className="mt-1 text-[10px] text-slate-400">
                            {formatRelativeOrShortTime(msg.createdAtIso)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {selectedTicket.status === 'Resolved' ? (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
                      <span>This ticket has been resolved. Raise a new ticket for further help.</span>
                    </div>
                  ) : (
                    <form onSubmit={handleSendReply} className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply on ${selectedTicket.ticketCode}...`}
                          aria-label="Ticket reply message"
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={sendingReply || !replyText.trim()}
                          aria-label="Send reply"
                          className="w-9 h-9 rounded-xl bg-[#D4AF37] hover:brightness-105 disabled:opacity-50 text-[#0B0E14] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                      {replyError && <p className="text-[11px] text-rose-500">{replyError}</p>}
                    </form>
                  )}
                </div>
              </div>
            ) : filteredTickets.length === 0 ? (
              <div className="rounded-xl bg-white dark:bg-[#121824] border border-[#D4AF37]/30 p-6 text-center space-y-3">
                <Ticket className="w-7 h-7 text-[#D4AF37] mx-auto" />
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  No active support tickets &mdash; tap &ldquo;+ Support Ticket&rdquo; if you need help
                </p>
              </div>
            ) : (
              filteredTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    onSelectTicket(t.id);
                    setMobileTicketDetailOpen(true);
                  }}
                  className="w-full text-left rounded-xl bg-white dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] hover:border-[#D4AF37]/50 p-4 space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Ticket {t.ticketCode}: {t.subject}
                    </p>
                    <TicketStatusBadge status={t.status} />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {t.lastMessagePreview || t.description}
                  </p>
                  <TicketLiveStepper status={t.status} />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* DESKTOP 3-PANE WORKSPACE (>= lg): Matches Desktop 16:9 Reference Screenshot */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-4 items-stretch min-h-[600px]">
        {/* LEFT PANE (3 cols): Two-Tab Switcher + Broadcast Entry + Your Support Tickets */}
        <section
          aria-label="Chats Navigation Pane"
          className="lg:col-span-3 rounded-2xl bg-white dark:bg-[#0E1529] border border-slate-200 dark:border-[#D4AF37]/30 p-3.5 flex flex-col gap-3 shadow-sm"
        >
          {/* Strictly TWO Tabs Only: Broadcast | Support Tickets (N) */}
          <div
            role="tablist"
            aria-label="Chats Tabs"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#070B14] border border-slate-200 dark:border-[#242E42]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'broadcast'}
              onClick={() => setActiveTab('broadcast')}
              className={`py-2 px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'broadcast'
                  ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/55 text-[#8A6508] dark:text-[#F3DC8B]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Broadcast
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tickets'}
              onClick={() => setActiveTab('tickets')}
              className={`flex-1 py-2 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'tickets'
                  ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/55 text-[#8A6508] dark:text-[#F3DC8B]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Support Tickets ({activeTicketCount || tickets.length})
            </button>
          </div>

          {/* Broadcast Channel List Card */}
          <button
            type="button"
            onClick={() => setActiveTab('broadcast')}
            className={`w-full text-left rounded-xl p-3 border transition-all cursor-pointer ${
              activeTab === 'broadcast'
                ? 'bg-[#D4AF37]/10 border-[#D4AF37]/50'
                : 'bg-slate-50 dark:bg-[#121824] border-slate-200 dark:border-[#242E42] hover:border-[#D4AF37]/35'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
                <Megaphone className="w-4 h-4 text-[#D4AF37]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    Broadcast
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9px] font-bold text-[#8A6508] dark:text-[#F3DC8B]">
                    READ-ONLY
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                  {broadcasts[0]?.title || 'No broadcasts yet'}
                </p>
                {broadcasts[0] && (
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {formatRelativeOrShortTime(broadcasts[0].createdAtIso)}
                  </p>
                )}
              </div>
            </div>
          </button>

          {/* Your Support Tickets List */}
          <div className="pt-1 border-t border-slate-200 dark:border-[#1E2636] flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your Support Tickets
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                aria-label="Raise Support Ticket"
                className="text-[11px] font-semibold text-[#D4AF37] hover:underline cursor-pointer"
              >
                + New
              </button>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] p-4 text-center my-auto space-y-2">
                <MessageSquare className="w-5 h-5 text-[#D4AF37] mx-auto" />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  No active support tickets &mdash; tap &ldquo;+ Raise Support Ticket&rdquo; if you need help
                </p>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto pr-0.5">
                {filteredTickets.map((t) => {
                  const isSelected = selectedTicket?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onSelectTicket(t.id);
                        setActiveTab('tickets');
                      }}
                      className={`w-full text-left rounded-xl p-3 border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37]/10 border-[#D4AF37]/55'
                          : 'bg-slate-50 dark:bg-[#121824] border-slate-200 dark:border-[#242E42] hover:border-[#D4AF37]/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1">
                          Ticket {t.ticketCode} &bull; {t.category}
                        </p>
                        <TicketStatusBadge status={t.status} />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        {t.subject}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400 truncate">
                        {t.lastMessagePreview || 'Submitted'} &bull;{' '}
                        {formatRelativeOrShortTime(t.updatedAtIso)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* CENTER PANE (4 cols): Official Read-Only Broadcast Feed */}
        <section
          aria-label="Broadcast Feed"
          className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0E1529] border border-slate-200 dark:border-[#D4AF37]/30 p-4 flex flex-col justify-between gap-4 shadow-sm"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#1E2636]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4 text-[#D4AF37]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Broadcast
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Official updates from EduCash
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/12 border border-[#D4AF37]/45 text-[9.5px] font-bold text-[#8A6508] dark:text-[#F3DC8B] whitespace-nowrap shrink-0">
                NON-REPLYABLE &bull; OFFICIAL
              </span>
            </div>

            {filteredBroadcasts.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#121824] border border-[#D4AF37]/25 p-6 text-center space-y-2">
                <Megaphone className="w-6 h-6 text-[#D4AF37] mx-auto opacity-80" />
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  No broadcasts yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Published announcements, payout notices, and new Promo Tools alerts will sync here automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
                {filteredBroadcasts.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-xl bg-slate-50 dark:bg-[#121824] border border-[#D4AF37]/30 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9.5px] font-bold text-[#8A6508] dark:text-[#F3DC8B]">
                        {item.tag}
                      </span>
                      <span className="text-[10.5px] text-slate-400">
                        {formatRelativeOrShortTime(item.createdAtIso)}
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                      {item.body}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-100 dark:bg-[#0B0E14] border border-[#D4AF37]/25 px-4 py-3 text-center space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Lock className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Broadcast channel is read-only &bull; Replies disabled</span>
            </p>
            <div>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="text-[11px] font-semibold text-[#9A740D] dark:text-[#E5B84B] hover:underline cursor-pointer"
              >
                Need help? Open Support Ticket &rarr;
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT PANE (5 cols): Active Support Ticket Thread + Real-Time Stepper */}
        <section
          aria-label="Support Ticket Thread"
          className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E1529] border border-slate-200 dark:border-[#D4AF37]/40 p-4 flex flex-col justify-between gap-3 shadow-sm"
        >
          {!selectedTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
              <span className="w-12 h-12 rounded-2xl bg-[#D4AF37]/12 border border-[#D4AF37]/40 flex items-center justify-center">
                <Ticket className="w-6 h-6 text-[#D4AF37]" />
              </span>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                No Active Support Ticket Selected
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                No active support tickets &mdash; tap &ldquo;+ Raise Support Ticket&rdquo; if you need help with payouts, courses, or certificates.
              </p>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer"
              >
                + Raise Support Ticket
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#1E2636]">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      Ticket {selectedTicket.ticketCode}: {selectedTicket.subject}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedTicket.category}
                    </p>
                  </div>
                  <TicketStatusBadge status={selectedTicket.status} />
                </div>

                {/* Real-Time Live Status Stepper */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Real-Time Live Status Stepper
                  </p>
                  <TicketLiveStepper status={selectedTicket.status} />
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-[#242E42] p-3 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Status:</span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {selectedTicket.assignedLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Live Sync:</span>
                    <span className="font-medium text-slate-900 dark:text-white">
                      Updated {formatRelativeOrShortTime(selectedTicket.updatedAtIso)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Priority:</span>
                    <span
                      className={`font-semibold ${
                        selectedTicket.priority === 'High'
                          ? 'text-rose-500 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {selectedTicket.priority}
                    </span>
                  </div>
                </div>

                {selectedTicket.attachmentDataUrl &&
                  isSafeRasterImageDataUrl(selectedTicket.attachmentDataUrl) && (
                    <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-[#D4AF37]/30 p-2">
                      <img
                        src={selectedTicket.attachmentDataUrl}
                        alt={selectedTicket.attachmentName || 'Ticket attachment'}
                        className="max-h-32 rounded-lg object-contain mx-auto"
                      />
                    </div>
                  )}

                {/* Thread Messages */}
                <div className="space-y-3 max-h-[250px] overflow-y-auto pr-1 pt-1">
                  {ticketMessages.map((msg) => {
                    const isOwn = msg.senderRole === 'user' && msg.senderUid === currentUserId;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                            {msg.senderRole === 'support' ? 'Support Team' : msg.senderName}
                          </span>
                          {msg.senderRole === 'support' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[9px] font-bold text-[#8A6508] dark:text-[#F3DC8B]">
                              Official
                            </span>
                          )}
                        </div>
                        <div
                          className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                            isOwn
                              ? 'bg-[#0D1426] text-white border-[#D4AF37]/50'
                              : 'bg-slate-100 dark:bg-[#171F30] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-[#2B354B]'
                          }`}
                        >
                          {msg.body}
                        </div>
                        <span className="mt-1 text-[10px] text-slate-400">
                          {formatRelativeOrShortTime(msg.createdAtIso)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ticket Reply Composer OR Terminal Resolved Lock */}
              {selectedTicket.status === 'Resolved' ? (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
                  <span>
                    This ticket has been resolved. Raise a new ticket for further help.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleSendReply} className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#1E2636]">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`Reply on ${selectedTicket.ticketCode}...`}
                      aria-label="Ticket reply input"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={sendingReply || !replyText.trim()}
                      aria-label="Send ticket reply"
                      className="w-9 h-9 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] disabled:opacity-50 text-[#0B0E14] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                  {replyError && <p className="text-[11px] text-rose-500">{replyError}</p>}
                  <p className="text-[10.5px] text-slate-400 text-center">
                    You can chat with Support inside active raised tickets
                  </p>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* RAISE SUPPORT TICKET MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="raise-ticket-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121824] border border-[#D4AF37]/55 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="raise-ticket-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Raise Support Ticket
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Routed directly to EduCash Support with live status tracking
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#1B2230] flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewTicket} className="space-y-3.5">
              <div>
                <label htmlFor="ticket-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  id="ticket-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TicketCategory)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] text-xs text-slate-900 dark:text-white"
                >
                  {TICKET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ticket-subject" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Subject / Title
                </label>
                <input
                  id="ticket-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Affiliate Payout Inquiry"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="ticket-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Issue Description
                </label>
                <textarea
                  id="ticket-description"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, relevant order ID, or screenshot details..."
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#242E42] focus:border-[#D4AF37] focus:outline-none text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Screenshot Attachment
                </label>
                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-dashed border-[#D4AF37]/45 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-[#D4AF37]/5">
                  <span className="inline-flex items-center gap-2 truncate">
                    <ImagePlus className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    <span className="truncate">
                      {attachmentName ? attachmentName : 'Upload screenshot (PNG/JPG)'}
                    </span>
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAttachmentChange}
                    className="hidden"
                  />
                </label>
              </div>

              {modalError && <p className="text-xs text-rose-500">{modalError}</p>}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-[#242E42] text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
