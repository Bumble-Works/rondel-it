# RI6 — Replace desktop folder sync with Google Drive sync

Status: firm, approved in Cabane (task RI6, 22 Nov); moved to the repo 13 Dec

Part of: [Google Drive sync](../epics/google-drive-sync/README.md)

Depends on: RI4

Build state on 13 Dec: Not started

Start after RI4 (desktop connect) is merged, so desktop users always have a sync option.

## Scope
- Remove the folder-sync option from Settings → Sync, the `tauriFolder` implementation and folder-picking code that nothing else uses. Remove the Tauri `fs`/`dialog` plugins and their capabilities **only if** nothing else uses them (backup export may use `dialog`; check).
- Keep `FolderAccess` as the transport interface; Google Drive is its only implementation for now. A future provider (Malki: "if a feature request comes in") plugs in there. Don't add a provider picker or registry until a second provider exists.
- **Moving users over:** on launch, if a saved folder-sync setting exists, clear it and show a one-time notice in Settings → Sync: "Folder sync has been replaced by Google Drive sync. Your tasks are still on this device. Connect Google Drive to keep syncing." Local tasks are untouched; the first Google sync uploads them.
- Never delete or modify files in the user's old `Rondel It` folder. Mention in the notice that the old folder can be deleted by hand.
- Update `docs/FUNCTIONALITY.md` and the README sync sections.

## Acceptance
- Tests: an existing folder-sync setting is cleared and the notice shows once; local tasks are unchanged; no remaining imports of removed code.
- Mac and Windows CI builds pass. Lint, practices, unit tests and build pass.