# TERK / Harbor AI — read-only audit

Date: 2026-10-13. Scope: this repo plus a short probe of https://terky.netlify.app/. No application code was changed. Local `npm install` / build was not run (no `node_modules`). A full signed-in chat was not sent, so the AI round trip was not executed against production.

The product in this repo is **Harbor AI / AI Business OS**. The string “TERK” does not appear. The live site title is `Harbor AI — AI Business OS` (`web/index.html`), which matches this codebase. README still points at `harbor-ai-business-os.netlify.app` (that host is up, but its health check reports the database key missing).

## 1. Stack

| Layer | What the code actually is |
| --- | --- |
| App | React 19 + Vite 6 + React Router 7 SPA. Dashboard lives under `/app` (`web/src/App.tsx`). |
| Build / host | Root `netlify.toml`: `npm run build --prefix web`, publish `web/dist`, functions `web/netlify/functions`. SPA fallback `/* → /index.html`. A second `web/netlify.toml` exists and is not the file Netlify is using (live headers match the root file). |
| Backend | ~50 Netlify Functions (modern `export default` + `config.path`). Shared logic in `web/netlify/functions/_shared/`. |
| Database | Postgres via `postgres` (postgres.js), **not** `@supabase/supabase-js`. URL from `DATABASE_URL` / `SUPABASE_*` / `NETLIFY_DB_*` (`_shared/config.ts`, `_shared/db.ts`). Schema: `web/supabase/migrations/001_initial_schema.sql` onward (21 files). Tenant column is **`workspace_id`**. There is no `business_id`. |
| AI | Server-only. `@anthropic-ai/sdk` and `openai` are function dependencies. Provider switch: `AI_PROVIDER` = `anthropic` (default) \| `openai` \| `netlify` (`_shared/ai-engine.ts`). Embeddings: OpenAI `text-embedding-3-small`, keyword fallback if embeddings fail (`_shared/knowledge-retrieval.ts`). |
| Auth | Custom, not Supabase Auth. Email + bcrypt, JWT (`jose`) in an HttpOnly `SameSite=Lax` cookie **and** `localStorage` key `aios_token` (`_shared/auth-crypto.ts`, `web/src/auth/api.ts`). Roles: owner / admin / staff. |

**Live probe (terky, unauthenticated):** `GET /.netlify/functions/health` → `supabase: connected`, `anthropic: connected`, `whatsapp` / `paystack` / `resend` / `sentry`: `missing_key`. `POST /api/auth/login` with a fake user returned `401 Invalid email or password` (handler reached the user lookup, not a config crash). `GET /api/conversations` and `GET /api/agents` returned `401`. `POST /api/chat` with `{}` returned `400 Message is required` before any model call.

## 2. Dashboard sections

Statuses describe the **code path**. “Functional” means UI + authenticated API + DB read/write exist. It does not mean a human has completed the flow on terky.

| Section | Status | Evidence |
| --- | --- | --- |
| Overview | Functional | `web/src/pages/dashboard/DashboardHome.tsx` loads `/api` analytics, agents, conversations, knowledge, channels. |
| Analytics | Partial | Counts and charts are derived in `_shared/runtime-store.ts` `getAnalyticsSummary`. **Sales influenced is fake:** `salesLeads * 1200`. Empty-state currency is hardcoded GBP in `AnalyticsPage.tsx`. |
| My Agents | Functional | Catalog is fixed (reception / sales / marketing) in `agents.ts`. Test chat is `POST /api/agents/:id/test` → `processWorkspaceMessage` (`agents-test.ts`). |
| Conversations | Partial | List, paginate, resolve: `conversations.ts` + `ConversationsPage.tsx`. No composer to reply as a human. |
| Leads | Functional | `leads.ts` lists rows written by the runtime (`runtime-store.ts` `upsertLead`). |
| Knowledge Base | Functional | CRUD, shared-markdown “company brain”, PDF/DOCX/TXT upload: `knowledge.ts`, `knowledge-upload.ts`. Retrieval is hybrid keyword + vectors. |
| Channels | Partial | Status comes from the API (`ChannelsPage.tsx`). Website is “available” by plan. **Email is hardcoded “Coming soon”.** Connect forms live on Integrations. |
| Onboarding | Functional | Wizard writes structured profile/hours/pricing/policies: `onboarding.ts`. Until the wizard is complete, Track 1 structured answers are skipped (`ai-runtime.ts`). |
| Validation | Functional | Questions, review, regenerate: `validation.ts` + `ValidationPage.tsx`. |
| Deployment gate | Functional | Gate, go-live, KB rollback, retrieval test (not the full chat pipeline): `deployment.ts`. |
| Modules | Partial | Install/uninstall persists for two built-ins only, appointments and ecommerce (`_shared/kernel/index.ts`, `modules.ts`). |
| Integrations | Partial | Embed snippet, WhatsApp and Instagram credential save, webhook URL, test send: `channels.ts`, `whatsapp-webhook.ts`. Live health: WhatsApp app secret **not set**, so production webhooks fail closed. |
| Billing | Partial | Paystack if `PAYSTACK_SECRET_KEY` is set, else Stripe Checkout (`billing-subscribe-handler.ts`). Live health: Paystack **not set**. Customer portal is Stripe-only (`billing.ts`). |
| System Health | Functional | Workspace-scoped 24h metrics, owner role: `observability-health.ts`. |
| Admin Health | Broken | Page sends the user JWT (`web/src/api/observability.ts`). API ignores workspace role and requires the static `ADMIN_TOKEN` (`observability-health.ts`). A normal owner gets 401. |
| Settings | Functional | Name, workspace name, notification prefs: `settings.ts`. |

Dev-only fixture data exists (`web/src/dev/mockApi.ts`) and is imported only when `import.meta.env.DEV` and `localStorage harbor:preview=1` (`web/src/main.tsx`). It is not in the production bundle.

## 3. Security

No live API keys were found in the tree. `.env` is gitignored; `.env.example` holds placeholders only. A search for `sk-ant-api03-` plus a real suffix found nothing. **Values below are names only.**

| Risk | Where |
| --- | --- |
| Unauthenticated model spend | `chat.ts`: if the body has no session and no `public_key`, it still calls `runAgentTurn` on bundled sample knowledge, with `Access-Control-Allow-Origin: *`. Rate-limited, but it spends the platform key and is **not** saved to a tenant. |
| Public key-presence endpoint | `health.ts` `GET /.netlify/functions/health` is unauthenticated and reports which services have a configured secret. Confirmed live. |
| Credit-burning test route | `ai-test.ts` `GET /.netlify/functions/ai-test` calls Anthropic (then OpenAI). Open unless `NODE_ENV` or Netlify `CONTEXT` is `production` **and** `ADMIN_TOKEN` matches. |
| RLS does not protect tenants | `_shared/db.ts`: the app connects as the Postgres owner, which bypasses RLS. Isolation is `workspace_id` in application queries. Messages are loaded by `conversation_id` only after the conversation row is checked. A missed filter is a cross-tenant leak. |
| Session token in JS | JWT is also stored in `localStorage` (`aios_token`), so any XSS can call the API. Cookie is HttpOnly. |
| Dev admin token | Non-production `ADMIN_TOKEN` falls back to a well-known string in `_shared/config.ts`. Production with the var unset disables admin routes (empty token never matches). |
| Admin Health mismatch | See table. The UI cannot show platform-wide metrics with a normal login. That is safer than the page implies, and the page is unusable. |

AI calls are **not** made from the browser. The client only `fetch`es `/api/*`. `VITE_SENTRY_DSN` is the only client env read (`web/src/lib/sentry.ts`); it was unset on the live health check.

## 4. Reusable as-is

- Auth, workspace roles, and `requireAuthWithWorkspaceAccess`.
- The core loop function `processWorkspaceMessage` (`_shared/ai-runtime.ts`): route → retrieve knowledge → server AI → `appendConversationTurn` with `workspace_id` → leads.
- The in-app test already wired to it: My Agents → Test (`AgentTestModal.tsx` → `agents-test.ts`), channel `"dashboard"`.
- Conversations inbox (`GET /api/conversations`) and knowledge CRUD + retrieval.
- WhatsApp webhook front door (signature check, fail closed in production without `WHATSAPP_APP_SECRET`) and Paystack initialize/verify — present, not configured on terky.
- Netlify function layout, CSP, and the migration set.

Do not treat Analytics “sales influenced”, the Admin Health page, the email channel, or the public `/api/chat` demo path as product.

## 5. Smallest path to the core-loop milestone

The loop the owner described is **already implemented**. Tenant id is `workspace_id`, not `business_id`. Do not add a parallel table.

**Prove it (no new product surface):**

1. On terky, register one account (creates a workspace). Reception is the default enabled agent; free plan allows 50 messages, 1 agent, channels `website` + `dashboard` (`billing-plans.ts`).
2. Add one knowledge row (hours or a price) in Knowledge Base.
3. My Agents → Test the reception agent with a question that quote should hit that row.
4. Open Conversations and confirm the same thread. That is the milestone.

**Change before calling it the product (small diff):**

- Hide nav items that are not the loop: Analytics, Channels, Onboarding, Validation, Deployment gate, Modules, Integrations, Billing, System Health, Admin Health, and the extra agent tabs (catalog, marketing, BI, workflows). Leave Overview, My Agents, Conversations, Knowledge Base, Leads, Settings (`web/src/config/navigation.ts`).
- Reject `/api/chat` unless the caller has a session or a valid `public_key` (`chat.ts`). That closes the unauthenticated model path.
- Leave WhatsApp, human reply, and Paystack out of the UI until the next milestone.

**Later, still on this repo:**

- WhatsApp: Meta app, `WHATSAPP_APP_SECRET` (or `META_APP_SECRET`), phone number id + token saved per workspace, webhook `https://terky.netlify.app/api/whatsapp/webhook`, and `INTERNAL_WEBHOOK_SECRET` so the background processor accepts the handoff (`whatsapp-webhook.ts`). Code exists; live key does not.
- Human takeover: escalation keywords already pause the model (`ai-runtime.ts` `isConversationEscalated`). Missing piece is a reply box on Conversations that writes a `role: agent` or staff message and sets status `escalated`.
- Paystack: `PAYSTACK_SECRET_KEY` plus webhook secret. Subscribe already prefers Paystack when that key is set.

**Accounts / keys:** Supabase (or any Postgres) and an Anthropic key are already reported connected on terky, plus `AUTH_SECRET` (login works). Not required for the loop: OpenAI (only for embeddings; keyword search still runs), WhatsApp/Meta, Paystack, Stripe, Resend, Sentry.

**Effort:** verification plus a nav hide and the chat guard. Not a new backend. WhatsApp and payments are separate and blocked on those accounts.

## Facts vs assumptions

**Verified in code or by the live probe above:** stack, routes, `workspace_id` (no `business_id`), server-side AI, section wiring, fake sales figure, Admin Health auth mismatch, public health payload, login/conversations status codes, no secrets in the working tree.

**Not verified:** a successful model reply and a row appearing in Conversations on terky; whether terky’s `DATABASE_URL` points at Supabase specifically (any Postgres URL satisfies the code); whether duplicate `/api/billing/subscribe` registrations (`billing.ts` and `billing-subscribe.ts`) resolve to the same handler in Netlify’s router (both call `handleBillingSubscribe`).

**Assumption:** terky is a deploy of this repo. Supported by the identical title, asset layout, health JSON shape, and auth error strings. Not proven by a commit SHA on the response.
