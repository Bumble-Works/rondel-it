# RI3 — Connect Google Drive sync in the browser

Status: firm, approved in Cabane (task RI3, 22 Nov); moved to the repo 13 Dec

Part of: [Google Drive sync](../epics/google-drive-sync/README.md)

Depends on: RI2

Build state on 13 Dec: Not started

Depends on RI2 (transport) being merged.

## Scope
- Settings → Sync in the browser shows **Connect Google Drive**. Load the Google Identity Services script only when the person clicks it.
- Use the GIS token model (`initTokenClient`) with only the scope RI1 chose. **Access tokens live in memory only**; never in `localStorage`, `sessionStorage` or IndexedDB.
- Save only non-secret settings in `localStorage`: that Google sync is turned on and the device ID.
- Sync uses the existing sync loop with the RI2 transport while a token is valid. **No hourly re-sign-in prompts** (Malki rejected them): when the token expires, renew it silently on the person's next ordinary click in the app, using the approach RI1 confirmed. Tasks are always saved locally first, so nothing is lost while a token is renewed.
- Only after a page reload, show one small **Sync with Google** button; one click, no consent screen again. Never interrupt with a modal.
- Disconnect: stop syncing and forget the flag. It does not delete Drive files.
- If the popup is blocked or the browser doesn't support the flow, say so in plain words. List supported browsers (from RI1) in `docs/FUNCTIONALITY.md`.
- Update the Demo note: sync can be turned on here, but needs reconnecting each visit; the app is recommended for everyday use.

## Out of scope
Desktop sign-in, encryption, a custom domain.

## Acceptance
- Component tests: connect, expired token → Reconnect, disconnect, blocked popup message, and that nothing token-like is written to storage.
- An e2e test with GIS and Drive stubbed checks that a task syncs out and back in.
- Desktop app unchanged. Lint, practices, unit tests and build pass.