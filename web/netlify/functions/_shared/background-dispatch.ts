/** Netlify background functions are invoked only at this path, including the `-background` suffix. */
export const WHATSAPP_BACKGROUND_FUNCTION = "whatsapp-process-background";

export function netlifyBackgroundFunctionUrl(siteUrl: string, functionName: string): string {
  return new URL(`/.netlify/functions/${functionName}`, siteUrl).toString();
}

/** Keep function logs to one short line. Netlify's 404 is a full HTML document. */
export function summarizeHttpErrorBody(body: string): string {
  const compact = body.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  if (/<!doctype html/i.test(compact) || /<html/i.test(compact)) {
    const title = compact.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim();
    return title ? `HTML page: ${title}` : "HTML error page";
  }
  return compact.slice(0, 200);
}

/** Meta retries non-2xx. A failed handoff must not look like success. */
export function webhookStatusForDispatch(accepted: boolean, messageCount: number): number {
  if (messageCount === 0 || accepted) return 200;
  return 503;
}
