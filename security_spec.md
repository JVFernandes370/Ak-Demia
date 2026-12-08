# Security Specification — ForjaFit Firestore Rules (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` holds user email and personal data; only `request.auth.uid == userId` may read or write it. Collection listing on `/users` is completely denied.
2. **Master Gate Relational Sync**: Every document inside `/users/{userId}/workouts`, `/users/{userId}/workoutLogs`, and `/users/{userId}/bodyMetrics` requires the parent `/users/{userId}` document to exist with `uid == request.auth.uid`. Every exercise in `/users/{userId}/workouts/{workoutId}/exercises/{exerciseId}` requires its parent workout to exist with `ownerId == request.auth.uid`.
3. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **Temporal & Immutable Integrity**: `createdAt` must equal `request.time` on create and never change on update. `updatedAt` must equal `request.time` on create and update. `ownerId` and `workoutId` are immutable after create.
5. **Terminal State Locking**: Documents in `/users/{userId}/workoutLogs/{logId}` are written with `status == 'completed'` and forbid all updates (`allow update: if false`).
6. **Strict Keys & Volumetric Guards**: Every create validates exact required and allowed keys via `hasAll` + `hasOnly`. Every update validates `isValid[Entity](incoming())` first and uses `affectedKeys().hasOnly(...)`. Every string has explicit `.size()` bounds; every ID matches `^[a-zA-Z0-9_\-]+$` with max length 128.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: GET `/users/user_a` without auth.
2. **Cross-User PII Leak**: Authenticated `user_b` attempts GET `/users/user_a`.
3. **Collection Scrape on Users**: Authenticated `user_a` attempts LIST `/users`.
4. **Shadow Ghost Field on Profile Create**: `user_a` creates `/users/user_a` with extra field `isAdmin: true`.
5. **Unverified Email Spoof**: User with `email_verified: false` attempts CREATE `/users/user_a/workouts/w1`.
6. **Identity Spoofing on Workout**: `user_a` creates `/users/user_a/workouts/w1` with `ownerId: "user_b"`.
7. **Orphaned Exercise Write**: `user_a` creates `/users/user_a/workouts/nonexistent/exercises/ex1`.
8. **ID Poisoning Attack**: `user_a` creates workout with invalid ID `"../hack$id"` or >128 chars.
9. **Client Timestamp Forgery**: `user_a` creates `bodyMetrics/m1` with backdated `createdAt` instead of `request.time`.
10. **Terminal State Mutation**: `user_a` attempts UPDATE on `/users/user_a/workoutLogs/log1` after `status == 'completed'`.
11. **Value Poisoning on Update**: `user_a` updates `displayName` to a 500-char string or boolean.
12. **Immutable Field Tampering**: `user_a` updates `/users/user_a/workouts/w1` changing `createdAt` or `ownerId`.
