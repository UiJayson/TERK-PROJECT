/// <reference lib="webworker" />
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { NetworkOnly } from "workbox-strategies";
import { isPrivateApiRequest } from "./pwa/cache-policy";

declare let self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

registerRoute(
  new NavigationRoute(createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/\.netlify\//],
  }),
);

const isPrivate = ({ url }: { url: URL }) => isPrivateApiRequest(url.pathname);
for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) {
  registerRoute(isPrivate, new NetworkOnly(), method);
}

self.addEventListener("message", (event) => {
  const data = event.data as { type?: string } | string | undefined;
  const type = typeof data === "string" ? data : data?.type;
  if (type === "SKIP_WAITING") self.skipWaiting();
});

interface PushBody {
  title?: string;
  body?: string;
  url?: string;
}

self.addEventListener("push", (event) => {
  let payload: PushBody = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = { body: event.data?.text() };
  }
  const title = payload.title?.trim() || "TERK";
  const body = payload.body?.trim() || "A chat needs you";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/pwa-192.png",
      badge: "/pwa-192.png",
      data: { url: payload.url || "/app/conversations" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = String(event.notification.data?.url || "/app/conversations");
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (!client.url.startsWith(self.location.origin)) continue;
        await client.focus();
        if ("navigate" in client) await (client as WindowClient).navigate(target);
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
