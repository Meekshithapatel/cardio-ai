# Security Specification — Heart Disease Risk Prediction System

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `/users/{userId}` profile and every `/predictions/{predictionId}` record belongs strictly to one authenticated user (`request.auth.uid`). No user can read, list, update, or delete another user's records.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Metadata**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` timestamps must match server `request.time`.
4. **No Shadow Fields**: Both `create` and `update` reject undeclared keys via `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)`.
5. **Bounded Clinical & Explainability Payloads**: All strings, arrays (`shapValues` max 11), and numeric fields enforce explicit range and size checks.
6. **Path Variable Hardening**: Single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length ≤ 128).
7. **Default Deny**: Every unmatched path is denied read and write access.

## 2. Dirty Dozen Negative Test Payloads
1. Unauthenticated write to `/predictions/p1`.
2. Spoofed `ownerId` (writing a prediction where `ownerId != request.auth.uid`).
3. Shadow field injection (`isAdmin: true` added to `/users/{uid}`).
4. Unverified email write (`email_verified == false`).
5. Cross-user profile read (`userA` reading `/users/userB`).
6. Blanket list query on `/predictions` without `where('ownerId', '==', uid)`.
7. Client-forged `createdAt` timestamp not equal to `request.time`.
8. Oversized `summaryText` (> 1200 chars) or oversized document ID (> 128 chars).
9. Invalid `riskCategory` enum value (e.g., `"Critical"`).
10. Out-of-range `probability` (e.g., `1.8` or `-0.2`).
11. Modifying immutable `ownerId` or `createdAt` via update.
12. Unbounded `shapValues` array (> 11 elements).
