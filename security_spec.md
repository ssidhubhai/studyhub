# Study Hub Firestore Security Spec

## Access Control Model
- **Strict Tenant Isolation**: Every personal record lives under `/users/{userId}/...`.
- **Auth Requirement**: Only authenticated users with verified emails (`request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true`) can read, list, create, update, or delete their own subcollections.
- **No Public or Cross-User Access**: Root default-deny catch-all (`match /{document=**} { allow read, write: if false; }`).
- **Excluded Data**: Active exam `sessions` (timers/scroll state) and test `.json` files are never stored in Firestore.

## Collection Invariants & Dirty Dozen Defenses
1. **`/users/{userId}/attempts/{attemptId}`**
   - Allowed keys strictly restricted via `hasAll` / `hasOnly`.
   - `attemptId` must match the path parameter and stay immutable on update.
   - `testId` is immutable on update.
   - Counts (`correct`, `wrong`, `unattempted`, `timeSpentSeconds`) bounded non-negative numbers.
   - `notes` capped at 8,000 chars; `questionBreakdown` capped at 500 entries; `sectionStats` capped at 30 entries.
   - `syncedAt` must be a Firestore timestamp equal to `request.time`.

2. **`/users/{userId}/bookmarks/{bookmarkId}`**
   - Allowed keys strictly restricted via `hasAll` / `hasOnly`.
   - `id` must match path parameter `bookmarkId` and stay immutable on update.
   - `testId` and `qId` are immutable on update; string fields bounded.
   - `syncedAt` must equal `request.time`.

3. **`/users/{userId}/readerProgress/{packId}`**
   - Allowed keys strictly restricted via `hasAll` / `hasOnly`.
   - `packId` must match path parameter and stay immutable on update.
   - `lastQuestionIndex` non-negative number bounded <= 10,000.
   - `unlockedIds` list capped at 2,000 entries.
   - `syncedAt` must equal `request.time`.

4. **`/users/{userId}/revisionVault/{itemId}`**
   - Allowed keys strictly restricted via `hasAll` / `hasOnly`.
   - `id` must match path parameter `itemId` and stay immutable on update.
   - `subject` in `['Physics', 'Chemistry', 'Maths']`.
   - `status` in `['active', 'mastered']`.
   - `type` in `['clip', 'image', 'note']`.
   - `htmlContent` capped at 60,000 chars; `title` <= 240 chars; `sourceLabel` <= 180 chars.
   - `imageDataUrl` (if present) must start with `data:image/` and be <= 490,000 chars (~350 KB binary WebP) to stay well within Firestore's 1 MiB document limit.
   - `createdAt` must be a positive number and immutable on update.
   - `syncedAt` must equal `request.time`.
