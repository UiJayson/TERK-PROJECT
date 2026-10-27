/** Install metadata shared by the Vite build and the PWA tests. */
export const terkManifest = {
  name: "TERK",
  short_name: "TERK",
  description: "The receptionist for your business. Answer customers from your phone.",
  start_url: "/app",
  scope: "/",
  display: "standalone" as const,
  orientation: "portrait" as const,
  background_color: "#17191c",
  theme_color: "#17191c",
  lang: "en",
  categories: ["business", "productivity"],
  icons: [
    { src: "/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
  screenshots: [
    {
      src: "/pwa-screenshot-narrow.png",
      sizes: "390x844",
      type: "image/png",
      form_factor: "narrow" as const,
      label: "TERK on a phone",
    },
  ],
};
