/** Requests that must never be answered from the app-shell cache. */
export function isPrivateApiRequest(pathname: string): boolean {
  return pathname.startsWith("/api/") || pathname.startsWith("/.netlify/");
}
