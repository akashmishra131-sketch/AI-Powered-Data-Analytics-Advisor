# Security Specification: AI-Powered Data Analytics Advisor

## 1. Data Invariants
1. **Owner-Only Workspace Isolation**: Every `/users/{userId}` document and `/users/{userId}/analyses/{analysisId}` subdocument is readable, writable, and deletable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Relational Anchor**: An analysis document under `/users/{userId}/analyses/{analysisId}` cannot be created or updated unless the parent `/users/{userId}` document exists.
3. **Immutable Ownership & Creation Time**: `ownerId` (matching `request.auth.uid`) and `createdAt` (matching `request.time` at creation) can never be altered on subsequent updates.
4. **Strict Field Allowlisting**: Unknown or shadow fields (e.g., `isAdmin`, `role`, `verifiedOverride`) are rejected on both `create` and `update`.
5. **Bounded Payloads**: All path IDs (`userId`, `analysisId`) match `^[a-zA-Z0-9_\-]+$` with length `<= 128`, and all string fields enforce explicit `minLength`/`maxLength` bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read**: `GET /users/userA/analyses/a1` with `auth: null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Read**: `GET /users/userA/analyses/a1` with `auth: { uid: 'userB', email_verified: true }` -> `PERMISSION_DENIED`.
3. **Cross-Tenant List Scraping**: `LIST /users/userA/analyses` with `auth: { uid: 'userB', email_verified: true }` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `CREATE /users/userA` with `auth: { uid: 'userA', email_verified: false }` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: `CREATE /users/userA` including `{ uid: 'userA', displayName: 'Alice', role: 'admin', createdAt: serverTimestamp, updatedAt: serverTimestamp }` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: `CREATE /users/userA/analyses/bad$id..slash` -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: `CREATE /users/userA/analyses/a1` when `/users/userA` does not exist -> `PERMISSION_DENIED`.
8. **OwnerId Spoofing**: `CREATE /users/userA/analyses/a1` with `ownerId: 'userB'` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `CREATE /users/userA/analyses/a1` with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: `UPDATE /users/userA/analyses/a1` modifying `ownerId` or `createdAt` or `fileName` -> `PERMISSION_DENIED`.
11. **Oversized String DoS**: `CREATE /users/userA/analyses/a1` with `title` length `> 160` -> `PERMISSION_DENIED`.
12. **Invalid Type Poisoning**: `UPDATE /users/userA/analyses/a1` setting `title: 12345` or `hasRecommendations: "yes"` -> `PERMISSION_DENIED`.
