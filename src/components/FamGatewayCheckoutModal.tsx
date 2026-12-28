import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { formatWholeRupees, getTierById, type TierId } from '../utils/affiliateEngine';
import { fetchPaymentJson } from '../utils/paymentClient';

export interface ClientPaymentReceipt {
  orderId: string;
  packId: TierId;
  amount: number;
  utrNumber: string;
  buyerEmail: string;
  issuedAt: string;
  sig: string;
}

interface FamGatewayOrderResponse {
  ok: boolean;
  orderId: string;
  packId: TierId;
  packName: string;
  amount: number;
  mode: 'live';
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  upiIntent: string;
  checkoutUrl: string | null;
  qrDataUrl: string;
  sessionToken?: string;
  error?: string;
}

interface FamGatewayCheckoutModalProps {
  isOpen: boolean;
  packId: TierId;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  userId?: string;
  onClose: () => void;
  onPaymentConfirmed: (result: {
    orderId: string;
    utrNumber: string | null;
    paymentReceipt: ClientPaymentReceipt;
  }) => Promise<void> | void;
}

export const FamGatewayCheckoutModal: React.FC<FamGatewayCheckoutModalProps> = ({
  isOpen,
  packId,
  buyerName,
  buyerEmail,
  buyerPhone,
  userId,
  onClose,
  onPaymentConfirmed,
}) => {
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [order, setOrder] = useState<FamGatewayOrderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedUtr, setConfirmedUtr] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const pack = getTierById(packId);

  useEffect(() => {
    if (!isOpen) {
      setOrder(null);
      setError(null);
      setConfirmedUtr(null);
      return;
    }

    let cancelled = false;
    const initOrder = async () => {
      setLoadingOrder(true);
      setError(null);
      const result = await fetchPaymentJson<FamGatewayOrderResponse>('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packId,
          buyerName,
          buyerEmail,
          buyerPhone,
          userId,
        }),
      });
      if (cancelled) return;
      if (!result.ok || !result.data) {
        setError(result.error || 'Could not initialize UPI checkout. Please tap Retry.');
      } else {
        setOrder(result.data);
      }
      setLoadingOrder(false);
    };

    void initOrder();
    return () => {
      cancelled = true;
    };
  }, [isOpen, packId, buyerName, buyerEmail, buyerPhone, userId, retryToken]);

  if (!isOpen) return null;

  const handleVerifyStatus = async () => {
    if (!order) return;
    setVerifying(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ orderId: order.orderId });
      if (order.sessionToken) {
        qs.set('token', order.sessionToken);
      }
      const result = await fetchPaymentJson<{
        ok: boolean;
        status?: 'PENDING' | 'SUCCESS' | 'FAILED';
        utrNumber?: string | null;
        paymentReceipt?: ClientPaymentReceipt | null;
        error?: string;
      }>(`/api/payments/verify-order?${qs.toString()}`);

      if (!result.ok || !result.data) {
        setError(result.error || 'Unable to verify payment status.');
        return;
      }

      const data = result.data;
      if (data.status === 'SUCCESS' && data.paymentReceipt && data.paymentReceipt.sig) {
        setConfirmedUtr(data.utrNumber ?? order.orderId);
        await onPaymentConfirmed({
          orderId: order.orderId,
          utrNumber: data.utrNumber ?? null,
          paymentReceipt: data.paymentReceipt,
        });
      } else if (data.status === 'FAILED') {
        setError('Payment failed or expired. Please retry UPI payment.');
      } else {
        setError('Payment is still pending. Scan QR or pay via UPI app first, then verify again.');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="famgateway-checkout-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#11151F] border border-[#D4AF37]/45 p-5 sm:p-6 text-white shadow-2xl my-auto">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#F3DC8B]">
              <QrCode className="w-4 h-4" />
            </span>
            <div>
              <h2 id="famgateway-checkout-title" className="text-base font-bold text-white">
                FamGateway UPI Checkout
              </h2>
              <p className="text-[11px] text-slate-400">
                {pack.packName} &bull; Instant Enrollment Activation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI Checkout"
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-xl bg-[#0B0E14] border border-[#D4AF37]/30 px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Payable Amount (INR)</p>
              <p
                className="text-2xl font-bold text-[#F3DC8B] tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {formatWholeRupees(order?.amount ?? pack.packagePrice)}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-400">
              <p className="font-semibold text-white">{pack.packName}</p>
              {order && <p className="font-mono text-[10px]">{order.orderId}</p>}
            </div>
          </div>

          {loadingOrder && (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-6 h-6 animate-spin text-[#D4AF37]" />
              <span>Generating secure UPI QR &amp; checkout session...</span>
            </div>
          )}

          {!loadingOrder && order && !confirmedUtr && (
            <>
              <div className="flex flex-col items-center rounded-xl bg-white p-4 text-slate-900">
                <img
                  src={order.qrDataUrl}
                  alt={`Scan UPI QR to pay ${formatWholeRupees(order.amount)}`}
                  className="w-44 h-44 object-contain"
                />
                <p className="mt-2 text-xs font-semibold text-slate-700">
                  Scan with PhonePe, GPay, Paytm, or FamApp
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={order.upiIntent}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5 text-[#F3DC8B]" />
                  <span>Open UPI App</span>
                </a>

                {order.checkoutUrl ? (
                  <a
                    href={order.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#F3DC8B]" />
                    <span>Hosted Checkout</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerifyStatus()}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <span>{verifying ? 'Checking...' : 'Check Payment Status'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleVerifyStatus()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>I Have Paid — Verify &amp; Activate</span>
              </button>
            </>
          )}

          {confirmedUtr && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 p-4 text-center space-y-1">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-white">Payment Verified!</p>
              <p className="text-xs text-emerald-200 font-mono">Ref: {confirmedUtr}</p>
            </div>
          )}

          {error && (
            <div className="space-y-2.5">
              <p
                role="alert"
                className="rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
              >
                {error}
              </p>
              {!order && !loadingOrder && (
                <button
                  type="button"
                  onClick={() => setRetryToken((prev) => prev + 1)}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#E5B84B] text-[#0B0E14] font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry UPI Checkout</span>
                </button>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>256-Bit Verified UPI Settlement &bull; Automatic Commission Routing</span>
          </div>
        </div>
      </div>
    </div>
  );
};
