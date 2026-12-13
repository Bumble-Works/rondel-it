# Browser Drive sync: investigation (Story 3)

Zippy, 2026-11-22. This is a findings document only: no code and no PR. It covers the Story 3 questions in `github-pages-stories.md` (kept in Cabane). Claims are sourced to official Google or MDN pages. Where those pages don't answer a question, it's marked **unconfirmed** and needs a short spike with a real Google project.

## Summary

- **The demo can't simply read the existing desktop sync files.** The `drive.file` permission, which is easy to get, only reaches files the app created or that the user picked in Google Picker. Files written by Google Drive for desktop belong to neither group.
- **Picking the `Rondel It` folder may not be enough.** Picker can select a folder, but Google doesn't document whether this also grants access to the files inside it. This is the one unknown that decides the design, and it needs a 1–2 hour spike.
- **Full Drive access (`drive`) would work, but it's a "restricted" permission** with heavy verification. That's out of proportion for a demo.
- **Sign-in tokens never need to be saved.** The browser-only Google sign-in returns a short-lived token and no refresh token, so nothing secret goes in `localStorage` on the shared `bumble-works.github.io` address.
- **Recommendation:** don't build Drive sync for the GitHub Pages demo. If browser sync becomes a real goal, build it on the planned encrypted sync rather than on Drive. Details below.

## 1. Reaching the existing sync files

Google describes `drive.file` as: "Create new Drive files, or modify existing files, that you open with an app or that the user shares with an app while using the Google Picker API or the app's file picker." ([Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth))

- **Files the desktop app wrote through Drive for desktop:** the browser app didn't create them and the user didn't pick them, so `drive.file` gives no access. This follows directly from the definition above.
- **Picking the folder:** Picker's `DocsView.setSelectFolderEnabled(true)` "allows the user to select a folder" ([DocsView](https://developers.google.com/workspace/drive/picker/reference/picker.docsview)). Google's pages don't say whether picking a folder also grants `drive.file` access to the files already in it, or to files other apps add later. **Unconfirmed.** Developer reports suggest it grants the folder only, not its contents. The spike should confirm this.
- **Workaround if folder picking isn't enough:** the user multi-selects every `devices/*.json` file in Picker. But each new desktop device writes a new file the browser can't see until the user picks it again. That's fragile and confusing.
- **The other direction works.** Files the browser app creates, such as its own `devices/<browser-id>.json`, are reachable by the browser with `drive.file`. Desktop apps would read them through the local Drive folder like any other file.

## 2. Permissions and Google verification

| Permission | Google's category | What it reaches | Verification |
| --- | --- | --- | --- |
| `drive.file` | Non-sensitive | Files the app created or the user picked | Not mandatory. Brand verification is needed only to show the app's name and logo on the consent screen |
| `drive.appdata` | Non-sensitive | A hidden per-app folder, invisible to desktop apps | Same as above |
| `drive.readonly`, `drive` | Restricted | All Drive files | Restricted-scope verification, plus a security assessment if the data is stored on or sent through servers |

Sources: [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) (categories, and that restricted scopes require "restricted scope OAuth App Verification"); [OAuth verification](https://support.google.com/cloud/answer/13463073) ("If your app utilizes only non-sensitive scopes, it is not mandatory for your app to complete the app verification process," with brand verification needed for name and logo).

- **Unverified apps:** an app that shows the "unverified app" screen "will be limited to 100 new users until it is verified" ([Unverified apps](https://support.google.com/cloud/answer/7454865)). That screen appears for sensitive or restricted permissions that haven't been verified, so a `drive.file`-only demo shouldn't be capped.
- **Brand verification:** Google's help pages describe a privacy policy, a homepage and domain ownership. Domain ownership is a problem for `bumble-works.github.io`, because Bumble-Works doesn't own `github.io`. **Unconfirmed** whether a subpath on github.io can pass. A custom domain would avoid the question.
- **Cost and time for restricted scopes:** the security assessment is done by a third party and is paid. I couldn't find an official price on the pages I read, so I'm not quoting one.

## 3. Setup Malki would own

1. A Google Cloud project with the Google Drive API enabled, and the Picker API enabled if Picker is used.
2. An OAuth consent screen (external audience), listing only `drive.file`.
3. An OAuth client of type "Web application", with authorized JavaScript origin `https://bumble-works.github.io`. Origins are scheme plus host with no path, and requests from any other origin fail with `invalid_client` ([JavaScript OAuth flow](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow)). Every Bumble-Works Pages site shares this origin, so any of them could use this client ID in a browser. A custom domain gives the demo its own origin.
4. For Picker: an API key restricted to that origin and to the Picker API, plus the Cloud project number as the app ID. The key is public by design; restricting it limits misuse.
5. A privacy policy page and a homepage, needed for brand verification.

## 4. Sign-in tokens and what may be saved

- The Google Identity Services token model (`google.accounts.oauth2.initTokenClient`) issues **access tokens only, with no refresh token** ([choose an authorization model](https://developers.google.com/identity/oauth2/web/guides/choose-authorization-model): implicit flow, "Refresh token issued: No", "Secure storage needed: No").
- Tokens are short-lived. Google's example responses show `expires_in` around 3600 seconds, about an hour ([JavaScript OAuth flow](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow)). When one expires, "a new one must be obtained by calling `requestAccessToken()` from a user-driven event" ([token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)).
- How often people re-sign in: consent "is only necessary the first time a user visits", and returning signed-in users aren't asked to choose an account again. But getting a new token still needs a click, so sync can't run silently in the background. In practice it's one click per session, or roughly per hour.
- **What may be saved in `localStorage`:** the chosen folder or file IDs and the browser's device ID. **Never** access tokens. Keep the token in memory only and drop it when the tab closes. Other Bumble-Works Pages sites can read this origin's `localStorage`.

## 5. Fit with the current sync code

`FolderAccess` in `src/services/sync/folder.ts` is path-based (`exists`, `ensureDir`, `listFiles`, `read`, `write`), and `syncService` lists `${dir}/devices` and reads or writes JSON by name. A Drive adapter could sit behind it without changing the merge logic, with these issues:

- **Paths have to be mapped to Drive IDs.** Drive identifies files by ID, and the API finds a folder's children with `'FOLDER_ID' in parents` queries, one folder level at a time ([search files](https://developers.google.com/workspace/drive/api/guides/search-files)). The adapter needs a cache from paths to IDs.
- **Duplicate names:** Drive allows several files with the same name in one folder, so two writes racing could create two `devices/x.json`. The adapter should update by ID once a file exists and pick a deterministic winner when listing. Duplicates can also appear when the desktop app and Drive for desktop race on the same file.
- **Access is the blocker, not the code:** with `drive.file`, `listFiles` only returns files the app can see (see section 1), so the browser would quietly miss other devices.
- **Rate limits:** Drive enforces per-project and per-user-per-project quotas per minute ([usage limits](https://developers.google.com/workspace/drive/api/guides/limits)). Sync passes are small, but the adapter needs retry with backoff.
- **Delay and offline use:** the desktop app sees Drive changes only after Drive for desktop syncs, so a browser write reaches other devices later than a desktop write does. When the browser is offline, sync must pause and retry, not fail the pass.

## 6. Alternatives

- **File System Access API (`showDirectoryPicker`):** this lets the browser open a local folder such as the Google Drive for desktop folder, so the existing folder sync would work almost unchanged. MDN marks it as experimental, with "limited availability" because "it does not work in some of the most widely-used browsers" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker)). In practice it's Chromium-only; Safari and Firefox lack it (check MDN's compatibility table). It also needs Drive for desktop installed, and the browser asks for permission again on later visits. It works on Chrome or Edge on a computer that already has the desktop app, which is the case where the browser adds the least. Not recommended for the demo.
- **Our own encrypted sync:** this is already planned ([Malki wants web and sync](?chat=1&chatConversation=03f2ab30-29e4-43a0-ac56-d2c2e0603d9c&chatMessage=88892626-4bc6-47c6-949a-d9ae48036334)). It works in every browser and on every device, has no Google verification or shared-origin token issues, and can be kept unreadable by the server. It costs a small backend and its operation. Recommended as the real cross-device answer.

## Recommendation

- **For the GitHub Pages demo:** no Drive sync. Keep the Demo label pointing people to the app.
- **If browser Drive sync is still wanted:** first a 1–2 hour spike with a test Google project to settle whether picking a folder grants access to its children (section 1). Only if it does, about 3–4 small PRs: a Drive `FolderAccess` adapter with a path-to-ID cache and dedupe; a sign-in and folder-pick flow with in-memory tokens; sync settings for the browser; and live tests. If it doesn't, drop Drive for the browser and put the effort into encrypted sync.
- **Malki would set up:** the Google Cloud project, consent screen, web OAuth client and Picker API key (section 3), plus a privacy policy and homepage. A custom domain is strongly advised before any Google sign-in, both for brand verification and to stop other Pages sites sharing the origin.
- **Risks:** a sync bug can overwrite tasks, so wait for recovery-safe Restore. Silent partial sync, where some devices are invisible to the browser, is the main `drive.file` risk. Brand verification may not be possible on `github.io`. The shared origin exposes saved IDs to other Pages sites, though not tokens if this advice is followed.

## Staffy review notes (2026-11-22)

The document is accepted with no rework needed: findings are sourced, unknowns are marked, and it correctly keeps tokens out of storage. Two additions to section 6:

- **The File System Access option is closer to Malki's "save the path" idea than the text suggests.** Since Chrome 122, a folder handle saved in IndexedDB can come with "allow on every visit" permission, so a Chrome/Edge user would pick their `Google Drive/Rondel It` folder once and the existing folder sync would run almost unchanged ([Chrome: persistent permissions](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api)). It remains Chromium-only, needs Drive for desktop installed, and is lost when site data is cleared, which the Demo note already covers.
- **Shared-origin risk applies to that handle too.** The handle and its permission belong to the origin `bumble-works.github.io`, so any other Bumble-Works Pages site could read and write the user's chosen folder. A custom domain removes this. Treat it as a prerequisite for any browser sync, not only Google sign-in.
- Drive files stay unencrypted in every Drive option, the same as desktop folder sync today.
