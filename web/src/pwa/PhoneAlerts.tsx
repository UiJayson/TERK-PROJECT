import { useEffect, useState } from "react";
import { isIosDevice } from "./install-offer";

interface PushConfig {
  configured: boolean;
  publicKey: string | null;
}

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function installedApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function PhoneAlerts() {
  const ios = isIosDevice(navigator.userAgent, navigator.maxTouchPoints);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/push", { credentials: "include" })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as PushConfig & { error?: string };
        if (!response.ok) throw new Error(data.error || "Could not check phone alerts");
        if (!cancelled) setConfig({ configured: Boolean(data.configured), publicKey: data.publicKey ?? null });
      })
      .catch((error: unknown) => {
        if (!cancelled) setStatus(error instanceof Error ? error.message : "Could not check phone alerts");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function subscribe() {
    if (!config?.publicKey) return;
    setBusy(true);
    setStatus("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("Alerts are blocked in the browser settings for this site.");
        return;
      }
      const registration = await navigator.serviceWorker?.ready;
      if (!registration?.pushManager) {
        setStatus("Alerts start after TERK is installed. On iPhone, add it to your Home Screen and open it from there.");
        return;
      }
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey) as BufferSource,
      });
      const json = subscription.toJSON();
      const response = await fetch("/api/push", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save this phone");
      setStatus("Phone alerts are on for this browser.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not turn on phone alerts");
    } finally {
      setBusy(false);
    }
  }

  const iosNeedsInstall = ios && !installedApp();

  return (
    <section className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5" aria-label="Phone alerts">
      <header className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Phone alerts</h2>
        <p className="cb-faint mt-0.5 text-[13px]">
          Get a notification when a chat needs you, or when a customer writes while you are replying.
        </p>
      </header>
      {iosNeedsInstall ? (
        <p className="cb-muted text-[13px]">
          On iPhone, alerts arrive only after you add TERK to your Home Screen and open it from the icon.
        </p>
      ) : null}
      {config && !config.configured ? (
        <p className="cb-muted text-[13px]">Phone alerts are not turned on for this workspace yet.</p>
      ) : null}
      <div>
        <button
          type="button"
          className="cb-btn cb-btn-ink"
          disabled={busy || !config?.configured || iosNeedsInstall}
          onClick={() => void subscribe()}
        >
          {busy ? "Turning on…" : "Turn on phone alerts"}
        </button>
      </div>
      {status ? <p className="cb-muted text-[13px]">{status}</p> : null}
    </section>
  );
}
