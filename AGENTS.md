# Project Guidelines

## Authentication
- **Method**: Always use `signInWithPopup` with `browserPopupRedirectResolver`.
- **Reason**: This ensures compatibility with the AI Studio iframe environment while allowing the login process to occur in a new window/tab as requested by the user.
- **Implementation**:
  ```ts
  import { signInWithPopup, browserPopupRedirectResolver } from 'firebase/auth';
  // ...
  await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  ```

## Data Storage (Hybrid Architecture)
- **Projects (Firebase)**: Firebase Firestore is the **exclusive source of truth** for project metadata, collaboration, and data storage (collection `projects`).
- **Master Catalog (Supabase)**: Supabase is used as a **read-only** repository for the master catalog (`NCH 1156`). No project data is stored in Supabase.
- **Optimization**: Master catalog data from Supabase is cached in `localStorage` for 24 hours to minimize API calls.
- **Real-time**: Firestore provides real-time updates across multiple devices during the same session.
