# EduCash Security Specification & Payload-First Audit

## Roles
- **User**: Authenticated & email-verified learner/affiliate (`request.auth != null && request.auth.token.email_verified == true`).
- **Admin**: Founder/Admin (`exists(/databases/$(database)/documents/admins/$(request.auth.uid))` OR verified founder email `priyanshu3472@gmail.com`).

## Collection Security Matrix
1. `/users/{userId}`: Private PII (`email`, `phone`). Only `isOwner(userId)` or `isAdmin()` may `get` or write. `list` allowed ONLY for `isAdmin()`. Users cannot self-escalate `tierId` arbitrarily on arbitrary fields or tamper with `createdAt`/`userId`.
2. `/admins/{userId}`: Readable by `isOwner(userId)` or `isAdmin()`. Writable ONLY by existing `isAdmin()`. Prevents client-side self-promotion.
3. `/referralCodes/{code}`: Public-safe non-PII (`code`, `referrerUid`, `referrerFirstName`, `activeTierId`). `get` allowed for signed-in users (`isSignedIn()`), `list` blocked (`if false`). `create` allowed ONLY when `!exists(...)`, `referrerUid == request.auth.uid`, and `code` matches `^[a-z]{3}-[a-z0-9]{4,8}$`. Immutable after creation (`update`, `delete` blocked except admin).
4. `/referrals/{referralId}`: `get` & `list` restricted to `resource.data.referrerUid == request.auth.uid || resource.data.referredUid == request.auth.uid || isAdmin()`. `create` allowed for verified buyer (`request.resource.data.referredUid == request.auth.uid`) when `referrerUid != request.auth.uid` (no self-referrals!) and `referralCodes` check passes. Updates restricted to `isAdmin()`.
5. `/orders/{orderId}`: `get` & `list` restricted to `resource.data.userId == request.auth.uid || resource.data.referredBy == request.auth.uid || isAdmin()`. `create` allowed for verified buyer (`userId == request.auth.uid`). Immutable after creation except `isAdmin()`.
6. `/broadcasts/{broadcastId}`: Read (`get`, `list`) allowed for `isSignedIn()`. Create/Update/Delete strictly `isAdmin()` ONLY. Affiliates can NEVER reply or write.
7. `/supportTickets/{ticketId}`: `get` & `list` restricted to `resource.data.userId == request.auth.uid || isAdmin()`. `create` allowed for verified owner (`userId == request.auth.uid`, initial `status == 'Submitted'`). `update` allowed for `isAdmin()` OR owner updating ONLY `lastMessagePreview` & `updatedAt` while existing `status != 'Resolved'` (Terminal State Lock).
8. `/supportTickets/{ticketId}/messages/{messageId}`: Read allowed for ticket owner or `isAdmin()`. `create` allowed for `isAdmin()` OR ticket owner ONLY when parent ticket `status != 'Resolved'` and `senderUid == request.auth.uid && senderRole == 'user'`. Immutable (`update`/`delete` forbidden).
9. `/resources/{resourceId}`: Read (`get`, `list`) allowed for `isSignedIn()`. Write (`create`, `update`, `delete`) strictly `isAdmin()`.
10. `/notifications/{notificationId}`: `get` & `list` restricted to `resource.data.targetUid == request.auth.uid || isAdmin()`. `create` allowed for `isAdmin()` or self-notification (`targetUid == request.auth.uid`). `update` allowed for `isAdmin()` or owner flipping ONLY `read == true`.

## Red Team Conflict Report Checklist
- **Shadow Update Test**: Every `create` uses `hasAll` + `hasOnly`, and every `update` uses `affectedKeys().hasOnly(...)` + full entity helper.
- **Email Spoofing Test**: Bootstrapped email check requires `request.auth.token.email_verified == true`.
- **PII Blanket Test**: `/users/{userId}` blocks non-owners; `/referralCodes/{code}` contains zero email/phone PII.
- **Query Trust Test**: Every `allow list` verifies `resource.data` ownership/target constraints directly.
- **Terminal State Lock**: Resolved support tickets reject user updates and user replies.
- **Value Poisoning**: All string fields bounded by `.size()`, all enums explicitly checked, all IDs match `^[a-zA-Z0-9_\-]+$`, timestamps verified against `request.time`.
