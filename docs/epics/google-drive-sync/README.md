# Epic: Back up and sync with Google Drive, no server (RI5)

Moved from Cabane on 13 Dec. Not started: the first step is Malki creating the Google Cloud project that RI1 needs.

**Start after PRs #54, #55 and #56 are merged.**

## Malki's decisions (2026-11-22)
- **Google Drive** is the sync service. Other providers can be added later if users ask, through the same `FolderAccess` interface; don't build for them now.
- **No passphrase encryption** in v1; revisit later.
- The web sign-in stays on **`bumble-works.github.io`**; a custom domain may come later.
- Google Drive sync **replaces** desktop folder sync (RI6).
- **No hourly re-sign-in.** Desktop signs in once. The browser renews access silently on the next click; at most one click per visit after a reload. If RI1 shows the browser can't do this, the options come back to Malki.

## Why
Folder sync only works for people who run Google Drive for desktop. Malki doesn't, and most users won't. Malki won't run a server for a hobby app.

## Approach
The web app and the desktop app talk to the Google Drive API directly, using one Google Cloud project owned by Malki, and store sync files in the user's hidden Drive app folder. The existing `syncService` merge logic and `devices/<id>.json` format are reused through the `FolderAccess` interface. Context: [drive-sync-investigation.md](./drive-sync-investigation.md).

## Children (one PR each, except the spike)
1. **[RI1](../../stories/RI1-spike-one-drive-app-folder.md)** spike: prove both clients share one app folder (go/no-go).
2. **[RI2](../../stories/RI2-drive-sync-transport.md)** Drive transport behind `FolderAccess`, no UI.
3. **[RI3](../../stories/RI3-connect-drive-in-browser.md)** browser connect (in-memory tokens, Reconnect, Demo note update).
4. **[RI4](../../stories/RI4-connect-drive-in-desktop.md)** desktop connect (system-browser sign-in, refresh token in OS keychain).
5. **[RI6](../../stories/RI6-replace-folder-sync-with-drive.md)** remove folder sync and move its users to Google Drive sync.

If RI1 is no-go, stop and bring the options back to Malki before RI2.

## Security rules for every child
- No access or refresh tokens in browser storage; the desktop refresh token stays in the OS keychain.
- Only the narrowest non-sensitive scope RI1 picks (`drive.appdata` or `drive.file`).
- No Google SDK packages in the web app; use plain `fetch`.

## Done when
A task edited in the web app appears in the desktop app and back, on one Google account, with no Google Drive for desktop installed; and `docs/FUNCTIONALITY.md` explains connect, reconnect, disconnect and supported browsers.