# WhatsApp Business Cloud API Setup

Connect your AI Business OS workspace to Meta WhatsApp so customers can message your AI receptionist and sales agents on WhatsApp.

## Prerequisites

- A [Meta Developer](https://developers.facebook.com/) account
- A Meta Business Portfolio with WhatsApp Business Platform enabled
- A deployed AI Business OS site (e.g. `https://harbor-ai-business-os.netlify.app`)

## Step 1 — Create a Meta App

1. Go to [Meta for Developers](https://developers.facebook.com/apps/) → **Create App**.
2. Choose **Business** as the app type.
3. Add the **WhatsApp** product to your app.

## Step 2 — Get credentials

From **WhatsApp → API Setup** in the Meta dashboard, copy:

| Credential | Where to find it | Used for |
|------------|------------------|----------|
| **Phone Number ID** | API Setup → From phone number | Routing inbound messages to your workspace |
| **WhatsApp Business Account ID (WABA ID)** | API Setup (optional) | Reference / future features |
| **Permanent Access Token** | System User or temporary token → generate permanent token | Sending replies via Graph API |
| **App Secret** | App Settings → Basic | Webhook signature verification |

## Step 3 — Configure webhook in Meta

1. In Meta → WhatsApp → **Configuration**, set:

   **Callback URL**
   ```
   https://YOUR-SITE.netlify.app/api/whatsapp/webhook
   ```

2. **Verify token** — choose any random string (e.g. `my-secure-verify-token-2026`). You will enter the same string in AI Business OS Integrations.

3. Subscribe to webhook fields:
   - `messages`

4. Click **Verify and save**. Meta sends a GET request; your site must respond with the challenge string.

## Step 4 — Connect in the dashboard

1. Sign in as an owner or admin. **WhatsApp** is in the sidebar (`/app/integrations`). **Setup** (`/app/onboarding`) is the full business wizard.
2. Under WhatsApp, enter:
   - Phone Number ID
   - WhatsApp Business Account ID (optional)
   - Access Token (stored encrypted on that workspace; there is no platform send-token env var)
   - Webhook Verify Token (same string as Step 3)
3. Save. The form stores the number. It does not subscribe the number inside Meta for you.
4. One Meta app and one callback URL serve every workspace. Inbound `phone_number_id` selects the workspace. If two workspaces save the same id, the lowest `workspace_id` wins.

## Step 5 — Test

1. Add your personal WhatsApp number as a test recipient in Meta, or use a production number after business verification.
2. On the WhatsApp page, send a test message to your phone (country code, no `+`).
3. Message the business number. A reply uses that workspace's knowledge. If the fact is not saved, the customer gets: "I don't have that information right now. Let me connect you with the team." and the thread is handed to a person.

## Environment variables (names only)

| Variable | Required | Role |
|----------|----------|------|
| `DATABASE_URL` | Yes | Postgres. Also accepted: `SUPABASE_DATABASE_URL`, `SUPABASE_DB_URL`, `NETLIFY_DB_URL`, `NETLIFY_DATABASE_URL` |
| `AUTH_SECRET` | Yes | Sessions. Fallback key for stored channel tokens |
| `SECRET_ENCRYPTION_KEY` | Production | Preferred key for stored WhatsApp tokens |
| `WHATSAPP_APP_SECRET` or `META_APP_SECRET` | Production | `X-Hub-Signature-256`. Missing secret rejects the webhook |
| `INTERNAL_WEBHOOK_SECRET` | Production | Sync webhook to background function. Missing secret makes dispatch fail and Meta retries |
| `AI_PROVIDER` | No | `anthropic` (default), `openai`, or `netlify` |
| `ANTHROPIC_API_KEY` | When provider is anthropic | Chat. If missing, the customer gets the safe sentence and a human handoff, not sample business facts |
| `OPENAI_API_KEY` | openai provider, or anthropic fallback | Chat and embeddings |
| `OPENAI_BASE_URL` | When `AI_PROVIDER=netlify` | Gateway base URL |
| `AI_MODEL` / `AI_EMBEDDING_MODEL` | No | Overrides |
| `PILOT_WHATSAPP_ALL_PLANS` | No | Default off. `1`, `true`, or `yes` allows WhatsApp on every plan. Message caps and past-due blocks stay |

## How inbound messages flow

```
Meta → GET/POST /api/whatsapp/webhook
  → Verify token (GET) or signature (POST)
  → Parse messages
  → POST /.netlify/functions/whatsapp-process-background
  → 200 only if that handoff is accepted; otherwise 503 so Meta retries
Background:
  → workspace by phone_number_id (stable order)
  → claim message_id
  → if the thread is paused, save the inbound and send the hold line once
  → otherwise answer from tenant knowledge, or the safe sentence
  → send via Graph v21.0 with the workspace token
  → on a retryable send/AI failure before a successful send, release the claim and try again
  → 401 and other 4xx keep the claim and are logged
```

Staff replies from Chats (`POST /api/conversations/:id/reply`) use the same Graph send. The thread shows Sent or Not sent.

`pending_messages` is not drained. Retryable failures are retried in the background function, then left for a later Meta delivery if the claim was released.

## Database

Apply the SQL migrations in order. This loop uses:

- `004_whatsapp_webhook_logs.sql` — webhook log and `whatsapp_processed_messages`
- `023_message_delivery.sql` — `messages.delivery_status`, `messages.delivery_error`, `conversations.escalation_hold_sent_at`

Do not drop tables to "reset" a stuck message. Releasing a claimed id is what a retryable failure already does.

## Troubleshooting

| Symptom | What to check |
|---------|----------------|
| Webhook verify 403 | Verify token must match a saved workspace token |
| Signature 403 | `WHATSAPP_APP_SECRET` or `META_APP_SECRET` |
| Dispatch 503 in Meta | `INTERNAL_WEBHOOK_SECRET` on both functions, and the invoke URL ends in `-background` |
| Customer hears sample hours or prices | Should not happen. Knowledge must be this workspace's facts. Sample Harbor Workspace text is ignored |
| No model configured | Safe sentence plus handoff. Set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` |
| Free plan, customer got an upgrade sentence | Should not happen. The owner is notified. Set `PILOT_WHATSAPP_ALL_PLANS=1` to allow WhatsApp on every plan |
| Staff reply stays in the dashboard | Delivery status Not sent. Token, phone number id, or the customer's phone is missing |
| 401 from Graph | Permanent. Reconnect the token. The message is not retried |
| 429 or 5xx | Retried, then the claim is released if nothing was sent |

