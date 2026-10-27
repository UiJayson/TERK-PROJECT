const DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

export type InstallOffer = "android" | "ios" | null;

export function installOffer(input: {
  standalone: boolean;
  dismissedAt: number | null;
  now: number;
  ios: boolean;
  android: boolean;
  canPromptAndroid: boolean;
}): InstallOffer {
  if (input.standalone) return null;
  if (input.dismissedAt != null && input.now - input.dismissedAt < DISMISS_MS) return null;
  if (input.canPromptAndroid || input.android) return "android";
  if (input.ios) return "ios";
  return null;
}

export function isIosDevice(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iPad|iPhone|iPod/i.test(userAgent)) return true;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

export function isAndroidDevice(userAgent: string): boolean {
  return /Android/i.test(userAgent);
}
