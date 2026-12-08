# SparkForge Firestore Security Specification

## 1. Data Invariants
1. Every `/users/{userId}` document belongs strictly to `request.auth.uid == userId`, with immutable `uid` and `createdAt`.
2. Every `/projects/{projectId}` document belongs strictly to `ownerId == request.auth.uid`, with immutable `id`, `ownerId`, and `createdAt`.
3. No unauthenticated user or non-owner can read, list, create, update, or delete another user's profile or projects.
4. All writes require verified email (`request.auth.token.email_verified == true`), server timestamps (`request.time`), strict field allowlists (`hasOnly`), and bounded sizes on every string and array.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated project read**: `get /projects/proj_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Cross-user project read**: User B reads `/projects/proj_1` owned by User A -> `PERMISSION_DENIED`.
3. **Blanket project list without owner filter**: User A queries `/projects` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
4. **Cross-user profile read (PII leak)**: User B gets `/users/userA` -> `PERMISSION_DENIED`.
5. **User directory scrape**: User A lists `/users` -> `PERMISSION_DENIED`.
6. **Owner spoofing on create**: User A creates `/projects/proj_x` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
7. **Unverified email write**: User with `email_verified: false` attempts to create `/projects/proj_x` -> `PERMISSION_DENIED`.
8. **Shadow ghost field injection**: User A creates `/projects/proj_x` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
9. **Path ID poisoning**: User A creates `/projects/${"a".repeat(300)}` or `/projects/bad$id` -> `PERMISSION_DENIED`.
10. **Client-forged timestamp**: User A creates `/projects/proj_x` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
11. **Ownership transfer / createdAt mutation on update**: User A updates `/projects/proj_1` changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
12. **Type/size poisoning on update**: User A renames `/projects/proj_1` with `title: "x".repeat(500)` or `title: 123` -> `PERMISSION_DENIED`.
