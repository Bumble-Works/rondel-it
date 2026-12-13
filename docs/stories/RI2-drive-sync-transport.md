# RI2 — Google Drive sync transport (no UI)

Status: firm, approved in Cabane (task RI2, 22 Nov); moved to the repo 13 Dec

Part of: [Google Drive sync](../epics/google-drive-sync/README.md)

Depends on: RI1 findings accepted

Build state on 13 Dec: Not started

Start only after RI1's findings are accepted; use the folder type RI1 chose (`appDataFolder` assumed below).

## Scope
- New `src/services/sync/googleDrive.ts` implementing the existing `FolderAccess` interface (`exists`, `ensureDir`, `listFiles`, `read`, `write`) over the Drive REST v3 API with plain `fetch`. **No Google SDK package.**
- Takes an injected `getAccessToken(): Promise<string>`; it never stores tokens.
- Keep it flat: store each sync path (e.g. `devices/<id>.json`) as the file name directly in `appDataFolder`; `ensureDir` is a no-op. One list query per pass.
- Writes update an existing file by ID (path → ID cache per instance); create only when absent.
- Duplicate names: read the newest `modifiedTime`, ignore the rest, report through the existing invalid-record channel. Never delete.
- Retry 429/5xx up to 3 times with backoff; a 401 surfaces as a distinct "signed out" error so the UI can ask to reconnect.
- `syncService` merge logic is **unchanged**.

## Out of scope
Sign-in, settings UI, desktop/Rust changes, encryption.

## Acceptance
- Unit tests with a fake `fetch` cover: create vs update, list, duplicate names, 401, retry then success, retry exhausted.
- One test runs the existing `syncService` round-trip over the Drive transport with the fake.
- Lint, practices, unit tests and build pass. Diff stays within a few hundred lines.