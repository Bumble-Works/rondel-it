# RI4 — Connect Google Drive sync in the desktop app

Status: firm, approved in Cabane (task RI4, 22 Nov); moved to the repo 13 Dec

Part of: [Google Drive sync](../epics/google-drive-sync/README.md)

Depends on: RI2 (can run alongside RI3)

Build state on 13 Dec: Not started

Depends on RI2 being merged; can run in parallel with RI3.

## Scope
- Settings → Sync on desktop offers **Connect Google Drive**. Folder sync stays working in this PR; RI6 removes it afterwards (Malki decided Google Drive replaces it).
- Sign-in: Google's installed-app flow, opening the system browser via the existing opener plugin, with a loopback redirect on `127.0.0.1` and PKCE. No embedded web view login.
- The **refresh token is stored in the OS keychain** (macOS Keychain / Windows Credential Manager), never in `localStorage` or files. Propose the crate or plugin in the PR description; it must be widely used and actively maintained (check PRACTICES.md first).
- Access tokens are refreshed in Rust and handed to the RI2 transport on request; the web view never sees the refresh token.
- Disconnect revokes the token with Google and removes it from the keychain.
- Only one sync method is active at a time.

## Out of scope
Encryption (Malki: no passphrase in v1); removing folder sync (RI6).

## Acceptance
- Unit tests for the token provider (refresh, revoked → reconnect) and the settings UI.
- Mac and Windows CI builds pass. Real sign-in on an installed build is listed in the PR as a manual check for Malki.
- If the diff grows past a few hundred lines, stop and ask for a split on the spec PR (for example Rust auth vs settings UI).