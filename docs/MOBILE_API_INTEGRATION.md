# KAMPUS — Mobile API Integration & Client Architecture

## 1. Centralized Configuration & Client
- **Base Config:** [api.ts](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/mobile/src/config/api.ts) exports `API_BASE_URL` (default `https://kampus-api-i08d.onrender.com`, overridden by `EXPO_PUBLIC_API_URL` or `app.json` extra) plus `apiClient` (`get`, `post`, `put`, `patch`, `delete`) with `ApiClientError`, JSON parsing, and standardized Bearer/`x-user-id` headers.
- **Auth & Token Cache:** [AuthContext.tsx](file:///c:/Users/kishw/.gemini/antigravity/scratch/kampus/mobile/src/context/AuthContext.tsx) wraps `@clerk/clerk-expo` + `expo-secure-store`, syncing Clerk identities via `POST /api/auth/sync-profile` and storing verified JWT/session state without overwriting existing user data.

## 2. Screen-to-API Data Flows (Key Repairs Completed)
- **Profile & Edit Profile (`ProfileScreen.tsx`, `EditProfileScreen.tsx`, `profileSettingsApi.ts`):**
  - Loads profile via `GET /api/profile` (resolving `userId` and `clerkId`).
  - Partial saves via `PATCH /api/profile` preserve omitted fields and synchronize `AuthContext` (`updateProfile`), Home, Settings, and `KampusIdScreen`.
  - Avatar picking (`expo-document-picker` + `expo-file-system`) uploads validated base64 image to `POST /api/profile/photo` and removes via `DELETE /api/profile/photo`.
- **Home Dashboard (`HomeScreen.tsx`):**
  - Fetches live cross-module counters and upcoming events from `GET /api/home/dashboard` with fallback to individual endpoints (`campusLifeApi`, `toolkitApi`, `studyHubApi`) and an offline Retry banner (`syncError`).
  - Loads published homepage sections, branding, and module availability from `GET /api/public/site-config` through [PlatformConfigContext.tsx](../mobile/src/context/PlatformConfigContext.tsx). Admin-published hero copy/images, section visibility, feature switches, and brand colors are reflected in the mobile home; pull-to-refresh reloads the published configuration.
- **Admin-controlled app configuration:**
  - The mobile Home, Study, Community, KAMPUS AI, and More navigation surfaces honor published feature availability. Homepage content remains managed through the existing Admin Homepage Builder and is published through the protected `/api/admin/homepage/*` endpoints.
  - The default mobile palette is white, warm ivory, and royal gold; seeded legacy website colors are upgraded only when they are still marked as the untouched `System Seed` configuration.
- **Student Toolkit & Locker (`StudentToolkitScreen.tsx`, `toolkitApi.ts`):**
  - Imports `useAuth` from `AuthContext` cleanly; connects Tasks & Digital Vault uploads (`expo-document-picker` optional file attachment) directly to `/api/toolkit*` and `/api/locker/documents*` (`DELETE /api/locker/documents/:id?userId=...`).
- **Marketplace (`MarketScreen.tsx`), Career (`CareerScreen.tsx`, `careerApi.ts`), Campus Life (`CampusLifeScreen.tsx`), Community (`CommunityScreen.tsx`), Notifications (`NotificationsScreen.tsx`), KAMPUS AI (`KampusAiScreen.tsx`), Admin (`AdminDashboardScreen.tsx`):**
  - Fixed wishlist parameter ordering `(userId, listingId)` in `MarketScreen`.
  - Fixed resume deletion query `?userId=` in `careerApi.ts`.
  - Removed silent demo fallbacks (`FALLBACK_CAREER`, `FALLBACK_CAMPUS_LIFE`, `dummy.pdf`) and added AsyncStorage caching + user-visible Retry banners / alert rollback on network failure.
  - Connected `AdminDashboardScreen` to live `/api/admin/auth/login` + protected `/api/admin/*` endpoints.

## 3. Verification on Local / OTA
- `npm --prefix mobile run ts:check` -> `0` TypeScript errors.
- `npx expo export --platform android` -> bundled `2874` modules into Hermes `.hbc` bundle cleanly (`EXPO_EXPORT=0`).
