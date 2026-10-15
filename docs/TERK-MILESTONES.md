# TERK milestones

Planning only. No application code in this change. Date: 2026-10-15.

The product in the repo is still **Harbor AI / AI Business OS**. “TERK” does not appear in code. Live app: https://terky.netlify.app/ (`/app`). Tenant key is `workspace_id`. There is no `business_id`.

## Current state

Checked against `origin/main` at `974c3cc` (“Remove inert set_config calls and upgrade rate limiting…”).

- **PR #16 is not merged.** https://github.com/UiJayson/TERK-PROJECT/pull/16 is **open** (`cursor/core-loop-cleanup-808a` → `main`, `mergedAt: null`). It hides non-core nav, returns 401 from `/api/chat` when there is no session and no valid `public_key`, requires `ADMIN_TOKEN` for `ai-test` outside local dev, and strips the public health key map. Main does not contain that commit (`474e6d8` is only on the PR branch).
- **No product commits have landed on main since the audit.** Main’s tip is the same commit the audit was based on. Other open PRs are Dependabot only (#1–#15). The audit write-up itself is on `cursor/terk-audit-808a` (`docs/TERK-AUDIT.md`), not on main.
- **What is still true on main:** the core loop is implemented (My Agents → Test → `processWorkspaceMessage` → knowledge retrieval → server-side model → `appendConversationTurn` with `workspace_id` → Conversations). Admin Health sends the user JWT to an endpoint that wants `ADMIN_TOKEN`. Analytics “sales influenced” is `salesLeads * 1200`. The JWT is stored in `localStorage` (`aios_token`) as well as an HttpOnly cookie. Postgres RLS is bypassed because the app connects as the database owner. The public homepage mounts `ChatWidget` with no `public_key`, which on main still hits the sample-knowledge demo path (spends the platform key). After PR #16 merges, that same widget will **401**.

**Start every later milestone from latest `main`.** Merge PR #16 before M1, or make M1’s first commit that PR. Do not re-implement it.

## Reference product

The owner said “Muse” or “Maus bot.” Three real products match a piece of that, and they are not the same product.

**Best fit for what TERK is building: [MuseRelay](https://muserelay.com/).** Confidence about **70%** if the owner meant a customer-facing assistant to copy. The name is Muse, and the product is the same job: a small business connects WhatsApp (Meta Cloud API, bring-your-own Meta app), a site chat, and later other channels; the assistant answers from the business’s facts; a person can pause the AI and reply; leads and bookings fall out of the thread.

MuseRelay, in short:

- One inbox for WhatsApp, Instagram, Messenger, web chat, and email. History sits on the customer, not on the channel.
- Setup is “tell it services, hours, prices, and tone.” It answers in the customer’s language. Knowledge comes from the site plus PDF/Word.
- One control in the thread: pause the AI and reply yourself. Alerts only when a person is needed.
- Appointments use a real calendar (per service, staff, or location), with email confirmation. Leads land on a board. Complaints become tickets.
- WhatsApp is BYOK: phone number id, WABA id, access token, app secret. Meta bills the business directly.
- Free plan includes the site chat, a booking page, and a capped number of people per month. Paid plans lift the cap and add email.

**If they literally heard “Maus bot,” the name matches are different products, and they are a worse blueprint:**

1. **[Manus](https://manus.im/) / Mail Manus (`@manus.bot`)** — phonetic match for “Maus,” and it is a bot. It is a general task agent (research, slides, scheduled jobs, “forward this email and it does the work”). WhatsApp Business support is the owner delegating tasks, not a receptionist answering customers. Confidence this is what they meant by the *name*: ~40%. Do not copy its task-runner UX.
2. **[MausBot](https://mausbot.com/)** — exact spelling. Open-source desktop app: bots as contacts, local CLIs (Claude, Codex, Grok), connected apps. Not a multi-tenant WhatsApp receptionist. Confidence ~25%.

**Judgment:** design TERK toward MuseRelay’s simplicity (one inbox, one pause switch, facts about the business, then WhatsApp). Do not build Manus-style research jobs or MausBot’s desktop agent swarm. If the owner corrects the name, only the later “inspired” milestone changes; M1–M9 stay the same.

## Rules for every milestone

- One cloud-agent run, one PR, branched from latest `main`.
- The core loop keeps working: a signed-in test message retrieves that workspace’s knowledge, calls the model on the server, stores the turn under `workspace_id`, and shows it on Conversations.
- Do not add a parallel `business_id`. Do not call the model from the browser. Do not put API keys in the client.
- Hidden routes may stay reachable by URL until a later milestone deletes them. Do not delete backend modules “because the nav is gone.”
- S = a handful of files, one path. M = one subsystem. Nothing below is L; if a run grows past the acceptance list, stop and split.

---

## M1 — Visible fixes

**Size:** S. **Depends on:** PR #16 merged (or included). No new accounts.

**Goal.** The app stops showing a fake revenue number, a broken Admin Health page, and a public chat box that either spends the platform key (main today) or 401s (after PR #16).

**In**

- Remove the invented sales figure. `getAnalyticsSummary` sets `salesInfluenced` to `sales lead count * 1200` (`web/netlify/functions/_shared/runtime-store.ts`). `AnalyticsPage.tsx` formats it as GBP. Delete the KPI. Do not replace it with another made-up currency amount. A real “leads assigned to sales” count is fine if the label says that.
- Admin Health (`/app/admin/health`, `web/src/api/observability.ts`, `web/netlify/functions/observability-health.ts`): the page sends the user JWT; the handler wants `ADMIN_TOKEN`. Show a plain explanation (“This view is for the platform operator token, not your workspace login”) instead of a generic failure. Do not weaken the token check. The nav item stays hidden.
- Public homepage (`web/src/pages/HomePage.tsx`): remove the live `ChatWidget`, or replace it with copy and a link to `/register`. The footer line “Try the live chat in the corner” has to go with it. Do not pass a shared demo `public_key` and do not restore the unauthenticated `/api/chat` demo path.

**Out.** Auth storage, RLS, WhatsApp, Paystack, visual redesign, deleting analytics.

**Acceptance**

- Analytics no longer shows a currency figure derived from `* 1200`.
- Opening `/app/admin/health` as a normal owner does not look like a crash, and the API still rejects a user JWT.
- The marketing homepage makes no `/api/chat` request.
- Signed-in My Agents → Test still returns a reply and the thread appears under Conversations.
- `npm run build --prefix web` passes.

**Prompt**

```
Branch from latest main. PR #16 (nav hide, chat 401 without session or public_key, ai-test and health lockdown) must already be merged; if not, merge that branch first and do not reimplement it.

Do only this:
1. Remove the fake "sales influenced" KPI. It is salesLeads * 1200 in web/netlify/functions/_shared/runtime-store.ts and shown as currency in web/src/pages/dashboard/AnalyticsPage.tsx. Do not invent a replacement money number.
2. On /app/admin/health, if the call returns 401, show a short explanation that this page needs the platform ADMIN_TOKEN, not the workspace login. Do not authorize workspace owners for the cross-tenant dashboard.
3. Remove the live ChatWidget from web/src/pages/HomePage.tsx and the footer sentence that tells people to try the corner chat. The homepage must not call /api/chat. Do not restore the unauthenticated demo model path.

Leave auth storage, billing, and WhatsApp alone. Keep My Agents test chat working. Build with npm run build --prefix web.
```

---

## M2 — Session cookie and tenant checks

**Size:** M. **Depends on:** M1. No new accounts. Supabase dashboard access is **not** required for this PR.

**Goal.** A stolen XSS payload cannot replay the session from `localStorage`, and a workspace cannot read another workspace’s rows by id.

**In**

- Stop writing the JWT to `localStorage` (`aios_token` in `web/src/auth/api.ts`). The HttpOnly `SameSite=Lax` cookie from `web/netlify/functions/_shared/auth-crypto.ts` is already set. API helpers under `web/src/api/` and `SettingsPage.tsx` should send `credentials: "include"` and stop attaching `Authorization` from local storage. Logout must clear the cookie (it already has a clearer).
- Grep server queries for conversation, message, lead, and knowledge reads/writes that filter only by id. Messages loaded after a conversation ownership check are fine. Fix any id-only read that returns another tenant’s row.
- Add a test that workspace A’s session gets 404/403 for workspace B’s conversation id, knowledge id, and lead id.

**Out.** Creating a non-owner Postgres role and turning RLS into the real control. That needs a new Supabase role and a new `DATABASE_URL`. Track it as ops follow-up, not this PR: the app connects as the owner, so RLS policies in `web/supabase/migrations/001_initial_schema.sql` do nothing today (`web/netlify/functions/_shared/db.ts`).

**Acceptance**

- After login, `localStorage` has no `aios_token`. Refresh still loads `/api/auth/me` via the cookie.
- The embed widget still works with `public_key` and no session.
- The new isolation test fails on a cross-tenant id and passes for the owner’s id.
- Test chat still saves and lists under the signed-in workspace.

**Prompt**

```
Branch from latest main (M1 already merged).

Remove JWT persistence in localStorage (aios_token in web/src/auth/api.ts and every getStoredToken() Authorization header under web/src). Rely on the existing HttpOnly session cookie and credentials: "include". Logout must clear that cookie. Do not change password hashing or the cookie flags.

Then find conversation, message, lead, and knowledge queries in web/netlify/functions that load or mutate a row by id without workspace_id. Fix those. Add a test that a session for workspace A cannot read workspace B's conversation, knowledge item, or lead by id.

Do not change DATABASE_URL, do not add a new DB role, and do not drop RLS policies. Do not touch Paystack or WhatsApp. The signed-in test chat must still persist with workspace_id and show on Conversations. Build and run the new test.
```

---

## M3 — Four-item navigation and a quieter visual system

**Size:** M. **Depends on:** M1. Can run parallel to M2 if both branch from M1 and the second rebases. No new accounts.

**Goal.** A owner can name the four places in the product without a tour. The chrome stops looking like an ops console.

**In**

- Target nav, still driven by `web/src/config/navigation.ts`: **Home, Chats, Knowledge, Account**. Keep Leads and My Agents as routes, but remove them from the nav in this PR only if Home still links to “Try the assistant” (`/app/agents`) and Chats or Home links to leads. If that link is awkward, leave My Agents in the nav until M6 and ship the visual system plus the *removal of hidden-section leftovers*.
- Remove Overview links that skip the hide list: `DashboardHome.tsx` still links to `/app/analytics`, `/app/channels`, and `/app/billing`.
- Design system, in the existing CSS (`web/src/styles/tokens.css`, `shell.css`, `dashboard.css`): one page title style, one card, one primary button, one text field. Drop the extra chart colors from the shell. Plain words: “Chats” not “Conversations,” “What the assistant knows” not “Knowledge Base,” “Account” not “Settings.” Do not rename the Harbor AI product mark in this PR.
- Mobile bottom nav matches the same four items.

**Out.** Rebuilding each screen’s inner layout (M4–M7). New font brand, illustration set, or a rename to TERK. Deleting pages.

**Acceptance**

- Sidebar and bottom nav show at most Home, Chats, Knowledge, Account, plus My Agents only if the test box has not moved yet.
- No link on Home points at Analytics, Channels, Billing, Onboarding, Modules, or Health.
- A core-loop test message still round-trips.
- Desktop and a narrow viewport both reach Chats, Knowledge, and Account.

**Prompt**

```
Branch from latest main. This is a chrome change, not a feature change.

In web/src/config/navigation.ts, make the visible nav Home, Chats, Knowledge, and Account. You may keep a My Agents item only because the test chat still lives there; point Home at it with the words "Try the assistant". Remove DashboardHome links to /app/analytics, /app/channels, and /app/billing. Do not delete those routes.

Simplify web/src/styles/tokens.css, shell.css, and dashboard.css so pages share one title, one card, one primary button, and one input. Use short labels: Chats, What the assistant knows, Account. Do not rename Harbor AI. Do not redesign the inside of Knowledge, Agents, or Conversations beyond what the shell forces.

Keep the signed-in test chat path working. Build. Check the nav at desktop width and at 390px.
```

---

## M4 — One setup screen

**Size:** M. **Depends on:** M3. No new accounts.

**Goal.** A new owner answers five questions and the assistant can use those facts. They never see the wizard, validation queue, or deployment gate.

**In**

- One screen, reached from Home when the workspace has no knowledge yet: business name, what you do, hours, one price, phone or WhatsApp number. Save each answer as a normal knowledge item through the existing knowledge API (`web/netlify/functions/knowledge.ts`).
- The test chat must use those rows via `retrieveKnowledgeForQuery`. Do not require `getWizardStatus().complete`. Track 1 in `ai-runtime.ts` only runs after the big wizard; the core loop must not depend on it.
- Copy the business name into the workspace name if it is still the default.

**Out.** The old onboarding, contradiction review, validation questions, and go-live gate. Leave their routes in place, unlinked. No WhatsApp connection on this screen.

**Acceptance**

- A new workspace can finish setup without opening `/app/onboarding`.
- Asking the test agent “what are your hours?” returns the saved hours (model available, reception enabled).
- The thread is stored with that `workspace_id`.

**Prompt**

```
Branch from latest main. Add a single setup screen for a workspace with no knowledge items: business name, what the business does, opening hours, one price, and a contact number. Save them with the existing knowledge API as ordinary items. If the workspace name is still a default, set it from the business name.

Do not call the onboarding wizard, validation, or deployment gate. Do not make processWorkspaceMessage require wizard completion. The existing test-agent endpoint must be able to retrieve these items.

Leave /app/onboarding and related routes in the code but do not link them. Build, then run through setup and one test message against a workspace.
```

---

## M5 — Knowledge is a list of facts

**Size:** M. **Depends on:** M4. No new accounts. File upload already works server-side (PDF, DOCX, TXT).

**Goal.** The knowledge screen is “facts the assistant is allowed to say,” not a company-brain editor plus a database browser.

**In**

- Rebuild `web/src/pages/dashboard/KnowledgeBasePage.tsx` as one list: fact title, fact text, add, edit, delete. Keep upload as one “Add a document” action that calls the current upload endpoint.
- Hide the shared-markdown brain editor, section taxonomy, and semantic-search panel from this screen. Do not remove the retrieval code (`knowledge-retrieval.ts`); test chat still uses it.

**Out.** Re-embedding pipelines, the onboarding document contradiction UI, new file types.

**Acceptance**

- An owner can add, edit, and delete a fact without choosing a “section.”
- A PDF or TXT upload still creates searchable content.
- A test question that matches the new fact gets it in the answer, and the chat is saved.

**Prompt**

```
Branch from latest main. Simplify web/src/pages/dashboard/KnowledgeBasePage.tsx to a single list of facts: add, edit, delete, and one document upload. Use the existing /api/knowledge and upload endpoints. Remove the company-brain markdown editor, section filters, and semantic-search box from the page. Do not delete server retrieval.

Facts created in M4's setup screen must still appear here. After an edit, a signed-in test message must be able to use the new text and must show up on Conversations. Build and click through add, edit, delete, and one upload.
```

---

## M6 — Home is the test box

**Size:** S. **Depends on:** M4 (so there is something to answer from). M5 can land first. No new accounts.

**Goal.** The owner tries the assistant from Home. “My Agents” is no longer a place they have to understand.

**In**

- Put the existing test composer on Home. Call `POST /api/agents/reception/test` (the same path as `web/src/api/agents.ts` `testAgent`). Show the reply on the page and a link to that conversation.
- Ensure reception is enabled for a new workspace (it already defaults on). Do not expose sales/marketing toggles, model names, or prompt text.
- Remove My Agents from the nav. Leave `/app/agents` working but unlinked.

**Out.** Multi-agent routing UI, prompt editing, product catalog, workflows.

**Acceptance**

- From Home, a typed message returns a reply without opening My Agents.
- The saved conversation opens from the link on Home.
- Reception stays the only agent a new owner can turn on. Sales and marketing stay off.

**Prompt**

```
Branch from latest main. Move the reception test chat onto the dashboard home, reusing POST /api/agents/reception/test and the existing AgentTestModal behavior (show reply, keep conversation_id, link to /app/conversations). Do not add a new chat endpoint.

Hide My Agents in the nav. Do not show model names, prompts, or the sales/marketing/catalog tabs. New workspaces keep reception enabled and the other agents off.

Do not change processWorkspaceMessage. Build and send one message from Home through to the Conversations page.
```

---

## M7 — Chats, with a human reply

**Size:** M. **Depends on:** M6. No new accounts. This does **not** send the reply to WhatsApp yet.

**Goal.** The owner can read a thread and answer as themselves. While they have taken over, the model does not keep replying in that thread.

**In**

- Redesign `ConversationsPage.tsx` as a two-pane inbox: who, last line, thread, one text field, Send.
- New authenticated route, for example `POST /api/conversations/:id/reply`, scoped by `workspace_id`. Insert a staff message on that conversation. Set the thread so `isConversationEscalated` (or the existing escalated status) makes `processWorkspaceMessage` stop and wait. A “Let the assistant reply again” control clears that.
- Resolve can stay as a secondary action. Drop filters that only matter for three agents.

**Out.** Sending the staff message out through WhatsApp or Instagram. That is M8. Typing indicators, assignments, internal notes.

**Acceptance**

- A test-chat thread shows the customer line and the assistant line.
- A staff reply appears in the thread, stored on the same `workspace_id`.
- Another customer message in that thread does not call the model until the owner turns the assistant back on.
- Workspace B cannot reply on workspace A’s id.

**Prompt**

```
Branch from latest main. Redesign the conversations page as a simple inbox: list, thread, and a reply box. Add POST /api/conversations/:id/reply for the signed-in workspace only. Save the staff message on that conversation and mark the thread so processWorkspaceMessage will not call the model again until the owner resumes the assistant. Reuse the existing escalation hold if it already does that; do not invent a second pause flag.

Do not call WhatsApp or any other channel sender. Enforce workspace_id on read and write. Build and verify: test message from Home, staff reply visible, follow-up customer message does not get an AI reply, resume restores AI replies.
```

---

## M8 — Connect WhatsApp

**Size:** M. **Depends on:** M7, plus external accounts below.

**Goal.** One screen connects a WhatsApp Business number. Inbound messages use the same core loop. A staff reply from M7 goes out on WhatsApp when the thread’s channel is WhatsApp.

**In**

- One “WhatsApp” screen linked from Account or Home: phone number id, WABA id, access token, webhook verify token, and the webhook URL to paste into Meta (`/api/whatsapp/webhook`). Save through the existing channels API (`web/netlify/functions/channels.ts`). Mask the token after save.
- Confirm the existing webhook (`whatsapp-webhook.ts` → background processor) calls `processWorkspaceMessage` for that workspace and stores the turn.
- When M7’s staff reply is on a WhatsApp conversation, send it with the existing WhatsApp sender. If the send fails, show the error on the thread and still keep the message in the database.

**Out.** Instagram, email, embedded widget setup, template manager, QR pairing.

**External**

- Meta app, WhatsApp Business account, a Cloud API phone number.
- Netlify env: `WHATSAPP_APP_SECRET` or `META_APP_SECRET` (production rejects unsigned webhooks without it), `INTERNAL_WEBHOOK_SECRET` (the background hop refuses the call in production without it). Live health on 2026-10-13 reported the WhatsApp secret missing.

**Acceptance**

- The form saves a connection and shows a webhook URL. Secrets are not returned in full.
- A signed webhook fixture or a real inbound message creates a Chats row for that workspace only.
- A staff reply on that row is handed to the WhatsApp sender.
- Unsigned production webhooks still get 403.

**Prompt**

```
Branch from latest main. Add one WhatsApp connect screen: phone number id, WABA id, access token, verify token, and a read-only webhook URL of /api/whatsapp/webhook. Use the existing channels store. Mask secrets in the API response.

Wire inbound handling that already exists in web/netlify/functions/whatsapp-webhook.ts to the same processWorkspaceMessage path, scoped by the workspace that owns the phone number id. From the M7 reply endpoint, if the conversation channel is WhatsApp, send the staff text with the existing WhatsApp sender and surface send errors.

Do not add Instagram. Do not accept unsigned webhooks in production. Document the required env vars: WHATSAPP_APP_SECRET or META_APP_SECRET, and INTERNAL_WEBHOOK_SECRET. Build. If Meta credentials are not in the environment, test with a signed fixture and say you could not send a live message.
```

---

## M9 — Paystack payment link

**Size:** M. **Depends on:** M3 (Account page exists). Can follow M8 or run after M7. **External:** Paystack account.

**Goal.** The owner can pay for one plan from Account and the workspace is marked paid. No billing console.

**In**

- On Account, a single “Pay” button for one paid plan (use the existing Starter or Growth price in `billing-plans.ts`; do not show the four-plan matrix).
- Use the existing Paystack initialize path (`billing-subscribe-handler.ts` already prefers Paystack when `PAYSTACK_SECRET_KEY` is set). Return the `authorization_url`. The existing Paystack webhook marks the workspace paid.
- Show status in plain language: “Free” or “Paid until …”. Hide Stripe customer portal and the invoice table.

**Out.** Stripe, plan switching, usage meters, dunning emails. Do not build a second Paystack client if `paystack-billing.ts` already initializes a transaction.

**External.** `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`. Optional plan codes `PAYSTACK_PLAN_STARTER` / `GROWTH` / `PRO`. Live health on 2026-10-13 reported Paystack missing. Webhook URL must be the existing Paystack webhook function, registered in the Paystack dashboard.

**Acceptance**

- With Paystack keys set, Pay opens Paystack. A verified webhook sets the workspace subscription to active.
- Without keys, the button explains that payments are not configured and does not 500.
- Test chat still works on the free plan within the existing 50-message cap (`billing-plans.ts`).

**Prompt**

```
Branch from latest main. On the Account page, add one Pay button for a single paid plan. Use the existing Paystack initialize path in web/netlify/functions/_shared/billing-subscribe-handler.ts and paystack-billing.ts. Send the owner to authorization_url. The existing Paystack webhook should mark that workspace paid. Show Free vs Paid until {date}.

If PAYSTACK_SECRET_KEY is missing, show a calm "Payments are not set up" state, not a stack trace. Do not add Stripe UI, invoices, or a plan comparison grid. Do not change the free-tier message cap except to make sure a test message still succeeds under it. Build. If keys are absent, say you verified the empty state only.
```

---

## M10 — Inbox polish in the MuseRelay shape

**Size:** M. **Depends on:** M7. M8 if the pause control must cover WhatsApp threads; otherwise dashboard threads are enough. No new accounts.

**Goal.** The inbox matches the reference product’s one important gesture: the assistant is handling it, or you are.

**In**

- On each thread, one switch: “Assistant is replying” / “You’re replying.” It is the M7 pause control, with those words, visible without opening a menu.
- A bell or badge for threads waiting on the owner (escalated or unanswered staff handoff). Reuse notifications only if the current API already returns them; otherwise a count on the Chats label is enough.
- Empty states in one sentence: no chats yet (“Try the assistant on Home”), no facts yet (“Add what the assistant should know”).

**Out.** Booking calendar, tickets, Instagram, Messenger, email, white-label, agencies, GDPR consent banners, multi-language settings, lead scoring charts. Those are MuseRelay features to copy only after the inbox is the product. Do not start them in this PR.

**Acceptance**

- The pause switch is the same control as M7, not a second flag.
- A paused WhatsApp or dashboard thread does not get a model reply.
- Home and Chats empty states do not mention agents, modules, or deployment.

**Prompt**

```
Branch from latest main. On the chats thread, show one switch labeled "Assistant is replying" / "You're replying" bound to the M7 pause/resume behavior. Do not add a new status enum if escalated already means paused. Add a count of threads waiting on the owner, using data the app already stores.

Rewrite empty states on Home and Chats so they only point at trying the assistant and adding facts. Do not build calendars, tickets, Instagram, or a lead-scoring chart. Build and verify pause, resume, and the waiting count.
```

---

## After M10 (not scheduled)

Only if the owner still wants MuseRelay parity, in this order, each its own PR: booking calendar with real slots; a lead list that is just name, phone, and “what they asked”; Instagram via the existing channel code; then anything about agencies or white-label. Do not start these while M1–M7 are open.

## Suggested order

M1 → M2 and M3 (M3 can follow M1 immediately) → M4 → M5 → M6 → M7 → M8 and M9 (either order) → M10.

Merge PR #16 before M1. The core loop is the regression check on every PR: one signed-in message, one saved thread, one workspace id.
