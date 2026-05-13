# Security Specification - Especificaciones Técnicas

## Data Invariants
1. A project must have an `ownerId` which is an immutable field matching the creator's UID.
2. Only the owner or a listed collaborator (by email) can read or write to a project.
3. Every write must include `updatedAt` validated as `request.time`.
4. Catalog documents (`projects/{projectId}/catalog/all`) are tied to their parent project; access is inherited.
5. `collaboratorEmails` must be kept in sync with the `collaborators` array's email fields.

## The Dirty Dozen Payloads

### 1. Identity Spoofing: Unauthenticated Create
- **Target**: `projects/new_id` (create)
- **Payload**: `{ "title": "Evil Project", "ownerId": "attacker_id", "updatedAt": "now" }`
- **Context**: No `request.auth`.
- **Expected**: `PERMISSION_DENIED`

### 2. Identity Spoofing: Steal Ownership
- **Target**: `projects/victim_project_id` (create)
- **Payload**: `{ "title": "My Project", "ownerId": "victim_id", "updatedAt": "now" }`
- **Context**: `request.auth.uid == "attacker_id"`.
- **Expected**: `PERMISSION_DENIED` (ownerId must match auth.uid)

### 3. Resource Poisoning: Massive ID
- **Target**: `projects/` (create) with ID > 128 chars or invalid chars.
- **Expected**: `PERMISSION_DENIED` (isValidId mismatch)

### 4. Privilege Escalation: Bypass Email Verification
- **Target**: `projects/new_id` (create)
- **Payload**: `{ "title": "Project", "ownerId": "attacker_id", ... }`
- **Context**: `request.auth.token.email_verified == false`.
- **Expected**: `PERMISSION_DENIED`

### 5. Update Gap: Inject System Fields
- **Target**: `projects/project_id` (update)
- **Payload**: `{ "ownerId": "new_owner_id" }`
- **Expected**: `PERMISSION_DENIED` (ownerId is immutable)

### 6. Relational Sync: Read Orphaned Catalog
- **Target**: `projects/some_project/catalog/all` (get)
- **Context**: User is NOT owner or collaborator of `projects/some_project`.
- **Expected**: `PERMISSION_DENIED` (Master Gate check on parent)

### 7. Denial of Wallet: Huge String Payload
- **Target**: `projects/project_id` (update)
- **Payload**: `{ "title": "A" * (1000 * 1024) }` (1MB string)
- **Expected**: `PERMISSION_DENIED` (Size constraint on title)

### 8. Ghost Fields: Shadow Update
- **Target**: `projects/project_id` (update)
- **Payload**: `{ "title": "New Title", "ghost_field": "injected" }`
- **Expected**: `PERMISSION_DENIED` (affectedKeys().hasOnly() violation)

### 9. Temporal Hijacking: Fake updatedAt
- **Target**: `projects/project_id` (update)
- **Payload**: `{ "title": "New Title", "updatedAt": "2020-01-01T00:00:00Z" }`
- **Expected**: `PERMISSION_DENIED` (updatedAt must be request.time)

### 10. Unauthorized Collaboration: Self-Invite
- **Target**: `projects/victim_project` (update)
- **Payload**: Adding self to `collaborators`.
- **Context**: User is NOT owner or current collaborator.
- **Expected**: `PERMISSION_DENIED`

### 11. List Query Scraping: Blanket Read
- **Target**: `projects` (list)
- **Context**: `query(collection(db, 'projects'))` (no filter).
- **Expected**: `PERMISSION_DENIED` (List rules must enforce ownership/collaboration)

### 12. PII Leak: Read User Emails
- **Target**: `projects/victim_project` (get)
- **Context**: Anonymous user trying to fetch project details including collaborator emails.
- **Expected**: `PERMISSION_DENIED`

## Test Runner
(A separate `firestore.rules.test.ts` would be needed for automated execution, but the logic above defines the test cases for manual/review verification).
