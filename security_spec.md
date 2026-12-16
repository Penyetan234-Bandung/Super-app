# Security Specification — Penyetan 234 Firestore Rules

## 1. Data Invariants
1. **Authenticated, Verified & Allowlisted Only**: No anonymous, unverified-email, or non-allowlisted accounts may read or write any workspace document (`isApprovedUser()` requires either bootstrapped/explicit admin or an active `/allowed_accounts/{accountId}` record matching `request.auth.token.email.lower()`).
2. **Ownership & PII Isolation**: `/users/{userId}` contains operator PII (`email`, `displayName`). Only the approved owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may `get` or mutate it. Blanket `list` on `/users` and `/allowed_accounts` is denied for non-admins.
3. **Parent Relational Integrity (Master Gate)**: Subcollection documents under `/users/{userId}/months/{monthId}` and `/users/{userId}/configs/{configId}` require an existing parent `/users/{userId}` document (`existsAfter` on create, `exists` on get/update/delete) and `ownerId == userId`.
4. **Role Escalation Prevention**: A standard approved user creating `/users/{userId}` can only set `role == 'user'` (or the exact role verified in `/allowed_accounts`), and on profile update can only change `role` to match their active `/allowed_accounts` record (preventing self-escalation while allowing admin-driven promotions or demotions to sync). Only verified admins may manage `/allowed_accounts/{accountId}` or `/admins/{adminId}`.
5. **Pimpinan Exclusivity (`/pimpinan_payroll/{monthId}`)**: Only verified accounts with `role == 'pimpinan'` and `active == true` in `/allowed_accounts/{emailId}` (`isPimpinan()`) may read, list, create, update, or delete `/pimpinan_payroll/{monthId}`. Both `operator` (`user`) and `admin` roles are strictly denied (`PERMISSION_DENIED`) from accessing `/pimpinan_payroll/{monthId}`.
6. **Temporal & Field Immutability**: `createdAt` must equal `request.time` on `create` and remain unchanged (`incoming().createdAt == existing().createdAt`) on `update`. `updatedAt` must equal `request.time` on both `create` and `update`. `uid`, `email`, `ownerId`, `monthKey`, and `configType` are immutable after creation.
7. **Strict Schema & Bounds**: Every write validates exact required/allowed keys (`hasAll` + `hasOnly`), type safety, string lengths, list sizes (`sheets.size() <= 35`, `employees.size() <= 100`), and safe document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create (`/users/u1/months/2026-01`)**: `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof (`/users/adminUid`)**: `auth = { uid: 'x', token: { email: 'barokah234.hrd@gmail.com', email_verified: false } }` -> `PERMISSION_DENIED`.
3. **Non-Allowlisted User Profile Create (`/users/stranger`)**: Verified email not in `/allowed_accounts` attempts to create `/users/stranger` -> `PERMISSION_DENIED`.
4. **Self-Allowlist Escalation (`/allowed_accounts/stranger_gmail_com`)**: Non-admin user attempts to add themselves to `/allowed_accounts` -> `PERMISSION_DENIED`.
5. **Self-Assigned Admin or Pimpinan Role (`/users/u1`)**: `{ uid: 'u1', email: 'u1@x.com', displayName: 'U', role: 'admin', createdAt: now, updatedAt: now }` or `role: 'pimpinan'` without allowlist match -> `PERMISSION_DENIED`.
6. **Admin or Operator Reading/Writing `/pimpinan_payroll/2026-11`**: Verified `admin` or `user` attempts `get`, `list`, `create`, `update`, or `delete` on `/pimpinan_payroll/2026-11` -> `PERMISSION_DENIED`.
7. **Shadow Ghost Field (`/users/u1/configs/daftar_harga` or `/pimpinan_payroll/2026-11`)**: Valid fields plus `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` rejects).
8. **Cross-Tenant Ownership Spoof (`/users/u1/months/2026-01` created by `u2`)**: `ownerId: 'u1'` while `auth.uid == 'u2'` -> `PERMISSION_DENIED`.
9. **Orphan Subcollection Write (`/users/ghostUid/months/2026-01`)**: No `/users/ghostUid` document exists -> `PERMISSION_DENIED`.
10. **PII Cross-Read (`/users/u1` or `/allowed_accounts/other` `get` by `u2`)**: Non-owner, non-admin reads another user's profile or allowlist entry -> `PERMISSION_DENIED`.
11. **Blanket List Query (`/allowed_accounts` or `/users/u1/months` by non-admin `u2`, or `/pimpinan_payroll` by non-pimpinan)**: Queried by unauthorized role -> `PERMISSION_DENIED`.
12. **ID Poisoning & Client-Forged Timestamp / Unbounded List (`/pimpinan_payroll/bad$id!` or `employees` > 100 items)**: Invalid document ID regex/size, forged `createdAt`, or oversized list -> `PERMISSION_DENIED`.

