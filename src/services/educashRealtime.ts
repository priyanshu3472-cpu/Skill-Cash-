import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  evaluateUserProgression,
  routePurchaseFunds,
  type PayoutMethod,
  type PurchaseOrderRecord,
  type TierId,
  type UserAccount,
  type WithdrawalRecord,
  type WithdrawalStatus,
} from '../utils/affiliateEngine';
import {
  generateCandidateReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from '../utils/referralAttribution';

export const FOUNDER_ADMIN_EMAIL = 'priyanshu3472@gmail.com';

export type BroadcastTag = 'ANNOUNCEMENT' | 'RESOURCE UPDATE' | 'PAYOUT NOTICE';
export type TicketCategory =
  | 'Affiliate Payout'
  | 'Course Access'
  | 'Certificate Issue'
  | 'Technical/Other';
export type TicketStatus = 'Submitted' | 'In Progress' | 'Resolved';
export type ResourceCategory =
  | 'promo_brochure'
  | 'promo_startup'
  | 'promo_banners'
  | 'promo_swipes'
  | 'course_resource';

export interface BroadcastItem {
  id: string;
  tag: BroadcastTag;
  title: string;
  body: string;
  createdByUid: string;
  createdAtIso: string;
}

export interface SupportTicketItem {
  id: string;
  ticketCode: string;
  userId: string;
  userName: string;
  category: TicketCategory;
  subject: string;
  description: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  status: TicketStatus;
  priority: 'Normal' | 'High';
  assignedLabel: string;
  lastMessagePreview: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface TicketMessageItem {
  id: string;
  ticketId: string;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'support';
  body: string;
  createdAtIso: string;
}

export interface HubResourceItem {
  id: string;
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
  updatedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface UserNotificationItem {
  id: string;
  targetUid: string;
  title: string;
  body: string;
  kind: 'broadcast' | 'ticket' | 'referral' | 'resource';
  refId?: string;
  read: boolean;
  createdAtIso: string;
}

export interface ReferralEventRecord {
  id: string;
  referrerUid: string;
  referredUid: string;
  referredName: string;
  orderId: string;
  packageName: string;
  packagePrice: number;
  commissionAmount: number;
  overrideType?: 'direct' | 'passive_t1';
  directSellerUid?: string | null;
  status: 'Pending' | 'Counted';
  createdAtIso: string;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

export function sanitizeFirestoreId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function generateTicketCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const alpha = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 2);
  return `#TK-${digits}${alpha || 'EC'}`;
}

export async function checkIsAdminUser(uid: string, email?: string | null): Promise<boolean> {
  if (email && email.toLowerCase() === FOUNDER_ADMIN_EMAIL) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchUserProfile(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId ?? uid),
      fullName: String(data.fullName ?? 'EduCash Learner'),
      firstName: String(data.firstName ?? 'Learner'),
      email: String(data.email ?? ''),
      phone: String(data.phone ?? ''),
      referralCode: String(data.referralCode ?? ''),
      referredBy: data.referredBy ? String(data.referredBy) : null,
      tierId: (data.tierId as TierId) ?? 'startup',
      totalReferrals: Number(data.totalReferrals ?? 0),
      withdrawalUnlocked: Boolean(data.withdrawalUnlocked),
      hasCompletedPurchase: Boolean(data.hasCompletedPurchase),
      paidOrderId: data.paidOrderId ? String(data.paidOrderId) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupReferralCode(rawCode: string): Promise<{
  code: string;
  referrerUid: string;
  referrerFirstName: string;
  activeTierId: TierId;
  uplineUid: string | null;
} | null> {
  const code = normalizeReferralCode(rawCode);
  if (!isValidReferralCodeFormat(code)) return null;
  const path = `referralCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'referralCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      code: String(data.code ?? code),
      referrerUid: String(data.referrerUid ?? ''),
      referrerFirstName: String(data.referrerFirstName ?? 'Partner'),
      activeTierId: (data.activeTierId as TierId) ?? 'startup',
      uplineUid: data.uplineUid ? String(data.uplineUid) : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Registers a brand new user in Firestore:
 * - Atomically reserves a unique `<first3>-<5alnum>` referral code inside a transaction
 * - Validates optional referredByCode against /referralCodes/{code} and blocks self-referral
 * - Saves /users/{uid}, /orders/{orderId}, and /referrals/{referralId} when attributed
 */
export async function completeUserOnboarding(params: {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  packId: TierId;
  referralCodeInput: string;
  paymentOrderId: string;
  utrNumber?: string | null;
  paymentReceipt: unknown;
}): Promise<{ account: UserAccount; order: PurchaseOrderRecord | null }> {
  const trimmedName = params.fullName.trim().slice(0, 80);
  const firstName = (trimmedName.split(/\s+/)[0] || 'Learner').slice(0, 40);
  const cleanPhone = params.phone.trim().slice(0, 20);
  const cleanEmail = params.email.trim().slice(0, 120);
  const cleanPaymentOrderId = (params.paymentOrderId ?? '').trim();

  if (!/^FAM-[A-Za-z0-9_\-]{6,60}$/.test(cleanPaymentOrderId) || !params.paymentReceipt) {
    throw new Error('Verified FamGateway payment is required before creating an account.');
  }

  const verifyRes = await fetch('/api/payments/validate-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      receipt: params.paymentReceipt,
      orderId: cleanPaymentOrderId,
      packId: params.packId,
      buyerEmail: cleanEmail,
      uid: params.uid,
    }),
  });
  const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
    verified?: boolean;
    utrNumber?: string;
    error?: string;
  };
  if (!verifyRes.ok || !verifyJson.verified) {
    throw new Error(
      verifyJson.error || 'Payment verification failed. Complete UPI payment before activating your account.',
    );
  }

  const verifiedUtr = String(verifyJson.utrNumber ?? params.utrNumber ?? cleanPaymentOrderId).slice(0, 64);

  let referredByUid: string | null = null;
  let referredByCode: string | null = null;
  let referrerTierId: TierId | null = null;
  let passiveUplineUid: string | null = null;

  const trimmedRefInput = normalizeReferralCode(params.referralCodeInput || '');
  if (trimmedRefInput) {
    if (!isValidReferralCodeFormat(trimmedRefInput)) {
      throw new Error('Referral code must follow format abc-12345 (3 letters + hyphen + code).');
    }
    const found = await lookupReferralCode(trimmedRefInput);
    if (!found) {
      throw new Error('Referral code not found. Leave blank for direct enrollment or verify code.');
    }
    if (found.referrerUid === params.uid) {
      throw new Error('Self-referrals are not allowed.');
    }
    referredByUid = found.referrerUid;
    referredByCode = found.code;
    referrerTierId = found.activeTierId;
    passiveUplineUid = found.uplineUid && found.uplineUid !== params.uid ? found.uplineUid : null;
  }

  const userDocRef = doc(db, 'users', params.uid);
  let txResult: { reservedCode: string; existingAccount: UserAccount | null } = {
    reservedCode: '',
    existingAccount: null,
  };

  try {
    txResult = await runTransaction(db, async (tx) => {
      const existingUser = await tx.get(userDocRef);
      if (existingUser.exists()) {
        const data = existingUser.data();
        const code = String(data.referralCode ?? '');
        const existingAccount: UserAccount = {
          userId: String(data.userId ?? params.uid),
          fullName: String(data.fullName ?? trimmedName),
          firstName: String(data.firstName ?? firstName),
          email: String(data.email ?? cleanEmail),
          phone: String(data.phone ?? cleanPhone),
          referralCode: code,
          referredBy: data.referredBy ? String(data.referredBy) : null,
          tierId: (data.tierId as TierId) ?? params.packId,
          totalReferrals: Number(data.totalReferrals ?? 0),
          withdrawalUnlocked: Boolean(data.withdrawalUnlocked),
          hasCompletedPurchase: Boolean(data.hasCompletedPurchase),
        };
        return { reservedCode: code, existingAccount };
      }

      let candidate = '';
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const nextCandidate = generateCandidateReferralCode(trimmedName);
        const codeSnap = await tx.get(doc(db, 'referralCodes', nextCandidate));
        if (!codeSnap.exists()) {
          candidate = nextCandidate;
          break;
        }
      }
      if (!candidate) {
        throw new Error('Unable to generate unique referral code. Please retry.');
      }

      tx.set(doc(db, 'referralCodes', candidate), {
        code: candidate,
        referrerUid: params.uid,
        referrerFirstName: firstName,
        activeTierId: params.packId,
        uplineUid: referredByUid,
        createdAt: serverTimestamp(),
      });

      tx.set(userDocRef, {
        userId: params.uid,
        fullName: trimmedName,
        firstName,
        email: cleanEmail,
        phone: cleanPhone,
        referralCode: candidate,
        referredBy: referredByUid,
        referredByCode,
        tierId: params.packId,
        totalReferrals: 0,
        withdrawalUnlocked: false,
        hasCompletedPurchase: true,
        paidOrderId: cleanPaymentOrderId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { reservedCode: candidate, existingAccount: null };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  if (txResult.existingAccount) {
    return { account: txResult.existingAccount, order: null };
  }

  const reservedCode = txResult.reservedCode;
  const orderId = sanitizeFirestoreId('ORD');
  const order = routePurchaseFunds({
    orderId,
    userId: params.uid,
    buyerName: trimmedName,
    packId: params.packId,
    referredBy: referredByUid,
    referrerTierId,
    passiveReferrerUid: passiveUplineUid,
  });

  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderId: order.orderId,
      userId: order.userId,
      buyerName: order.buyerName,
      packageName: order.packageName,
      packagePrice: order.packagePrice,
      referredBy: order.referredBy,
      passiveReferrerUid: order.passiveReferrerUid ?? null,
      isDirectFounderSale: order.isDirectFounderSale,
      affiliateCommission: order.affiliateCommission,
      passiveOverrideCommission: order.passiveOverrideCommission,
      founderFundAmount: order.founderFundAmount,
      referrerTierAtSale: order.referrerTierAtSale,
      paymentOrderId: cleanPaymentOrderId,
      utrNumber: verifiedUtr,
      paymentProvider: 'FamGateway',
      paymentVerified: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  if (referredByUid) {
    const referralId = sanitizeFirestoreId('REF');
    try {
      await setDoc(doc(db, 'referrals', referralId), {
        id: referralId,
        referrerUid: referredByUid,
        referredUid: params.uid,
        referredName: trimmedName,
        orderId: order.orderId,
        packageName: order.packageName,
        packagePrice: order.packagePrice,
        commissionAmount: order.affiliateCommission,
        overrideType: 'direct',
        directSellerUid: null,
        status: 'Counted',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `referrals/${referralId}`);
    }

    if (order.passiveReferrerUid && order.passiveOverrideCommission > 0) {
      const passiveRefId = sanitizeFirestoreId('REFP');
      try {
        await setDoc(doc(db, 'referrals', passiveRefId), {
          id: passiveRefId,
          referrerUid: order.passiveReferrerUid,
          referredUid: params.uid,
          referredName: trimmedName,
          orderId: order.orderId,
          packageName: order.packageName,
          packagePrice: order.packagePrice,
          commissionAmount: order.passiveOverrideCommission,
          overrideType: 'passive_t1',
          directSellerUid: referredByUid,
          status: 'Counted',
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `referrals/${passiveRefId}`);
      }
    }
  }

  const account: UserAccount = {
    userId: params.uid,
    fullName: trimmedName,
    firstName,
    email: cleanEmail,
    phone: cleanPhone,
    referralCode: reservedCode,
    referredBy: referredByUid,
    tierId: params.packId,
    totalReferrals: 0,
    withdrawalUnlocked: false,
    hasCompletedPurchase: true,
    paidOrderId: cleanPaymentOrderId,
  };

  return { account, order };
}

export async function updateOwnPhoneOrName(
  uid: string,
  fullName: string,
  phone: string,
): Promise<void> {
  const cleanFull = fullName.trim().slice(0, 80);
  const firstName = (cleanFull.split(/\s+/)[0] || 'Learner').slice(0, 40);
  const cleanPhone = phone.trim().slice(0, 20);
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: cleanFull,
      firstName,
      phone: cleanPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Real-Time Subscriptions                                                    */
/* -------------------------------------------------------------------------- */

export function subscribeToBroadcasts(
  isAdmin: boolean,
  onData: (items: BroadcastItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'broadcasts'), orderBy('createdAt', 'desc'), limit(30))
    : query(
        collection(db, 'broadcasts'),
        where('tag', 'in', ['ANNOUNCEMENT', 'RESOURCE UPDATE', 'PAYOUT NOTICE']),
        limit(50),
      );
  return onSnapshot(
    q,
    (snap) => {
      const list: BroadcastItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          tag: (data.tag as BroadcastTag) ?? 'ANNOUNCEMENT',
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          createdByUid: String(data.createdByUid ?? ''),
          createdAtIso: toIsoString(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'broadcasts');
    },
  );
}

export async function publishBroadcast(params: {
  adminUid: string;
  tag: BroadcastTag;
  title: string;
  body: string;
}): Promise<string> {
  const id = sanitizeFirestoreId('bcast');
  try {
    await setDoc(doc(db, 'broadcasts', id), {
      id,
      tag: params.tag,
      title: params.title.trim().slice(0, 120),
      body: params.body.trim().slice(0, 1500),
      createdByUid: params.adminUid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `broadcasts/${id}`);
  }
}

export async function deleteBroadcast(broadcastId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'broadcasts', broadcastId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `broadcasts/${broadcastId}`);
  }
}

export function subscribeToSupportTickets(
  uid: string,
  isAdmin: boolean,
  onData: (tickets: SupportTicketItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'supportTickets'), orderBy('updatedAt', 'desc'), limit(50))
    : query(collection(db, 'supportTickets'), where('userId', '==', uid), limit(30));

  return onSnapshot(
    q,
    (snap) => {
      const items: SupportTicketItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ticketCode: String(data.ticketCode ?? '#TK-0000'),
          userId: String(data.userId ?? ''),
          userName: String(data.userName ?? 'Partner'),
          category: (data.category as TicketCategory) ?? 'Technical/Other',
          subject: String(data.subject ?? ''),
          description: String(data.description ?? ''),
          attachmentName: data.attachmentName ? String(data.attachmentName) : undefined,
          attachmentDataUrl: data.attachmentDataUrl ? String(data.attachmentDataUrl) : undefined,
          status: (data.status as TicketStatus) ?? 'Submitted',
          priority: data.priority === 'High' ? 'High' : 'Normal',
          assignedLabel: String(data.assignedLabel ?? 'Queued for Support'),
          lastMessagePreview: String(data.lastMessagePreview ?? ''),
          createdAtIso: toIsoString(data.createdAt),
          updatedAtIso: toIsoString(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'supportTickets');
    },
  );
}

export function subscribeToTicketMessages(
  ticketId: string,
  onData: (messages: TicketMessageItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'supportTickets', ticketId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: TicketMessageItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ticketId: String(data.ticketId ?? ticketId),
          senderUid: String(data.senderUid ?? ''),
          senderName: String(data.senderName ?? ''),
          senderRole: data.senderRole === 'support' ? 'support' : 'user',
          body: String(data.body ?? ''),
          createdAtIso: toIsoString(data.createdAt),
        };
      });
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, `supportTickets/${ticketId}/messages`);
    },
  );
}

export async function createSupportTicket(params: {
  userId: string;
  userName: string;
  category: TicketCategory;
  subject: string;
  description: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
}): Promise<SupportTicketItem> {
  const ticketId = sanitizeFirestoreId('ticket');
  const ticketCode = generateTicketCode();
  const cleanSubject = params.subject.trim().slice(0, 140);
  const cleanDesc = params.description.trim().slice(0, 2000);
  const preview = cleanDesc.slice(0, 120);
  const priority = params.category === 'Affiliate Payout' ? 'High' : 'Normal';

  const ticketDoc: Record<string, unknown> = {
    id: ticketId,
    ticketCode,
    userId: params.userId,
    userName: params.userName.trim().slice(0, 80),
    category: params.category,
    subject: cleanSubject,
    description: cleanDesc,
    status: 'Submitted',
    priority,
    assignedLabel: 'Queued for Support Team',
    lastMessagePreview: preview,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.attachmentName) {
    ticketDoc.attachmentName = params.attachmentName.slice(0, 140);
  }
  if (params.attachmentDataUrl && params.attachmentDataUrl.length <= 275000) {
    ticketDoc.attachmentDataUrl = params.attachmentDataUrl;
  }

  try {
    await setDoc(doc(db, 'supportTickets', ticketId), ticketDoc);
    const msgId = sanitizeFirestoreId('msg');
    await setDoc(doc(db, 'supportTickets', ticketId, 'messages', msgId), {
      id: msgId,
      ticketId,
      senderUid: params.userId,
      senderName: params.userName.trim().slice(0, 80),
      senderRole: 'user',
      body: cleanDesc,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${ticketId}`);
  }

  const nowIso = new Date().toISOString();
  return {
    id: ticketId,
    ticketCode,
    userId: params.userId,
    userName: params.userName,
    category: params.category,
    subject: cleanSubject,
    description: cleanDesc,
    attachmentName: params.attachmentName,
    attachmentDataUrl: params.attachmentDataUrl,
    status: 'Submitted',
    priority,
    assignedLabel: 'Queued for Support Team',
    lastMessagePreview: preview,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export async function sendTicketMessage(params: {
  ticket: SupportTicketItem;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'support';
  body: string;
}): Promise<void> {
  if (params.senderRole === 'user' && params.ticket.status === 'Resolved') {
    throw new Error('This ticket has been resolved. Raise a new ticket for further help.');
  }
  const cleanBody = params.body.trim().slice(0, 2000);
  if (!cleanBody) return;

  const msgId = sanitizeFirestoreId('msg');
  try {
    await setDoc(doc(db, 'supportTickets', params.ticket.id, 'messages', msgId), {
      id: msgId,
      ticketId: params.ticket.id,
      senderUid: params.senderUid,
      senderName: params.senderName.trim().slice(0, 80),
      senderRole: params.senderRole,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'supportTickets', params.ticket.id), {
      lastMessagePreview: `${params.senderRole === 'support' ? 'Support: ' : ''}${cleanBody}`.slice(0, 240),
      updatedAt: serverTimestamp(),
    });

    if (params.senderRole === 'support' && params.ticket.userId !== params.senderUid) {
      const notifId = sanitizeFirestoreId('notif');
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        targetUid: params.ticket.userId,
        title: `Reply on ${params.ticket.ticketCode}`,
        body: cleanBody.slice(0, 220),
        kind: 'ticket',
        refId: params.ticket.id,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `supportTickets/${params.ticket.id}/messages/${msgId}`,
    );
  }
}

export async function updateSupportTicketStatus(params: {
  ticket: SupportTicketItem;
  status: TicketStatus;
  assignedLabel?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', params.ticket.id), {
      status: params.status,
      assignedLabel:
        params.assignedLabel ??
        (params.status === 'Resolved'
          ? 'Resolved by Support Team'
          : params.status === 'In Progress'
            ? 'Assigned to Support Specialist'
            : 'Queued for Support Team'),
      updatedAt: serverTimestamp(),
    });

    const notifId = sanitizeFirestoreId('notif');
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      targetUid: params.ticket.userId,
      title: `Ticket ${params.ticket.ticketCode} is ${params.status}`,
      body:
        params.status === 'Resolved'
          ? `"${params.ticket.subject}" has been marked Resolved.`
          : `"${params.ticket.subject}" status updated to ${params.status}.`,
      kind: 'ticket',
      refId: params.ticket.id,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${params.ticket.id}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Admin-Managed Resource Hub                                                 */
/* -------------------------------------------------------------------------- */

export function subscribeToResources(
  isAdmin: boolean,
  onData: (items: HubResourceItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'resources'), limit(60))
    : query(collection(db, 'resources'), where('published', '==', true), limit(60));

  return onSnapshot(
    q,
    (snap) => {
      const items: HubResourceItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          slotKey: String(data.slotKey ?? ''),
          category: (data.category as ResourceCategory) ?? 'promo_brochure',
          courseId: data.courseId ? String(data.courseId) : undefined,
          title: String(data.title ?? ''),
          description: data.description ? String(data.description) : undefined,
          kind: (data.kind as HubResourceItem['kind']) ?? 'pdf',
          filename: data.filename ? String(data.filename) : undefined,
          url: data.url ? String(data.url) : undefined,
          sections: Array.isArray(data.sections) ? data.sections.map(String) : undefined,
          published: Boolean(data.published),
          updatedByUid: String(data.updatedByUid ?? ''),
          createdAtIso: toIsoString(data.createdAt),
          updatedAtIso: toIsoString(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'resources');
    },
  );
}

export async function saveHubResource(params: {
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
  adminUid: string;
}): Promise<string> {
  const id = params.id || sanitizeFirestoreId('res');
  const existingSnap = await getDoc(doc(db, 'resources', id));

  const payload: Record<string, unknown> = {
    id,
    slotKey: params.slotKey.trim().slice(0, 64),
    category: params.category,
    title: params.title.trim().slice(0, 140),
    kind: params.kind,
    published: params.published,
    updatedByUid: params.adminUid,
    createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.courseId) payload.courseId = params.courseId.trim().slice(0, 64);
  if (params.description) payload.description = params.description.trim().slice(0, 600);
  if (params.filename) payload.filename = params.filename.trim().slice(0, 140);
  if (params.url) payload.url = params.url.trim().slice(0, 600);
  if (params.sections && params.sections.length > 0) {
    payload.sections = params.sections.slice(0, 25).map((s) => s.slice(0, 600));
  }

  try {
    await setDoc(doc(db, 'resources', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `resources/${id}`);
  }
}

export async function deleteHubResource(resourceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'resources', resourceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `resources/${resourceId}`);
  }
}

/* -------------------------------------------------------------------------- */
/* Real-Time Referrals, Orders & Notifications                                */
/* -------------------------------------------------------------------------- */

export function subscribeToUserReferrals(
  uid: string,
  isAdmin: boolean,
  onData: (events: ReferralEventRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'referrals'), orderBy('createdAt', 'desc'), limit(100))
    : query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      const list: ReferralEventRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          referrerUid: String(data.referrerUid ?? ''),
          referredUid: String(data.referredUid ?? ''),
          referredName: String(data.referredName ?? 'Learner'),
          orderId: String(data.orderId ?? ''),
          packageName: String(data.packageName ?? ''),
          packagePrice: Number(data.packagePrice ?? 0),
          commissionAmount: Number(data.commissionAmount ?? 0),
          overrideType: data.overrideType === 'passive_t1' ? 'passive_t1' : 'direct',
          directSellerUid: data.directSellerUid ? String(data.directSellerUid) : null,
          status: data.status === 'Pending' ? 'Pending' : 'Counted',
          createdAtIso: toIsoString(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'referrals');
    },
  );
}

function mapOrderDoc(d: { id: string; data: () => Record<string, unknown> }): PurchaseOrderRecord {
  const data = d.data();
  return {
    orderId: String(data.orderId ?? d.id),
    userId: String(data.userId ?? ''),
    buyerName: String(data.buyerName ?? 'Learner'),
    packageName: String(data.packageName ?? ''),
    packagePrice: Number(data.packagePrice ?? 0),
    referredBy: data.referredBy ? String(data.referredBy) : null,
    passiveReferrerUid: data.passiveReferrerUid ? String(data.passiveReferrerUid) : null,
    isDirectFounderSale: Boolean(data.isDirectFounderSale),
    affiliateCommission: Number(data.affiliateCommission ?? 0),
    passiveOverrideCommission: Number(data.passiveOverrideCommission ?? 0),
    founderFundAmount: Number(data.founderFundAmount ?? 0),
    referrerTierAtSale: data.referrerTierAtSale ? String(data.referrerTierAtSale) : null,
    paymentOrderId: data.paymentOrderId ? String(data.paymentOrderId) : undefined,
    utrNumber: data.utrNumber ? String(data.utrNumber) : undefined,
    paymentProvider: data.paymentProvider === 'FamGateway' ? 'FamGateway' : undefined,
    paymentVerified: Boolean(data.paymentVerified),
    createdAt: toIsoString(data.createdAt),
  };
}

export function subscribeToUserOrders(
  uid: string,
  isAdmin: boolean,
  onData: (orders: PurchaseOrderRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  if (isAdmin) {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map(mapOrderDoc);
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        onData(list);
      },
      (err) => {
        if (onError) onError(err);
        else handleFirestoreError(err, OperationType.LIST, 'orders');
      },
    );
  }

  let directList: PurchaseOrderRecord[] = [];
  let passiveList: PurchaseOrderRecord[] = [];

  const emitMerged = () => {
    const byId = new Map<string, PurchaseOrderRecord>();
    for (const o of [...directList, ...passiveList]) {
      byId.set(o.orderId, o);
    }
    const merged = Array.from(byId.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
    onData(merged);
  };

  const unsubDirect = onSnapshot(
    query(collection(db, 'orders'), where('referredBy', '==', uid), limit(100)),
    (snap) => {
      directList = snap.docs.map(mapOrderDoc);
      emitMerged();
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'orders');
    },
  );

  const unsubPassive = onSnapshot(
    query(collection(db, 'orders'), where('passiveReferrerUid', '==', uid), limit(100)),
    (snap) => {
      passiveList = snap.docs.map(mapOrderDoc);
      emitMerged();
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'orders');
    },
  );

  return () => {
    unsubDirect();
    unsubPassive();
  };
}

export function subscribeToUserWithdrawals(
  uid: string,
  isAdmin: boolean,
  onData: (items: WithdrawalRecord[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(100))
    : query(collection(db, 'withdrawals'), where('userId', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snap) => {
      const list: WithdrawalRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: String(data.userId ?? ''),
          userName: data.userName ? String(data.userName) : undefined,
          amount: Number(data.amount ?? 0),
          method: data.method === 'Bank Transfer' ? 'Bank Transfer' : 'UPI',
          upiId: data.upiId ? String(data.upiId) : undefined,
          bankAccountNumber: data.bankAccountNumber ? String(data.bankAccountNumber) : undefined,
          bankIfsc: data.bankIfsc ? String(data.bankIfsc) : undefined,
          bankHolderName: data.bankHolderName ? String(data.bankHolderName) : undefined,
          destinationLabel: String(data.destinationLabel ?? ''),
          status:
            data.status === 'Completed'
              ? 'Completed'
              : data.status === 'Failed'
                ? 'Failed'
                : 'Processing',
          transactionId: String(data.transactionId ?? ''),
          createdAt: toIsoString(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'withdrawals');
    },
  );
}

export async function createWithdrawalRequest(params: {
  userId: string;
  userName: string;
  amount: number;
  method: PayoutMethod;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankHolderName?: string;
  destinationLabel: string;
}): Promise<WithdrawalRecord> {
  const id = sanitizeFirestoreId('wd');
  const transactionId = `EC${Date.now().toString().slice(-6)}${Math.random()
    .toString(36)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)}`;
  const payload: Record<string, unknown> = {
    id,
    userId: params.userId,
    userName: params.userName.trim().slice(0, 80),
    amount: Math.floor(params.amount),
    method: params.method,
    destinationLabel: params.destinationLabel.trim().slice(0, 120),
    status: 'Processing',
    transactionId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.upiId) payload.upiId = params.upiId.trim().slice(0, 100);
  if (params.bankAccountNumber) payload.bankAccountNumber = params.bankAccountNumber.trim().slice(0, 24);
  if (params.bankIfsc) payload.bankIfsc = params.bankIfsc.trim().toUpperCase().slice(0, 16);
  if (params.bankHolderName) payload.bankHolderName = params.bankHolderName.trim().slice(0, 80);

  try {
    await setDoc(doc(db, 'withdrawals', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `withdrawals/${id}`);
  }

  return {
    id,
    userId: params.userId,
    userName: params.userName,
    amount: Math.floor(params.amount),
    method: params.method,
    upiId: params.upiId,
    bankAccountNumber: params.bankAccountNumber,
    bankIfsc: params.bankIfsc,
    bankHolderName: params.bankHolderName,
    destinationLabel: params.destinationLabel,
    status: 'Processing',
    transactionId,
    createdAt: new Date().toISOString(),
  };
}

export async function updateWithdrawalStatus(
  withdrawalId: string,
  status: WithdrawalStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'withdrawals', withdrawalId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export function subscribeToUserNotifications(
  uid: string,
  onData: (items: UserNotificationItem[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('targetUid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: UserNotificationItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          targetUid: String(data.targetUid ?? uid),
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          kind: (data.kind as UserNotificationItem['kind']) ?? 'ticket',
          refId: data.refId ? String(data.refId) : undefined,
          read: Boolean(data.read),
          createdAtIso: toIsoString(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, 'notifications');
    },
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export function computeProgressionFromReferrals(
  user: UserAccount,
  referrals: ReferralEventRecord[],
) {
  const counted = referrals.filter((r) => r.referrerUid === user.userId && r.status === 'Counted').length;
  const effectiveTotal = Math.max(user.totalReferrals, counted);
  return {
    effectiveTotalReferrals: effectiveTotal,
    progression: evaluateUserProgression({
      startingTierId: user.tierId,
      totalReferrals: effectiveTotal,
      previouslyUnlocked: user.withdrawalUnlocked,
    }),
  };
}
