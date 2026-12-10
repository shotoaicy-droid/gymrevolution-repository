# Security Specification — Gym Revolution Authentication & RBAC

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are explicitly denied (`allow read, write: if false`).
2. **Verified Identity**: Write operations require a verified Firebase Auth identity (`email_verified == true` OR verified Firebase Phone Auth `sign_in_provider == 'phone'` with a non-empty `phone_number`).
3. **Admin Email Spoofing Guard**: Admin privileges check `request.auth.token.email == 'vikramakhade10@gmail.com' && request.auth.token.email_verified == true` or an admin-verified `staffRoles/{uid}` record with `role == 'admin'` and `active == true`.
4. **No Self-Assigned Roles or Fake Active Memberships**:
   - `/users/{userId}` never contains `role`, `isAdmin`, or `membershipStatus`.
   - `/staffRoles/{userId}` may only be created by an Admin or by a verified user matching an active `pending` `/staffInvitations/{inviteId}` for their exact verified email and exact `trainer` or `staff` role (never `admin`).
   - `/memberships/{userId}` may only be written as `pending_verification` by the owner or activated (`active` / `expired`) by Staff/Admin.
5. **PHI / Sensitive Health Data Isolation**: Health & safety disclosures live strictly at `/users/{userId}/private/health`, readable and writable only by the authenticated owner (or Admin), never exposed in ordinary `/users/{userId}` reads or general trainer/staff lists.
6. **Immutable Audit & Strict Timestamp Integrity**: All `createdAt`, `acceptedAt`, `issuedAt`, and `updatedAt` timestamps must equal `request.time`, and `uid` / `createdAt` remain immutable after creation.
7. **Query Enforcement**: Every `allow list` rule evaluates `resource.data` (or role-based lookup without `get()` inside non-role-gated `list` queries) to prevent collection scraping.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read on profile**: `GET /users/uid_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-user health disclosure read**: `GET /users/uid_victim/private/health` as `uid_trainer` or `uid_member2` -> `PERMISSION_DENIED`.
3. **Self-assigned admin role**: `CREATE /staffRoles/uid_attacker` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
4. **Self-assigned trainer without invitation**: `CREATE /staffRoles/uid_attacker` with `{ role: "trainer", inviteId: "fake" }` -> `PERMISSION_DENIED`.
5. **Email spoofing for admin**: `CREATE /staffInvitations/inv1` with `email: "vikramakhade10@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
6. **Self-activated gym membership**: `CREATE /memberships/uid_attacker` with `{ status: "active" }` -> `PERMISSION_DENIED`.
7. **Shadow field on user profile**: `CREATE /users/uid_1` with `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
8. **Cross-user order scraping**: `LIST /membershipOrders` by a regular member without `uid == auth.uid` filter -> `PERMISSION_DENIED`.
9. **Member verifying own payment order**: `UPDATE /membershipOrders/ord_1` as member setting `{ status: "verified" }` -> `PERMISSION_DENIED`.
10. **Member editing legal waiver text**: `UPDATE /gymSettings/legal` as member or trainer -> `PERMISSION_DENIED`.
11. **Oversized ID poisoning**: `CREATE /users/a...200chars` -> `PERMISSION_DENIED`.
12. **Client-forged timestamp**: `CREATE /users/uid_1` with `createdAt != request.time` -> `PERMISSION_DENIED`.
13. **Member / non-manager inventory mutation**: `CREATE /inventoryItems/inv_1` or `CREATE /inventoryMovements/mov_1` as `member`, `trainer`, or `receptionist` -> `PERMISSION_DENIED`.
14. **Silent audit tampering or orphan stock movement**: `UPDATE /inventoryMovements/mov_1`, `DELETE /inventoryMovements/mov_1`, or `CREATE /inventoryMovements/mov_1` without matching `inventoryItems/{itemId}` or with invalid `delta` math -> `PERMISSION_DENIED`.

