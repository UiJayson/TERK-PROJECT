import type { RuntimeConversation } from "../api/runtime";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAYPARTS = ["12 AM – 8 AM", "8 AM – 12 PM", "12 PM – 4 PM", "4 PM – 12 AM"];

export function channelLabel(channel: string): string {
  const key = channel.toLowerCase();
  if (key === "whatsapp") return "WhatsApp";
  if (key === "website") return "Website";
  if (key === "instagram") return "Instagram";
  if (key === "email") return "Email";
  if (key === "dashboard") return "Dashboard";
  return channel;
}

export function monthDelta(values: number[]): number | null {
  if (values.length < 2) return null;
  const current = values[values.length - 1] ?? 0;
  const previous = values[values.length - 2] ?? 0;
  if (previous === 0) return null;
  return (current - previous) / previous;
}

/** Customer messages by weekday and daypart. Monday is column 0. */
export function messageHeat(conversations: RuntimeConversation[], channel?: string): number[][] {
  const grid = DAYPARTS.map(() => DAYS.map(() => 0));
  for (const conversation of conversations) {
    if (channel && conversation.channel !== channel) continue;
    for (const message of conversation.messages) {
      if (message.role !== "customer") continue;
      const at = new Date(message.sentAt);
      if (Number.isNaN(at.getTime())) continue;
      const day = (at.getDay() + 6) % 7;
      const hour = at.getHours();
      const part = hour < 8 ? 0 : hour < 12 ? 1 : hour < 16 ? 2 : 3;
      const row = grid[part];
      if (row) row[day] = (row[day] ?? 0) + 1;
    }
  }
  return grid;
}

export function heatTotal(grid: number[][]): number {
  return grid.reduce((sum, row) => sum + row.reduce((inner, value) => inner + value, 0), 0);
}

export function hueOf(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return hash;
}

export function initialsOf(name: string): string {
  return name
    .replace(/&/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export function relativeFromIso(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
