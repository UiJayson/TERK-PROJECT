# Mobile app and PWA research

TERK’s owners are Nigerian small businesses, mostly on Android phones, often mid-range, often on a connection that drops. The product they install has to open fast, survive a dead network for the screens they already have, and never replay yesterday’s inbox.

This note is the decision record for the installable app. Versions were checked in October 2026.

## Recommendation

Use the site itself as the app.

| Piece | Choice | Why |
| --- | --- | --- |
| Install metadata | Web app manifest, `display: standalone`, graphite `#17191c` | Chrome, Edge, and Samsung Internet install from this. iOS uses it when the owner adds the site to the Home Screen. |
| Build plugin | `vite-plugin-pwa` 2.0.0 | Current npm release (3 Oct 2026). Same injectManifest API as 1.x. Requires Node 20.19+, which this repo already runs. About 3.2 million weekly downloads. MIT. |
| Service worker | `injectManifest` plus Workbox 7.4.1 (`workbox-precaching`, `workbox-routing`, `workbox-strategies`) | The plugin revises the precache list on every build. The worker we write can refuse `/api` outright. `generateSW` hides that choice. |
| Phone alerts | Push API plus `web-push` 3.6.7 from the Netlify function | Still the library browsers and hosts expect for VAPID. About 4.4 million weekly downloads. Last publish January 2024, and nothing newer has replaced it at that scale. |
| Play Store | Not in this change | A Trusted Web Activity can wait until the HTTPS app is the one owners actually use. |

Do not adopt `@vite-pwa/core` or `@vite-pwa/workbox` yet. The maintainers described them in [vite-plugin-pwa#933](https://github.com/vite-pwa/vite-plugin-pwa/issues/933) (May 2026, still open in October) as the next packages, and said the first public release was still ahead. `vite-plugin-pwa` 2.0.0 is the published package and it still builds on Google Workbox 7.4.1. Google has said Workbox will eventually point at that fork. Until the fork is a real release, Workbox 7 is the maintained engine.

A hand-rolled service worker was the other option. It would still need precache revisioning, navigation fallback, and an update handshake. Workbox already does those, and the one rule that matters here (never cache an authenticated API response) is a few lines in `web/src/sw.ts`.

`web-push-neo` exists and is smaller and newer. It is not the library to bet a customer alert on yet.

## Manifest

Chrome’s install criteria (web.dev, updated September 2024) still ask for:

- HTTPS (localhost counts for development)
- `name` or `short_name`
- icons at 192 and 512
- `start_url`
- `display` of `fullscreen`, `standalone`, `minimal-ui`, or `window-controls-overlay`
- `prefer_related_applications` absent or false

Maskable icons are no longer required to install, and they are still what Android uses for circles and squircles. The maskable file is a full-bleed graphite tile with the T mark inside about a 22% pad, which is inside the center safe zone. The “any” icons keep the rounded tile used by the favicon.

`description` and a narrow screenshot make Android’s install dialog richer. The committed file is `web/public/pwa-screenshot-narrow.png` at 390×844, a phone-width capture of Home.

`theme_color` and `background_color` are `#17191c`, the smoked graphite page. `start_url` is `/app`, so the icon opens the workspace. A signed-out owner lands on login. `orientation` is `portrait` because that is how these phones are held while answering a chat.

Chrome 108 (mobile) and 112 (desktop) dropped the requirement that a service worker implement `fetch` before the browser menu can offer install. An empty fetch handler was being added only to pass the check, and it made pages slower. `beforeinstallprompt` can still wait for a fetch handler and for a bit of engagement (a click, and roughly 30 seconds). The in-app button therefore has two paths: call `prompt()` when the event was captured, and otherwise show the browser-menu steps.

## Install prompt

`beforeinstallprompt` is Chromium only. Call `preventDefault()`, keep the event, and call `prompt()` from a tap. One prompt per stored event.

iOS has no install event. The guide is Share, Add to Home Screen, leave Open as Web App on, Add. Through iOS 18, `display: standalone` (or `fullscreen`) is what makes the Home Screen icon open as a web app rather than a Safari tab. iOS 26 (September 2025) opens every added site as a web app by default, and the owner can turn Open as Web App off. Detect an installed app with `display-mode: standalone` or `navigator.standalone`.

The card is shown only inside the logged-in shell, and Not now hides it for 14 days. It stays hidden once the app is already standalone.

## Caching

Precache the built shell only: HTML, JS, CSS, icons, and the Manrope files. Navigation requests that are not `/api` or `/.netlify` fall back to `index.html`, so a refresh on a dashboard route still opens the app.

Authenticated data is `NetworkOnly`. Not network-first, and not stale-while-revalidate. A flaky reconnect must not paint yesterday’s chats and then let the owner reply into the wrong thread. If the network fails, the request fails, and the screen says the saved shell is open but new chats need a connection.

`/sw.js` is served with `Cache-Control: max-age=0, must-revalidate`. Static files win over the `/* → index.html` redirect, so the worker and the manifest are real files. The worker listens for `SKIP_WAITING` because `injectManifest` does not add that listener for us. The toast calls it, then reloads.

The dev server does not register a worker. HMR stays live.

## Web Push

Standard Push API plus VAPID. The browser subscription (endpoint, `p256dh`, `auth`) is stored per workspace. The private VAPID key stays in Netlify env and is never written to the database.

iOS 16.4 and later deliver web push only to a Home Screen web app, not to a Safari tab. Permission has to come from a tap. `userVisibleOnly: true` is required. A push that does not show a notification can get the subscription revoked (Safari’s silent-push quota). iOS 18.4 added Declarative Web Push, which can show a notification even if the worker is slow. The worker still calls `showNotification` immediately, which is what current Chrome, Firefox, and Safari all accept. Apple does not require a developer account for this.

The server sends only two alerts:

- “A chat needs you” when a conversation is escalated
- “New message” when a customer writes into a thread the owner has already taken over

A normal assistant reply does not push, so the two alerts do not double-fire. A staff reply does not push. Delivery failure does not fail the customer’s chat. A 404 or 410 from the push service deletes that subscription. If the keys are missing, or the table is not there yet, list returns nothing and the chat still completes. Saving a subscription without the table returns a clear “apply migration 025” error.

New env vars, all optional:

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (a `mailto:` address or an `https://` URL)

Generate the pair once with `npx web-push generate-vapid-keys`. Apply `web/supabase/migrations/025_push_subscriptions.sql` by hand in the Supabase SQL editor. It only creates `push_subscriptions`.

## Lighthouse

Lighthouse 12 (22 April 2024) removed the PWA category, including `installable-manifest`, the maskable-icon audit, and the service-worker audit. Lighthouse 13 rejects `--only-categories=pwa`. Chrome points people at DevTools and the install docs instead of a PWA score.

So this change reports the four categories that still exist: performance, accessibility, best practices, and SEO. There is no PWA score to improve, and claiming one would be false. The dashboard itself is behind login, so the lab run is the public landing page.

Scores below are Lighthouse 12.8.2, mobile, on the public landing page at `http://127.0.0.1:4173/`. The “before” run is the production build of `a959e84` with no service worker. The “after” run is this branch. The dashboard was not lab-tested: it needs a signed-in session, and a fixture login is not a fair Lighthouse target.

| Category | Before | After |
| --- | --- | --- |
| Performance | 93 | 93 |
| Accessibility | 90 | 90 |
| Best practices | 100 | 100 |
| SEO | 82 | 82 |
| PWA | removed in Lighthouse 12 | removed in Lighthouse 12 |

The landing page barely changed, so the lab scores did not move. The service worker helps the second open, which this one-pass lab run does not score.

## Play Store later

A Trusted Web Activity (Bubblewrap) is the wrapper to use if TERK needs a Play Store listing. It is a thin Android shell around the installed HTTPS app, uses the phone’s Chrome, and stays small. That suits mid-range Android and patchy data better than shipping a second WebView. It needs Digital Asset Links (`assetlinks.json`) and a signing key that matches the listing. Do that after the live site is the installable app, not before.

Capacitor is the other path. It is worth it when a native plugin is required (contacts, background location, a store billing SDK the site cannot call). It adds a WebView and a few megabytes, and it does not need this service worker. Nothing in the current owner workflow needs that.

This change does not wrap the app.

## What we did not verify on a device

No physical iPhone, no Play Store listing, and no live VAPID keys in this environment. Push is implemented and covered by unit tests for the copy, the subscription parser, and the “never cache `/api`” rule. A real handset was not subscribed.
