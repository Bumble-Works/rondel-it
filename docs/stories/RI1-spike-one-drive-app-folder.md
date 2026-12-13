# RI1 — Spike: one Google Drive app folder for web and desktop

Status: firm, approved in Cabane (task RI1, 22 Nov); moved to the repo 13 Dec

Part of: [Google Drive sync](../epics/google-drive-sync/README.md)

Depends on: — (Malki creates the Google Cloud project first)

Build state on 13 Dec: Not started

Time-box: **about 2 hours**. No PR and no repo changes. Use throwaway scripts outside the repo; post the findings on this story's spec PR (or add them as `docs/epics/google-drive-sync/findings.md`).

## Prerequisite (Malki)
Malki creates a Google Cloud project (Staffy will send the steps as a request when this starts):
- Google Drive API enabled.
- OAuth consent screen: External, scopes `drive.appdata` and `drive.file` only, Malki's account added as a test user.
- Two OAuth clients in that **same project**: a *Web application* client (authorized origins `http://localhost:1420` and `https://bumble-works.github.io`) and a *Desktop app* client.
- Client IDs are shared on the PR. The desktop client secret is never posted; the builder receives it on-device only.

## Questions to answer (with evidence)
1. A file written to `appDataFolder` with the **web** client: can the **desktop** client list and read it, and the reverse? This is the deciding question.
2. Same test with `drive.file` and an app-created visible `Rondel It` folder, as the fallback.
3. Web: does the Google Identity Services token flow (`initTokenClient`) work in Chrome, Edge, Firefox and Safari? Note popup blocking and how long the token lasts.
   - **Key question (Malki rejected hourly re-sign-in):** after the first consent, does `requestAccessToken({ prompt: '' })` called from *any* ordinary click in the app return a new token with no account picker or consent screen (at most a popup that closes by itself)? Record exactly what the user sees in each browser.
   - Is there any supported way to get a long-lived browser session **without** shipping a client secret in the web app? Do not propose embedding a secret.
4. Desktop: does the installed-app flow (system browser + loopback redirect + PKCE) return a refresh token? Note that refresh tokens for apps in *Testing* status expire after 7 days; confirm what publishing to *Production* requires for these non-sensitive scopes (verification, brand verification on a `github.io` homepage).
5. Anything that would force a server. If something does, stop and report.

## Findings must end with
A go/no-go: `appDataFolder`, `drive.file` folder, or neither; the browsers that work; and anything Malki must set up for production.