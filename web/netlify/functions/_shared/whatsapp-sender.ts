import { GRAPH_API_VERSION } from "./whatsapp.ts";

export interface WhatsAppSendResult {
  messageId?: string;
}

export class WhatsAppSenderError extends Error {
  status: number;
  code?: number;
  body: string;

  constructor(status: number, body: string, code?: number) {
    super(`WhatsApp API error (${status}): ${body}`);
    this.name = "WhatsAppSenderError";
    this.status = status;
    this.body = body;
    this.code = code;
  }

  get isTokenExpired(): boolean {
    return this.status === 401;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }

  get isServerError(): boolean {
    return this.status >= 500;
  }

  get failureClass(): "permanent" | "retryable" {
    return classifyWhatsAppStatus(this.status);
  }

  get isRetryable(): boolean {
    return this.failureClass === "retryable";
  }
}

export function classifyWhatsAppStatus(status: number): "permanent" | "retryable" {
  if (status === 429 || status >= 500) return "retryable";
  return "permanent";
}

export function shouldReleaseWhatsAppClaim(input: {
  sent: boolean;
  failureClass: "permanent" | "retryable";
}): boolean {
  return !input.sent && input.failureClass === "retryable";
}

function graphUrl(phoneNumberId: string): string {
  return `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`;
}

async function parseApiError(response: Response): Promise<WhatsAppSenderError> {
  const body = await response.text();
  let code: number | undefined;
  try {
    const parsed = JSON.parse(body) as { error?: { code?: number; message?: string } };
    code = parsed.error?.code;
  } catch {
    // ignore JSON parse errors
  }
  return new WhatsAppSenderError(response.status, body, code);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postMessage(
  phoneNumberId: string,
  accessToken: string,
  body: Record<string, unknown>,
): Promise<Response> {
  return fetch(graphUrl(phoneNumberId), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

async function executeWithRetries(
  phoneNumberId: string,
  accessToken: string,
  body: Record<string, unknown>,
  logContext: string,
): Promise<WhatsAppSendResult> {
  const rateLimitDelays = [2000, 4000];
  let serverRetried = false;

  for (let attempt = 0; attempt < rateLimitDelays.length + 2; attempt++) {
    const response = await postMessage(phoneNumberId, accessToken, body);

    if (response.ok) {
      const data = (await response.json()) as { messages?: Array<{ id?: string }> };
      console.info(`WhatsApp send OK (${logContext}):`, data.messages?.[0]?.id ?? "no-id");
      return { messageId: data.messages?.[0]?.id };
    }

    const error = await parseApiError(response);

    if (classifyWhatsAppStatus(error.status) === "permanent") {
      console.error(
        `WhatsApp permanent failure status=${error.status} code=${error.code ?? "none"} (${logContext})`,
      );
      throw error;
    }

    if (error.isRateLimited && attempt < rateLimitDelays.length) {
      const delay = rateLimitDelays[attempt];
      console.warn(`WhatsApp rate limited (${logContext}), retrying in ${delay}ms`);
      await sleep(delay);
      continue;
    }

    if (error.isServerError && !serverRetried) {
      serverRetried = true;
      console.warn(`WhatsApp server error (${logContext}), retrying once`);
      await sleep(1000);
      continue;
    }

    throw error;
  }

  throw new WhatsAppSenderError(429, "Rate limit retries exhausted");
}

export async function sendTextMessage(
  toPhone: string,
  text: string,
  phoneNumberId: string,
  accessToken: string,
): Promise<WhatsAppSendResult> {
  const body = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toPhone,
    type: "text",
    text: { body: text, preview_url: false },
  };

  return executeWithRetries(phoneNumberId, accessToken, body, `text to ${toPhone}`);
}

export async function sendTypingIndicator(
  toPhone: string,
  phoneNumberId: string,
  accessToken: string,
): Promise<void> {
  try {
    const response = await postMessage(phoneNumberId, accessToken, {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: toPhone,
      typing_indicator: { type: "text" },
    });

    if (!response.ok) {
      const detail = await response.text();
      console.warn(`WhatsApp typing indicator not supported or failed (${response.status}): ${detail}`);
    }
  } catch (error) {
    console.warn("WhatsApp typing indicator skipped:", error);
  }
}

export async function sendTemplateMessage(
  toPhone: string,
  templateName: string,
  languageCode: string,
  phoneNumberId: string,
  accessToken: string,
): Promise<WhatsAppSendResult> {
  const body = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toPhone,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
    },
  };

  return executeWithRetries(
    phoneNumberId,
    accessToken,
    body,
    `template ${templateName} to ${toPhone}`,
  );
}
