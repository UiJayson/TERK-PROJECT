import { useEffect, useState } from "react";
import { DeviceMobile, ShareNetwork, X } from "@phosphor-icons/react";
import { installOffer, isAndroidDevice, isIosDevice, type InstallOffer } from "./install-offer";

const DISMISS_KEY = "terk:install-dismissed";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function dismissedAt(): number | null {
  const raw = Number(localStorage.getItem(DISMISS_KEY) || "");
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}

function standaloneNow(): boolean {
  const media = window.matchMedia("(display-mode: standalone)").matches;
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return media || ios;
}

export function InstallPrompt() {
  const [offer, setOffer] = useState<InstallOffer>(null);
  const [sheet, setSheet] = useState(false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const sync = (event: BeforeInstallPromptEvent | null) => {
      setOffer(
        installOffer({
          standalone: standaloneNow(),
          dismissedAt: dismissedAt(),
          now: Date.now(),
          ios: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
          android: isAndroidDevice(navigator.userAgent),
          canPromptAndroid: event != null,
        }),
      );
    };

    sync(null);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      const installEvent = event as BeforeInstallPromptEvent;
      setPromptEvent(installEvent);
      sync(installEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setOffer(null);
    setSheet(false);
  }

  async function install() {
    if (!promptEvent) {
      setSheet(true);
      return;
    }
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setPromptEvent(null);
    if (choice.outcome === "accepted") setOffer(null);
  }

  if (!offer && !sheet) return null;

  return (
    <>
      {offer ? (
        <aside className="install-card" aria-label="Install TERK">
          <DeviceMobile size={22} weight="regular" aria-hidden="true" />
          <div className="install-card__copy">
            <p className="install-card__title">Add TERK to your phone</p>
            <p>It opens full screen and keeps the app ready when your connection drops.</p>
          </div>
          <div className="install-card__actions">
            <button type="button" className="btn-pill" onClick={() => void install()}>
              {offer === "ios" ? "How to add" : "Install"}
            </button>
            <button type="button" className="btn-pill btn-pill--ghost" onClick={dismiss}>
              Not now
            </button>
          </div>
          <button type="button" className="install-card__close" aria-label="Dismiss install prompt" onClick={dismiss}>
            <X size={18} />
          </button>
        </aside>
      ) : null}

      {sheet ? (
        <div className="install-sheet" role="presentation" onClick={dismiss}>
          <div
            className="install-sheet__panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-sheet-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="install-sheet-title">
              {offer === "ios" ? "Add TERK to your Home Screen" : "Install TERK"}
            </h2>
            {offer === "ios" ? (
              <ol>
                <li>
                  <ShareNetwork size={18} aria-hidden="true" /> Tap the Share button in Safari.
                </li>
                <li>Tap Add to Home Screen.</li>
                <li>Leave Open as Web App turned on.</li>
                <li>Tap Add.</li>
              </ol>
            ) : (
              <ol>
                <li>Open the browser menu.</li>
                <li>Tap Install app, or Add to Home screen.</li>
                <li>Confirm.</li>
              </ol>
            )}
            <button type="button" className="btn-pill" onClick={dismiss}>
              Done
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
