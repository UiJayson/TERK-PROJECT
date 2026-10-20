import {
  netlifyBackgroundFunctionUrl,
  summarizeHttpErrorBody,
  WHATSAPP_BACKGROUND_FUNCTION,
} from "../netlify/functions/_shared/background-dispatch.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const url = netlifyBackgroundFunctionUrl(
  "https://terky.netlify.app",
  WHATSAPP_BACKGROUND_FUNCTION,
);
assert(
  url === "https://terky.netlify.app/.netlify/functions/whatsapp-process-background",
  `unexpected dispatch url: ${url}`,
);

const withSlash = netlifyBackgroundFunctionUrl(
  "https://terky.netlify.app/",
  WHATSAPP_BACKGROUND_FUNCTION,
);
assert(
  withSlash === "https://terky.netlify.app/.netlify/functions/whatsapp-process-background",
  `trailing slash changed the dispatch url: ${withSlash}`,
);

assert(!url.includes("/internal/"), "dispatch url must not use /internal/whatsapp/process");
assert(url.endsWith("-background"), "background functions require the -background suffix");

const html = summarizeHttpErrorBody(
  "<!DOCTYPE html><html><head><title>Page not found</title></head><body>Netlify</body></html>",
);
assert(html === "HTML page: Page not found", `unexpected html summary: ${html}`);

console.log("whatsapp background dispatch url ok");
