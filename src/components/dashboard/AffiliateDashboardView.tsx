import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  GitFork,
  Lock,
  Megaphone,
  MessageCircle,
  QrCode,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import type {
  BroadcastItem,
  HubResourceItem,
  ReferralEventRecord,
} from '../../services/educashRealtime';
import {
  REQUIRED_REFERRALS_FOR_WITHDRAWAL,
  evaluateUserProgression,
  formatWholeRupees,
  validateWithdrawalInput,
  type PayoutMethod,
  type PurchaseOrderRecord,
  type UserAccount,
  type WithdrawalRecord,
} from '../../utils/affiliateEngine';
import {
  PROMO_RESOURCE_SLOTS,
  buildChartGeometry,
  buildReferralTreeForUser,
  buildRevenueTrendSeries,
  computeAffiliateDashboardMetrics,
  filterReferralTree,
  type PromoResourceSlot,
  type ReferralTreeNode,
  type TrendTimeframe,
} from '../../utils/affiliateDashboardData';
import { buildAffiliateShareLinks } from '../../utils/referralAttribution';
import { isSafeExternalHttpUrl } from '../../utils/authValidation';
import type { BrandCampaignRecord } from '../../utils/adminWorkspace';
import { downloadBlobSafely, downloadResourcePdf } from '../../utils/downloadUtils';

export interface CreateWithdrawalParams {
  amount: number;
  method: PayoutMethod;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankHolderName?: string;
  destinationLabel: string;
}

interface AffiliateDashboardViewProps {
  user: UserAccount;
  orders: PurchaseOrderRecord[];
  referrals: ReferralEventRecord[];
  withdrawals: WithdrawalRecord[];
  broadcasts: BroadcastItem[];
  resources: HubResourceItem[];
  brandCampaigns?: BrandCampaignRecord[];
  focusSection?: 'tree' | 'promo' | null;
  globalSearchQuery?: string;
  onOpenChats?: () => void;
  onOpenCalculator: () => void;
  onCreateWithdrawal: (params: CreateWithdrawalParams) => Promise<WithdrawalRecord>;
}

type AffiliateSubTab = 'dashboard' | 'tree' | 'promo';

async function downloadPromoBannerPng(affiliateUrl: string, subtitle: string, filename: string) {
  const w = 1080;
  const h = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0B0E14');
  grad.addColorStop(1, '#121824');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 6;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  ctx.fillStyle = '#D4AF37';
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('EDUCASH ACADEMY • PARTNER EDITION', 96, 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('Learn High-Income', 96, 300);
  ctx.fillText('Digital Skills & Earn', 96, 390);

  ctx.fillStyle = '#F3DC8B';
  ctx.font = 'bold 84px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Up to 71% Commission', 96, 520);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 96, 620);

  ctx.fillStyle = '#182132';
  ctx.fillRect(96, 760, w - 192, 120);
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2;
  ctx.strokeRect(96, 760, w - 192, 120);

  ctx.fillStyle = '#F3DC8B';
  ctx.font = '600 32px monospace';
  ctx.fillText(`Join via: ${affiliateUrl}`, 132, 832);

  canvas.toBlob(async (blob) => {
    if (blob) {
      await downloadBlobSafely(blob, filename);
    }
  }, 'image/png');
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const AffiliateDashboardView: React.FC<AffiliateDashboardViewProps> = ({
  user,
  orders,
  referrals,
  withdrawals,
  broadcasts,
  resources,
  brandCampaigns = [],
  focusSection = null,
  globalSearchQuery = '',
  onOpenChats,
  onOpenCalculator,
  onCreateWithdrawal,
}) => {
  const [subTab, setSubTab] = useState<AffiliateSubTab>('dashboard');
  const [withdrawPanelOpen, setWithdrawPanelOpen] = useState(false);

  // Payout form state (INR ₹, UPI ID & Bank Transfer IMPS/NEFT ONLY)
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('UPI');
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('');
  const [upiId, setUpiId] = useState('');
  const [bankHolderName, setBankHolderName] = useState(user.fullName);
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawFeedback, setWithdrawFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Referral Link, Charts & Tree State
  const [copiedLink, setCopiedLink] = useState(false);
  const [timeframe, setTimeframe] = useState<TrendTimeframe>('M');
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [treeSearch, setTreeSearch] = useState('');
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    [`root-${user.userId}`]: true,
  });

  // Modals & Promo state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [bannersModalOpen, setBannersModalOpen] = useState(false);
  const [swipesModalOpen, setSwipesModalOpen] = useState(false);
  const [activeSwipeResource, setActiveSwipeResource] = useState<HubResourceItem | null>(null);
  const [activeLinkResource, setActiveLinkResource] = useState<HubResourceItem | null>(null);
  const [copiedSwipeId, setCopiedSwipeId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [resourceToast, setResourceToast] = useState<string | null>(null);

  useEffect(() => {
    if (!focusSection) return;
    setSubTab(focusSection);
    const id = focusSection === 'tree' ? 'referrals-tree-section' : 'promo-tools-section';
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [focusSection]);

  const metrics = useMemo(
    () => computeAffiliateDashboardMetrics(user, orders, referrals, withdrawals),
    [user, orders, referrals, withdrawals],
  );

  const progression = evaluateUserProgression({
    startingTierId: user.tierId,
    totalReferrals: metrics.totalReferrals,
    previouslyUnlocked: user.withdrawalUnlocked,
  });

  useEffect(() => {
    if (withdrawPanelOpen && !withdrawAmountInput && metrics.availableBalance > 0) {
      setWithdrawAmountInput(String(metrics.availableBalance));
    }
  }, [withdrawPanelOpen, metrics.availableBalance, withdrawAmountInput]);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://educash.com';
  const { shortDisplayLink, fullShareUrl } = buildAffiliateShareLinks(origin, user.referralCode);

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `Start learning high-income digital skills on EduCash Academy & unlock up to 71% partner commission! Join using my link: ${fullShareUrl}`,
  )}`;

  const directSeries = useMemo(
    () => buildRevenueTrendSeries(orders, user.userId, timeframe, new Date(), 'direct'),
    [orders, user.userId, timeframe],
  );
  const passiveSeries = useMemo(
    () => buildRevenueTrendSeries(orders, user.userId, timeframe, new Date(), 'passive'),
    [orders, user.userId, timeframe],
  );
  const combinedSeries = useMemo(
    () => buildRevenueTrendSeries(orders, user.userId, timeframe, new Date(), 'combined'),
    [orders, user.userId, timeframe],
  );

  const directGeo = useMemo(
    () => buildChartGeometry(directSeries, 360, 86, 14, 14, 14),
    [directSeries],
  );
  const combinedGeo = useMemo(
    () => buildChartGeometry(combinedSeries, 440, 120, 20, 18, 22),
    [combinedSeries],
  );
  const activePointIdx = hoveredPointIdx ?? combinedGeo.peakIndex;
  const activePoint = combinedGeo.coords[activePointIdx];

  const liveTreeRoot = useMemo(
    () => buildReferralTreeForUser(user, referrals, orders),
    [user, referrals, orders],
  );

  const effectiveTreeQuery = (treeSearch || globalSearchQuery).trim();
  const filteredTree = useMemo(
    () => filterReferralTree(liveTreeRoot, effectiveTreeQuery),
    [liveTreeRoot, effectiveTreeQuery],
  );

  const userWithdrawals = useMemo(
    () =>
      [...withdrawals]
        .filter((w) => w.userId === user.userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [withdrawals, user.userId],
  );

  const showToast = (msg: string) => {
    setResourceToast(msg);
    window.setTimeout(() => {
      setResourceToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullShareUrl);
    } catch {
      // ignore
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleOpenQrModal = async () => {
    setQrModalOpen(true);
    try {
      const url = await QRCode.toDataURL(fullShareUrl, {
        width: 240,
        margin: 2,
        color: { dark: '#0B0E14', light: '#FFFFFF' },
      });
      setQrDataUrl(url);
    } catch {
      // ignore
    }
  };

  const findPublishedResourceForSlot = (slot: PromoResourceSlot): HubResourceItem | null => {
    return (
      resources.find(
        (r) => r.published && (r.slotKey === slot.slotKey || r.category === slot.category),
      ) ?? null
    );
  };

  const handlePromoAction = async (slot: PromoResourceSlot) => {
    const matched = findPublishedResourceForSlot(slot);
    if (!matched) {
      showToast('Resource not uploaded yet. Check back soon.');
      return;
    }

    if (slot.kind === 'banners' || matched.kind === 'banner') {
      setBannersModalOpen(true);
      return;
    }

    if (slot.kind === 'swipes' || matched.kind === 'swipe') {
      setActiveSwipeResource(matched);
      setSwipesModalOpen(true);
      return;
    }

    if (matched.sections && matched.sections.length > 0) {
      setDownloadingId(slot.id);
      try {
        await downloadResourcePdf({
          title: matched.title,
          filename: matched.filename || `${slot.slotKey}.pdf`,
          sections: matched.sections,
        });
      } finally {
        setDownloadingId(null);
      }
      return;
    }

    if (matched.url) {
      setActiveLinkResource(matched);
      return;
    }

    showToast('Resource not uploaded yet. Check back soon.');
  };

  const handleCopySwipe = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedSwipeId(id);
    window.setTimeout(() => setCopiedSwipeId(null), 1600);
  };

  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawFeedback(null);

    const parsedAmount = Number(withdrawAmountInput);
    const check = validateWithdrawalInput({
      amount: parsedAmount,
      availableBalance: metrics.availableBalance,
      withdrawalUnlocked: metrics.withdrawalUnlocked,
      method: payoutMethod,
      upiId,
      bankAccountNumber,
      bankIfsc,
      bankHolderName,
    });

    if (!check.ok) {
      setWithdrawFeedback({ ok: false, text: check.error });
      return;
    }

    setWithdrawSubmitting(true);
    try {
      const record = await onCreateWithdrawal({
        amount: check.wholeAmount,
        method: payoutMethod,
        upiId: payoutMethod === 'UPI' ? upiId.trim().toLowerCase() : undefined,
        bankAccountNumber:
          payoutMethod === 'Bank Transfer' ? bankAccountNumber.replace(/\s+/g, '') : undefined,
        bankIfsc: payoutMethod === 'Bank Transfer' ? bankIfsc.trim().toUpperCase() : undefined,
        bankHolderName: payoutMethod === 'Bank Transfer' ? bankHolderName.trim() : undefined,
        destinationLabel: check.destinationLabel,
      });

      setWithdrawFeedback({
        ok: true,
        text: `Payout request of ${formatWholeRupees(record.amount)} via ${record.method} submitted (${record.transactionId}).`,
      });
      setWithdrawAmountInput('');
      setUpiId('');
      setBankAccountNumber('');
      setBankIfsc('');
    } catch (err) {
      setWithdrawFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to submit payout request right now.',
      });
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const toggleTreeExpand = (nodeId: string) => {
    setExpandedNodes((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  const swipeEntries = useMemo(() => {
    if (!activeSwipeResource) return [];
    const lines =
      activeSwipeResource.sections && activeSwipeResource.sections.length > 0
        ? activeSwipeResource.sections
        : activeSwipeResource.description
          ? [activeSwipeResource.description]
          : [];
    return lines.map((copy, idx) => ({
      id: `${activeSwipeResource.id}-${idx}`,
      channel: `${activeSwipeResource.title} #${idx + 1}`,
      copy: copy.replace(/\{REFERRAL_LINK\}/g, fullShareUrl),
    }));
  }, [activeSwipeResource, fullShareUrl]);

  const lockLabel = metrics.withdrawalUnlocked
    ? `${REQUIRED_REFERRALS_FOR_WITHDRAWAL}/${REQUIRED_REFERRALS_FOR_WITHDRAWAL} Unlocked`
    : `${metrics.referralsForUnlockCount}/${REQUIRED_REFERRALS_FOR_WITHDRAWAL} Locked`;

  const renderTreeChildRow = (
    node: ReferralTreeNode,
    depth: number,
    isLast: boolean,
  ): React.ReactNode => {
    const hasKids = Boolean(node.children && node.children.length > 0);
    const isExpanded = effectiveTreeQuery ? true : (expandedNodes[node.id] ?? false);

    return (
      <div key={node.id} className="relative">
        <div
          className={`flex items-center justify-between gap-2 py-2.5 text-xs border-b border-[#E8DFD2] ${
            depth === 1 ? 'pl-4 sm:pl-5' : 'pl-9 sm:pl-11'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[#8B1538]/70 font-mono text-[11px] shrink-0" aria-hidden="true">
              {hasKids ? (isExpanded ? '▼' : '▶') : isLast ? '└─' : '├─'}
            </span>
            {hasKids ? (
              <button
                type="button"
                onClick={() => toggleTreeExpand(node.id)}
                className="font-semibold text-[#1E1B18] hover:text-[#8B1538] truncate text-left cursor-pointer"
              >
                {node.name}
              </button>
            ) : (
              <span className="font-medium text-[#2F2A26] truncate">{node.name}</span>
            )}
            {node.overrideType === 'passive_t1' && (
              <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#7A5908] text-[9.5px] font-bold shrink-0">
                5% Tier 1
              </span>
            )}
          </div>

          <span className="hidden sm:inline-block w-28 text-[11px] font-mono text-[#6D645B] truncate shrink-0">
            {node.orderId}
          </span>

          <span className="w-20 sm:w-24 text-[11px] text-[#5C534A] truncate shrink-0">
            {node.packName}
          </span>

          <span
            className="w-16 text-right font-bold tabular-nums text-[#8B1538] shrink-0"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {formatWholeRupees(node.commissionAmount ?? 0)}
          </span>

          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
              node.status === 'Counted'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {node.status}
          </span>
        </div>

        {hasKids && isExpanded && (
          <div className="relative before:content-[''] before:absolute before:left-[22px] sm:before:left-[26px] before:top-0 before:bottom-2 before:w-px before:bg-[#D4AF37]/45">
            {node.children!.map((kid, idx) =>
              renderTreeChildRow(kid, depth + 1, idx === node.children!.length - 1),
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-2xl sm:rounded-3xl bg-[#FAF8F5] text-[#1E1B18] border border-[#D4AF37]/40 shadow-sm overflow-hidden">
      {/* MOBILE TOP CREAM/GOLD HERO BAR (Matches Reference Mobile Screenshot) */}
      <div className="sm:hidden bg-gradient-to-r from-[#F6EAD0] via-[#F9F1DF] to-[#F3E2BD] border-b border-[#D4AF37]/35 px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#8B1538] text-white flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <span className="text-[14.5px] font-bold text-[#8B1538] whitespace-nowrap">
            EduCash Affiliate
          </span>
        </div>
        <button
          type="button"
          onClick={() => setWithdrawPanelOpen((v) => !v)}
          className="px-2.5 py-1 rounded-full bg-[#FBF6EA] border border-[#8B1538]/45 text-[10px] font-bold text-[#8B1538] leading-[1.15] text-center max-w-[126px] shrink-0 cursor-pointer"
        >
          Withdraw Payouts &amp; History
        </button>
      </div>

      {/* DESKTOP & MOBILE SUB-NAVIGATION BAR */}
      <div className="bg-white border-b border-[#EAE2D3] px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3 overflow-x-auto">
        <nav
          aria-label="Affiliate Workspace Navigation"
          className="flex items-center gap-1.5 sm:gap-2 min-w-max"
        >
          <button
            type="button"
            onClick={() => setSubTab('dashboard')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'dashboard'
                ? 'bg-[#D4AF37]/25 sm:bg-transparent sm:text-[#8B1538] text-[#5E4406] sm:border-b-2 sm:border-[#8B1538] sm:rounded-none'
                : 'bg-[#F4F1EC] sm:bg-transparent text-[#5C534A] hover:text-[#8B1538]'
            }`}
          >
            <span>Affiliate Dashboard</span>
            {subTab === 'dashboard' && (
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#8B1538] text-white text-[10px] font-bold">
                Active
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('tree');
              window.setTimeout(() => {
                document
                  .getElementById('referrals-tree-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 50);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'tree'
                ? 'bg-[#8B1538] text-white'
                : 'bg-[#F4F1EC] sm:bg-transparent text-[#5C534A] hover:text-[#8B1538]'
            }`}
          >
            Referrals &amp; Tree
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('promo');
              window.setTimeout(() => {
                document
                  .getElementById('promo-tools-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 50);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'promo'
                ? 'bg-[#8B1538] text-white'
                : 'bg-[#F4F1EC] sm:bg-transparent text-[#5C534A] hover:text-[#8B1538]'
            }`}
          >
            Promo &amp; Marketing Kit
          </button>

          <button
            type="button"
            onClick={onOpenCalculator}
            className="px-3 py-1.5 rounded-full bg-[#F4F1EC] sm:bg-transparent text-xs font-semibold text-[#5C534A] hover:text-[#8B1538] transition-colors cursor-pointer whitespace-nowrap"
          >
            Income Calculator
          </button>
        </nav>

        {/* Desktop Highlighted Withdraw Button + Lock Pill */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <span
            aria-label="Withdrawal unlock status"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              metrics.withdrawalUnlocked
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-amber-50 border-[#D4AF37]/60 text-[#8A6508]'
            }`}
          >
            {metrics.withdrawalUnlocked ? (
              <Unlock className="w-3 h-3" />
            ) : (
              <Lock className="w-3 h-3" />
            )}
            <span>{lockLabel}</span>
          </span>

          <button
            type="button"
            onClick={() => setWithdrawPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#8B1538] hover:bg-[#70102D] text-white font-bold text-xs border border-[#D4AF37]/70 shadow-sm transition-all cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5 text-[#F3DC8B]" />
            <span>Withdraw Payouts &amp; History</span>
          </button>
        </div>
      </div>

      {/* MAIN WORKSPACE CONTENT */}
      <div className="p-4 sm:p-6 space-y-5 relative">
        {/* Toast Notice */}
        {resourceToast && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl bg-white border border-[#D4AF37] px-4 py-3 text-xs font-semibold text-[#8B1538] flex items-center justify-between gap-3 shadow-md"
          >
            <span>{resourceToast}</span>
            <button
              type="button"
              onClick={() => setResourceToast(null)}
              aria-label="Dismiss resource notice"
              className="text-[#6D645B] hover:text-[#1E1B18] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* MOBILE HERO AVAILABLE BALANCE CARD + MINI KPI + PAYOUT PREVIEW + 3 QUICK TILES */}
        <div className="sm:hidden space-y-4">
          <div className="rounded-2xl bg-white border border-[#D4AF37]/75 p-4 text-center shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-[#6D645B]">Available Balance</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  metrics.withdrawalUnlocked
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-[#D4AF37]/60 text-[#8A6508]'
                }`}
              >
                {metrics.withdrawalUnlocked ? (
                  <Unlock className="w-2.5 h-2.5" />
                ) : (
                  <Lock className="w-2.5 h-2.5" />
                )}
                <span>{lockLabel}</span>
              </span>
            </div>
            <p
              className="text-3xl font-extrabold text-[#8B1538] tabular-nums tracking-tight"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {formatWholeRupees(metrics.availableBalance)}
            </p>
            <button
              type="button"
              onClick={() => setWithdrawPanelOpen((v) => !v)}
              className="mt-3 w-full py-2.5 rounded-full bg-[#8B1538] hover:bg-[#70102D] text-white font-bold text-xs shadow-sm border border-[#D4AF37]/50 cursor-pointer"
            >
              Withdraw Payouts &amp; History
            </button>
          </div>

          {/* Mobile Mini KPI Stats */}
          <div>
            <p className="text-xs font-bold text-[#1E1B18] mb-2">Mini KPI Stats</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white border border-[#EAE2D3] p-3 flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-[#8B1538]/10 text-[#8B1538] flex items-center justify-center shrink-0 font-bold text-xs">
                  ₹
                </span>
                <div className="min-w-0">
                  <p className="text-[10.5px] text-[#6D645B] truncate">Total Earnings</p>
                  <p
                    className="text-sm font-extrabold text-[#8B1538] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {formatWholeRupees(metrics.totalEarnings)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#EAE2D3] p-3 flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-[#D4AF37]/15 text-[#9A740D] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10.5px] text-[#6D645B] truncate">Total Referrals</p>
                  <p
                    className="text-sm font-extrabold text-[#9A740D] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {metrics.totalReferrals}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile 3 Action Tiles */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSubTab('tree')}
              className="rounded-xl bg-white border border-[#EAE2D3] p-2.5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] flex items-center justify-center">
                <GitFork className="w-4 h-4 text-[#1E1B18]" />
              </span>
              <span className="text-[10.5px] font-semibold text-[#1E1B18] leading-tight">
                Referrals &amp; Tree
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('promo')}
              className="rounded-xl bg-white border border-[#EAE2D3] p-2.5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] flex items-center justify-center">
                <Megaphone className="w-4 h-4 text-[#1E1B18]" />
              </span>
              <span className="text-[10.5px] font-semibold text-[#1E1B18] leading-tight">
                Promo &amp; Kit
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCalculator}
              className="rounded-xl bg-white border border-[#EAE2D3] p-2.5 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] flex items-center justify-center">
                <Calculator className="w-4 h-4 text-[#1E1B18]" />
              </span>
              <span className="text-[10.5px] font-semibold text-[#1E1B18] leading-tight">
                Income Calculator
              </span>
            </button>
          </div>
        </div>

        {/* DESKTOP HEADER + TOP 4 KPI CARDS */}
        <div className="hidden sm:flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#1E1B18] tracking-tight">
              Affiliate Dashboard
            </h1>
            <p className="text-xs text-[#6D645B] mt-0.5">
              Welcome back, {user.fullName} &bull; Level {metrics.levelNumber}:{' '}
              {metrics.levelTitle} ({metrics.currentCommissionPercent}% Active Rate) &bull; EduCash
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#D4AF37]/50 text-xs font-semibold text-[#8B1538]">
            <Flame className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>
              {progression.activeTier.name} &bull; {metrics.currentCommissionPercent}% Commission
            </span>
          </div>
        </div>

        {/* TOP 4 KPI CARDS (Desktop Grid — Mobile already displays Hero Balance & Mini KPI Stats above) */}
        <div className="hidden sm:grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* 1. Total Earnings */}
          <div className="rounded-xl bg-white border border-[#EAE2D3] p-4 shadow-xs">
            <p className="text-xs font-medium text-[#6D645B]">Total Earnings</p>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
              <span
                className="text-xl sm:text-2xl font-extrabold text-[#1E1B18] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatWholeRupees(metrics.totalEarnings)}
              </span>
              {metrics.totalEarnings > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                  <ArrowUpRight className="w-2.5 h-2.5" />
                  Live
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-[#6D645B]">
              Direct + 5% Tier 1 Passive
            </p>
          </div>

          {/* 2. Available Balance (Burgundy Highlight) */}
          <div className="rounded-xl bg-white border-2 border-[#8B1538]/80 p-4 shadow-xs">
            <p className="text-xs font-semibold text-[#5C534A]">Available Balance</p>
            <p
              className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#8B1538] tabular-nums"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {formatWholeRupees(metrics.availableBalance)}
            </p>
            <p className="mt-1.5 text-[11px] text-[#6D645B]">
              {metrics.withdrawalUnlocked ? 'Ready for UPI / Bank' : `Gate: ${lockLabel}`}
            </p>
          </div>

          {/* 3. Pending Payout */}
          <div className="rounded-xl bg-white border border-[#EAE2D3] p-4 shadow-xs">
            <p className="text-xs font-medium text-[#6D645B]">Pending Payout</p>
            <p
              className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#1E1B18] tabular-nums"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {formatWholeRupees(metrics.pendingPayout)}
            </p>
            <div className="mt-2 flex items-end gap-1 h-3" aria-hidden="true">
              {[25, 45, 30, 60, 85, 40, 70].map((pct, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-xs ${
                    i === 4 ? 'bg-[#8B1538]' : 'bg-[#D8CFC2]'
                  }`}
                  style={{ height: `${pct}%` }}
                />
              ))}
            </div>
          </div>

          {/* 4. Total Referrals */}
          <div className="rounded-xl bg-white border border-[#EAE2D3] p-4 shadow-xs">
            <p className="text-xs font-medium text-[#6D645B]">Total Referrals</p>
            <p
              className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#1E1B18] tabular-nums"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {metrics.totalReferrals}
            </p>
            <div className="mt-2 flex items-end gap-1 h-3" aria-hidden="true">
              {[35, 55, 70, 50, 95, 65, 80].map((pct, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-xs ${
                    i % 2 === 0 ? 'bg-[#8B1538]' : 'bg-[#D4AF37]'
                  }`}
                  style={{ height: `${pct}%` }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* COLLAPSIBLE WITHDRAW PAYOUTS & HISTORY DRAWER / POPOVER */}
        {withdrawPanelOpen && (
          <section
            aria-label="Withdraw Payouts and History Panel"
            className="rounded-2xl bg-white border-2 border-[#D4AF37] p-4 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EAE2D3]">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#1E1B18]">
                  Withdraw Payouts &amp; History
                </h2>
                <p className="text-xs text-[#6D645B]">
                  Instant payouts in Indian Rupees (₹) via UPI ID or Bank Transfer (IMPS/NEFT).
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                    metrics.withdrawalUnlocked
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                      : 'bg-amber-50 border-[#D4AF37] text-[#8A6508]'
                  }`}
                >
                  {metrics.withdrawalUnlocked ? (
                    <Unlock className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {metrics.withdrawalUnlocked
                      ? `${lockLabel} — Withdrawals Active`
                      : `${lockLabel} — Complete 2 Direct Referrals`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setWithdrawPanelOpen(false)}
                  aria-label="Close withdraw panel"
                  className="w-8 h-8 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] flex items-center justify-center text-[#5C534A] hover:text-[#1E1B18] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Payout Form */}
              <form onSubmit={handleSubmitWithdrawal} className="lg:col-span-7 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="withdraw-method"
                      className="block text-xs font-semibold text-[#5C534A] mb-1"
                    >
                      Payout method
                    </label>
                    <select
                      id="withdraw-method"
                      value={payoutMethod}
                      onChange={(e) => {
                        setPayoutMethod(e.target.value as PayoutMethod);
                        setWithdrawFeedback(null);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/60 text-xs font-semibold text-[#1E1B18] focus:outline-none focus:border-[#8B1538]"
                    >
                      <option value="UPI">UPI ID</option>
                      <option value="Bank Transfer">Bank Transfer (IMPS/NEFT)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="withdraw-amount"
                      className="block text-xs font-semibold text-[#5C534A] mb-1"
                    >
                      Amount (₹)
                    </label>
                    <input
                      id="withdraw-amount"
                      type="number"
                      min={1}
                      step={1}
                      value={withdrawAmountInput}
                      onChange={(e) => setWithdrawAmountInput(e.target.value)}
                      placeholder="Enter amount in ₹"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] text-xs font-mono font-bold text-[#1E1B18] focus:outline-none focus:border-[#8B1538]"
                    />
                  </div>
                </div>

                {payoutMethod === 'UPI' ? (
                  <div>
                    <label
                      htmlFor="withdraw-upi"
                      className="block text-xs font-semibold text-[#5C534A] mb-1"
                    >
                      Verified UPI ID
                    </label>
                    <div className="relative">
                      <Smartphone className="w-4 h-4 text-[#8B1538] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="withdraw-upi"
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="e.g. rahul@okicici or 9876543210@ybl"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] text-xs font-mono text-[#1E1B18] focus:outline-none focus:border-[#8B1538]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="withdraw-holder"
                        className="block text-xs font-semibold text-[#5C534A] mb-1"
                      >
                        Account Holder Name
                      </label>
                      <input
                        id="withdraw-holder"
                        type="text"
                        value={bankHolderName}
                        onChange={(e) => setBankHolderName(e.target.value)}
                        placeholder="Full name as on bank"
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] text-xs text-[#1E1B18]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="withdraw-acct"
                        className="block text-xs font-semibold text-[#5C534A] mb-1"
                      >
                        Account Number
                      </label>
                      <input
                        id="withdraw-acct"
                        type="text"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        placeholder="9–18 digits"
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] text-xs font-mono text-[#1E1B18]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="withdraw-ifsc"
                        className="block text-xs font-semibold text-[#5C534A] mb-1"
                      >
                        IFSC Code
                      </label>
                      <input
                        id="withdraw-ifsc"
                        type="text"
                        value={bankIfsc}
                        onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                        placeholder="HDFC0001234"
                        className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] text-xs font-mono uppercase text-[#1E1B18]"
                      />
                    </div>
                  </div>
                )}

                {withdrawFeedback && (
                  <p
                    role="status"
                    className={`text-xs font-semibold ${
                      withdrawFeedback.ok ? 'text-emerald-700' : 'text-[#8B1538]'
                    }`}
                  >
                    {withdrawFeedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div>
                    <p className="text-[11px] text-[#6D645B]">Balance summary</p>
                    <p
                      className="text-base font-extrabold text-[#1E1B18] tabular-nums"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {formatWholeRupees(metrics.availableBalance)}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      !metrics.withdrawalUnlocked ||
                      metrics.availableBalance < 1 ||
                      withdrawSubmitting
                    }
                    className="px-6 py-2.5 rounded-full bg-[#8B1538] hover:bg-[#70102D] disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs shadow-sm border border-[#D4AF37]/50 transition-all cursor-pointer"
                  >
                    {withdrawSubmitting
                      ? 'Submitting...'
                      : !metrics.withdrawalUnlocked
                        ? `Withdraw Now (${lockLabel})`
                        : 'Withdraw Now'}
                  </button>
                </div>
              </form>

              {/* Right: Clean Payout Policy Specs */}
              <div className="lg:col-span-5 rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#8B1538]">
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                  <span>EduCash Payout Policy</span>
                </div>
                <ul className="space-y-2 text-xs text-[#3D3630]">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Zero-KYC (UPI / Bank Transfer IMPS &amp; NEFT)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>No Minimum Threshold (Withdraw from ₹1+)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>No Hold Period once 2 direct referrals complete</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>48h Commission Update Window</span>
                  </li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* MAIN 12-COLUMN DASHBOARD LAYOUT */}
        {subTab === 'dashboard' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            {/* LEFT COLUMN (4 cols): Referrals & Tree Overview + Mini Calculator + Affiliate Link */}
            <div className="lg:col-span-4 space-y-4">
              {/* Referrals & Tree Network Overview Card */}
              <section
                aria-label="Referrals Network Overview"
                className="rounded-xl bg-white border border-[#EAE2D3] p-4 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#1E1B18]">Referrals &amp; Tree</h2>
                    <p className="text-[11px] text-[#6D645B]">Network overview</p>
                  </div>
                  <div
                    className="inline-flex items-center rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] p-0.5"
                    role="tablist"
                    aria-label="Earnings trend timeframe"
                  >
                    {(['W', 'M', 'Y'] as const).map((tf) => (
                      <button
                        key={tf}
                        type="button"
                        role="tab"
                        aria-selected={timeframe === tf}
                        onClick={() => {
                          setTimeframe(tf);
                          setHoveredPointIdx(null);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                          timeframe === tf
                            ? 'bg-[#8B1538] text-white'
                            : 'text-[#6D645B] hover:text-[#1E1B18]'
                        }`}
                      >
                        {tf}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-baseline gap-2">
                  <span
                    className="text-2xl font-extrabold text-[#1E1B18] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {metrics.totalReferrals}
                  </span>
                  <span className="text-xs text-[#6D645B]">
                    active partners &bull; {metrics.activeReferrals} verified
                  </span>
                </div>

                <svg
                  viewBox="0 0 440 120"
                  className="w-full h-[108px] overflow-visible"
                  role="img"
                  aria-label="Partner earnings growth trend"
                >
                  <defs>
                    <linearGradient id="burgundyArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B1538" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#8B1538" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <line x1="20" y1="98" x2="420" y2="98" stroke="#EAE2D3" strokeWidth="1" />
                  <path d={combinedGeo.areaPath} fill="url(#burgundyArea)" />
                  <path
                    d={combinedGeo.linePath}
                    fill="none"
                    stroke="#8B1538"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  {activePoint && (
                    <g>
                      <circle cx={activePoint.x} cy={activePoint.y} r="5" fill="#8B1538" fillOpacity="0.2" />
                      <circle
                        cx={activePoint.x}
                        cy={activePoint.y}
                        r="3.2"
                        fill="#FFFFFF"
                        stroke="#8B1538"
                        strokeWidth="2"
                      />
                      <text
                        x={activePoint.x}
                        y={Math.max(12, activePoint.y - 9)}
                        textAnchor="middle"
                        fill="#8B1538"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="monospace"
                      >
                        {formatWholeRupees(activePoint.amount)}
                      </text>
                    </g>
                  )}
                  {combinedGeo.coords.map((pt, idx) => (
                    <g key={pt.label}>
                      <text
                        x={pt.x}
                        y="115"
                        textAnchor="middle"
                        fill="#7B7167"
                        fontSize="9"
                      >
                        {pt.label}
                      </text>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="12"
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredPointIdx(idx)}
                        onClick={() => setHoveredPointIdx(idx)}
                      />
                    </g>
                  ))}
                </svg>

                <button
                  type="button"
                  onClick={() => setSubTab('tree')}
                  className="w-full py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EDE2] border border-[#EAE2D3] text-xs font-semibold text-[#8B1538] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>Expand Referrals Tree</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </section>

              {/* Income Calculator Mini Calc Widget (Preserves Existing Modal) */}
              <section
                aria-label="Income Calculator Launcher"
                className="rounded-xl bg-white border border-[#EAE2D3] p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#1E1B18]">Income Calculator</h2>
                    <p className="text-[11px] text-[#6D645B]">
                      55%–71% active + 5% Tier 1 passive
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-lg bg-[#8B1538]/10 text-[#8B1538] flex items-center justify-center">
                    <Calculator className="w-4 h-4" />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenCalculator}
                  className="w-full py-2 rounded-lg bg-[#8B1538] hover:bg-[#70102D] text-white font-semibold text-xs cursor-pointer"
                >
                  Open Income Calculator
                </button>
              </section>

              {/* Your Affiliate Link & Share */}
              <section
                aria-label="Your Affiliate Link"
                className="rounded-xl bg-white border border-[#D4AF37]/65 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#1E1B18]">Your Affiliate Link</h2>
                  <button
                    type="button"
                    onClick={handleOpenQrModal}
                    aria-label="Show Affiliate QR Code"
                    className="w-7 h-7 rounded-lg border border-[#D4AF37]/50 bg-[#FAF8F5] text-[#8B1538] flex items-center justify-center cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-[#6D645B]">
                  Earn 55%–71% direct commission + 5% Tier 1 passive override:
                </p>
                <div className="w-full px-3 py-2 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] text-xs font-mono text-[#1E1B18] truncate">
                  {shortDisplayLink}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#8B1538] hover:bg-[#70102D] text-white font-semibold text-xs cursor-pointer"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </section>
            </div>

            {/* RIGHT / CENTER 8 COLUMNS: Active vs Passive Breakdown + Recent Payout History */}
            <div className="lg:col-span-8 space-y-4">
              {/* ACTIVE VS PASSIVE INCOME BREAKDOWN (Gold Bordered Cards matching Reference Image) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Direct Referral Income (Active Income) */}
                <section
                  aria-label="Direct Referral Income"
                  className="rounded-xl bg-white border border-[#D4AF37]/80 p-4 sm:p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-[#1E1B18]">
                      Direct Referral Income
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-[#8B1538]/10 text-[#8B1538] text-[10px] font-bold">
                      Active Income
                    </span>
                  </div>

                  <p
                    className="text-2xl sm:text-3xl font-extrabold text-[#1E1B18] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {formatWholeRupees(metrics.directIncome)}
                  </p>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-[#6D645B]">
                      <span>
                        Level {metrics.levelNumber}: {metrics.levelTitle} ({metrics.currentCommissionPercent}%)
                      </span>
                      <span className="font-semibold text-[#8B1538]">
                        {progression.nextTier
                          ? `${metrics.referralsNeededForNext} to ${metrics.nextCommissionPercent}%`
                          : 'Max 71%'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EFE8DC] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#8B1538] to-[#D4AF37]"
                        style={{ width: `${metrics.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <svg
                    viewBox="0 0 360 86"
                    className="w-full h-[68px]"
                    role="img"
                    aria-label="Direct referral income curve"
                  >
                    <defs>
                      <linearGradient id="directIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#8B1538" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#8B1538" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    <path d={directGeo.areaPath} fill="url(#directIncomeGrad)" />
                    <path
                      d={directGeo.linePath}
                      fill="none"
                      stroke="#8B1538"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </section>

                {/* Tier 1 Passive Override (5%) */}
                <section
                  aria-label="Tier 1 Passive Override"
                  className="rounded-xl bg-white border border-[#D4AF37]/80 p-4 sm:p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs sm:text-sm font-bold text-[#1E1B18]">
                      Tier 1 Passive Override (5%)
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#7A5908] text-[10px] font-bold">
                      Passive Income
                    </span>
                  </div>

                  <p
                    className="text-2xl sm:text-3xl font-extrabold text-[#1E1B18] tabular-nums"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {formatWholeRupees(metrics.passiveIncome)}
                  </p>

                  <p className="text-[11px] text-[#6D645B]">
                    5% override earned automatically on sales closed by your Tier-1 direct partners.
                  </p>

                  {/* Mini Bar Sparkline */}
                  <div className="h-[72px] flex items-end gap-1.5 pt-2" aria-hidden="true">
                    {passiveSeries.slice(-10).map((pt, idx) => {
                      const maxVal = Math.max(...passiveSeries.map((x) => x.amount), 1);
                      const pct = pt.amount > 0 ? Math.max(18, Math.round((pt.amount / maxVal) * 100)) : 14;
                      return (
                        <div key={`${pt.label}-${idx}`} className="flex-1 flex flex-col items-center justify-end h-full">
                          <span
                            className={`w-full rounded-t-xs ${
                              pt.amount > 0 ? 'bg-[#8B1538]' : 'bg-[#EAE2D3]'
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* RECENT PAYOUT HISTORY TABLE (Matches Desktop + Mobile Reference Images) */}
              <section
                aria-label="Recent Payout History"
                className="rounded-xl bg-white border border-[#EAE2D3] overflow-hidden shadow-xs"
              >
                <div className="px-4 sm:px-5 py-3.5 border-b border-[#EAE2D3] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#1E1B18]">
                      Recent Payout History
                    </h2>
                    <p className="text-[11px] text-[#6D645B]">
                      All settlements in ₹ via UPI ID &amp; Bank Transfer (IMPS/NEFT)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWithdrawPanelOpen(true)}
                    className="text-xs font-bold text-[#8B1538] hover:underline cursor-pointer"
                  >
                    + New Withdrawal
                  </button>
                </div>

                {userWithdrawals.length === 0 ? (
                  <div className="px-5 py-8 text-center space-y-2">
                    <p className="text-xs font-semibold text-[#1E1B18]">
                      No payout requests submitted yet.
                    </p>
                    <p className="text-[11px] text-[#6D645B]">
                      {metrics.withdrawalUnlocked
                        ? 'Your withdrawals are unlocked — click Withdraw Payouts & History above to request an instant UPI or IMPS payout.'
                        : `Complete 2 direct referrals (${lockLabel}) to unlock instant ₹ payouts.`}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FAF8F5] text-[#6D645B] border-b border-[#EAE2D3]">
                          <tr>
                            <th className="px-4 py-2.5 font-semibold">Date</th>
                            <th className="px-4 py-2.5 font-semibold">Amount</th>
                            <th className="px-4 py-2.5 font-semibold">Method</th>
                            <th className="px-4 py-2.5 font-semibold">Status</th>
                            <th className="px-4 py-2.5 font-semibold">Transaction ID</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0E9DC]">
                          {userWithdrawals.map((w) => (
                            <tr key={w.id} className="text-[#1E1B18]">
                              <td className="px-4 py-3 whitespace-nowrap text-[#5C534A]">
                                {formatShortDate(w.createdAt)}
                              </td>
                              <td
                                className="px-4 py-3 font-bold tabular-nums whitespace-nowrap"
                                style={{ fontFamily: 'var(--font-mono)' }}
                              >
                                {formatWholeRupees(w.amount)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-[#3D3630]">
                                <span className="inline-flex items-center gap-1.5">
                                  {w.method === 'UPI' ? (
                                    <Smartphone className="w-3.5 h-3.5 text-[#8B1538]" />
                                  ) : (
                                    <Building2 className="w-3.5 h-3.5 text-[#8B1538]" />
                                  )}
                                  <span>{w.destinationLabel || w.method}</span>
                                </span>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    w.status === 'Completed'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : w.status === 'Processing'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {w.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-mono text-[11px] text-[#5C534A] whitespace-nowrap">
                                {w.transactionId}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile List */}
                    <div className="sm:hidden divide-y divide-[#F0E9DC]">
                      {userWithdrawals.map((w) => (
                        <div key={w.id} className="px-4 py-3 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1E1B18]">
                              {formatShortDate(w.createdAt)}
                            </p>
                            <p className="text-[11px] text-[#6D645B] truncate">
                              {w.method} &bull; {w.transactionId}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="text-xs font-bold text-[#1E1B18] tabular-nums"
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {formatWholeRupees(w.amount)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                w.status === 'Completed'
                                  ? 'bg-emerald-600 text-white'
                                  : w.status === 'Processing'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-rose-600 text-white'
                              }`}
                            >
                              {w.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>

              {/* BROADCAST WIDGET (Strictly "Broadcast" — NO word "Admin") */}
              <section
                aria-label="Broadcast"
                className="rounded-xl bg-white border border-[#D4AF37]/50 p-4 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[#8B1538]/10 text-[#8B1538] flex items-center justify-center">
                      <Megaphone className="w-3.5 h-3.5" />
                    </span>
                    <div>
                      <h2 className="text-xs sm:text-sm font-bold text-[#1E1B18]">Broadcast</h2>
                      <p className="text-[10.5px] text-[#6D645B]">Read-only announcements</p>
                    </div>
                  </div>
                  {onOpenChats && (
                    <button
                      type="button"
                      onClick={onOpenChats}
                      className="text-xs font-bold text-[#8B1538] hover:underline cursor-pointer"
                    >
                      Open Chats
                    </button>
                  )}
                </div>

                {broadcasts.length === 0 ? (
                  <p className="text-xs text-[#6D645B]">
                    No broadcasts yet. Official updates will sync here automatically.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {broadcasts.slice(0, 2).map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] p-2.5 text-xs"
                      >
                        <p className="font-bold text-[#1E1B18] truncate">{msg.title}</p>
                        <p className="text-[11px] text-[#5C534A] line-clamp-2 mt-0.5">{msg.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* REFERRALS & TREE FULL SECTION (Shown on 'tree' tab AND expandable at bottom of dashboard) */}
        {(subTab === 'tree' || subTab === 'dashboard') && (
          <section
            id="referrals-tree-section"
            aria-label="Your Referrals Tree"
            className="rounded-xl bg-white border border-[#EAE2D3] p-4 sm:p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setTreeCollapsed((c) => !c)}
                className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[#1E1B18] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <span>Your Referrals Tree ({metrics.totalReferrals})</span>
                {treeCollapsed ? (
                  <ChevronDown className="w-4 h-4 text-[#6D645B]" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-[#6D645B]" />
                )}
              </button>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-[#6D645B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={treeSearch}
                  onChange={(e) => setTreeSearch(e.target.value)}
                  placeholder="Search tree..."
                  aria-label="Search referrals tree"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#EAE2D3] focus:border-[#8B1538] focus:outline-none text-xs text-[#1E1B18]"
                />
              </div>
            </div>

            {!treeCollapsed && (
              <div className="mt-3 overflow-x-auto">
                {!filteredTree ? (
                  <p className="py-5 text-center text-xs text-[#6D645B]">
                    No referrals matched &ldquo;{effectiveTreeQuery}&rdquo;.
                  </p>
                ) : (filteredTree.children?.length ?? 0) === 0 ? (
                  <div className="rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/40 p-5 text-center space-y-1.5">
                    <p className="text-xs font-bold text-[#1E1B18]">
                      {filteredTree.name} ({filteredTree.metaLabel})
                    </p>
                    <p className="text-xs text-[#6D645B]">
                      No referrals yet &mdash; share your unique referral link to grow your Direct &amp; Tier-1 Passive tree.
                    </p>
                  </div>
                ) : (
                  <div className="min-w-[330px]">
                    <button
                      type="button"
                      onClick={() => toggleTreeExpand(filteredTree.id)}
                      className="w-full flex items-center gap-2 py-2 text-xs font-bold text-[#1E1B18] hover:text-[#8B1538] border-b border-[#EAE2D3] text-left cursor-pointer"
                    >
                      <span className="text-[#8B1538] font-mono text-[11px]" aria-hidden="true">
                        {expandedNodes[filteredTree.id] ?? true ? '▼' : '▶'}
                      </span>
                      <span>
                        {filteredTree.name}{' '}
                        <span className="font-normal text-[#6D645B]">
                          ({filteredTree.metaLabel})
                        </span>
                      </span>
                    </button>

                    {(expandedNodes[filteredTree.id] ?? true) && (
                      <div className="relative before:content-[''] before:absolute before:left-[8px] before:top-0 before:bottom-2 before:w-px before:bg-[#D4AF37]/45">
                        {(filteredTree.children ?? []).map((child, idx) =>
                          renderTreeChildRow(
                            child,
                            1,
                            idx === (filteredTree.children?.length ?? 0) - 1,
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* PROMO & MARKETING KIT SECTION */}
        {(subTab === 'promo' || subTab === 'dashboard') && (
          <section
            id="promo-tools-section"
            aria-label="Promo and Marketing Kit"
            className="rounded-xl bg-white border border-[#EAE2D3] p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-[#1E1B18]">
                  Promo &amp; Marketing Kit
                </h2>
                <p className="text-[11px] text-[#6D645B]">
                  Download verified course brochures, social banners, and WhatsApp swipe scripts.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {PROMO_RESOURCE_SLOTS.map((slot) => {
                const published = Boolean(findPublishedResourceForSlot(slot));
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={downloadingId === slot.id}
                    onClick={() => handlePromoAction(slot)}
                    className={`w-full px-3.5 py-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer text-center ${
                      published
                        ? 'bg-[#FBF6EA] border-[#D4AF37] text-[#8B1538]'
                        : 'bg-[#FAF8F5] border-[#EAE2D3] hover:border-[#8B1538]/40 text-[#3D3630]'
                    }`}
                  >
                    {slot.kind === 'pdf' ? (
                      <FileText className="w-4 h-4 text-[#8B1538] shrink-0" />
                    ) : slot.kind === 'banners' ? (
                      <Share2 className="w-4 h-4 text-[#8B1538] shrink-0" />
                    ) : (
                      <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <span className="truncate">
                      {downloadingId === slot.id ? 'Generating PDF...' : slot.title}
                    </span>
                    {slot.kind === 'pdf' && (
                      <ArrowDownToLine className="w-3.5 h-3.5 text-[#8B1538] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {(brandCampaigns ?? []).filter((c) => c.status === 'Active' && isSafeExternalHttpUrl(c.targetUrl)).length > 0 && (
              <div className="pt-3 border-t border-[#EAE2D3]">
                <p className="text-xs font-bold text-[#8B1538] mb-2">
                  Featured Brand Partner Deals
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {(brandCampaigns ?? [])
                    .filter((c) => c.status === 'Active' && isSafeExternalHttpUrl(c.targetUrl))
                    .map((camp) => (
                      <a
                        key={camp.id}
                        href={camp.targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/50 hover:border-[#8B1538] transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-[#8B1538]">
                            {camp.badgeLabel} &bull; {camp.adType}
                          </span>
                          <p className="text-xs font-bold text-[#1E1B18] truncate">
                            {camp.partnerName.replace(/^Partner \d+:\s*/i, '')}
                          </p>
                          <p className="text-[11px] text-[#6D645B] truncate">{camp.placement}</p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-[#8B1538] shrink-0" />
                      </a>
                    ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Affiliate QR Code Modal */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Affiliate Referral QR Code"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#D4AF37] p-5 space-y-4 shadow-2xl text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E1B18]">Partner Referral QR Code</h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Close QR Modal"
                className="w-7 h-7 rounded-lg bg-[#FAF8F5] flex items-center justify-center text-[#5C534A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {qrDataUrl && (
              <div className="mx-auto w-52 h-52 rounded-xl bg-white p-3 border border-[#D4AF37]/40">
                <img src={qrDataUrl} alt="Referral QR Code" className="w-full h-full" />
              </div>
            )}
            <p className="text-xs font-mono text-[#8B1538]">{shortDisplayLink}</p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full py-2.5 rounded-lg bg-[#8B1538] text-white font-bold text-xs cursor-pointer"
            >
              {copiedLink ? 'Copied Referral Link!' : 'Copy Referral Link'}
            </button>
          </div>
        </div>
      )}

      {/* External Resource Link Modal */}
      {activeLinkResource && activeLinkResource.url && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Published Resource"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#D4AF37] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E1B18]">{activeLinkResource.title}</h3>
              <button
                type="button"
                onClick={() => setActiveLinkResource(null)}
                aria-label="Close Resource Modal"
                className="w-7 h-7 rounded-lg bg-[#FAF8F5] flex items-center justify-center text-[#5C534A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#5C534A] break-all">{activeLinkResource.url}</p>
            {isSafeExternalHttpUrl(activeLinkResource.url) ? (
              <a
                href={activeLinkResource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 rounded-lg bg-[#8B1538] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Uploaded Resource</span>
              </a>
            ) : (
              <p className="text-xs font-medium text-rose-700">
                External link unavailable because the URL format is invalid.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Social Media Graphics & Banners Modal */}
      {bannersModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Social Media Graphics and Banners"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#D4AF37] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E1B18]">Social Media Graphics &amp; Banners</h3>
              <button
                type="button"
                onClick={() => setBannersModalOpen(false)}
                aria-label="Close Banners Modal"
                className="w-7 h-7 rounded-lg bg-[#FAF8F5] flex items-center justify-center text-[#5C534A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: 'ig-story',
                  title: 'Instagram Post (1080×1080)',
                  sub: 'Start with ₹499 Startup Pack • Verified Certificates',
                  file: 'EduCash-Instagram-Banner.png',
                },
                {
                  id: 'li-post',
                  title: 'LinkedIn Career Banner (1080×1080)',
                  sub: 'Master Full Stack, Meta Ads, Figma & AI Skills',
                  file: 'EduCash-LinkedIn-Banner.png',
                },
              ].map((banner) => (
                <div
                  key={banner.id}
                  className="rounded-xl bg-[#FAF8F5] border border-[#D4AF37]/50 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold text-[#8B1538]">{banner.title}</p>
                    <p className="mt-1 text-[11px] text-[#5C534A]">{banner.sub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadPromoBannerPng(shortDisplayLink, banner.sub, banner.file)}
                    className="w-full py-2 rounded-lg bg-[#8B1538] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp & LinkedIn Swipe Texts Modal */}
      {swipesModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="WhatsApp and LinkedIn Swipe Texts"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#D4AF37] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E1B18]">
                WhatsApp &amp; LinkedIn Swipe Texts
              </h3>
              <button
                type="button"
                onClick={() => setSwipesModalOpen(false)}
                aria-label="Close Swipes Modal"
                className="w-7 h-7 rounded-lg bg-[#FAF8F5] flex items-center justify-center text-[#5C534A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {swipeEntries.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#6D645B]">
                Resource not uploaded yet. Check back soon.
              </p>
            ) : (
              <div className="space-y-3">
                {swipeEntries.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl bg-[#FAF8F5] border border-[#EAE2D3] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#8B1538]">{tpl.channel}</span>
                      <button
                        type="button"
                        onClick={() => handleCopySwipe(tpl.id, tpl.copy)}
                        className="px-2.5 py-1 rounded-md bg-white border border-[#D4AF37] text-[11px] font-semibold text-[#8B1538] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSwipeId === tpl.id ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedSwipeId === tpl.id ? 'Copied' : 'Copy Text'}</span>
                      </button>
                    </div>
                    <p className="text-xs text-[#3D3630] whitespace-pre-line leading-relaxed">
                      {tpl.copy}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
