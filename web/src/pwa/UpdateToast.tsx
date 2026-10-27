import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

export function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error("service worker registration failed:", error);
    },
  });
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <>
      {offline ? (
        <p className="offline-banner" role="status">
          You're offline. Saved screens stay open. New chats need a connection.
        </p>
      ) : null}
      {needRefresh ? (
        <div className="update-toast" role="status">
          <p>A new version of TERK is ready.</p>
          <button type="button" className="btn-pill" onClick={() => void updateServiceWorker(true)}>
            Update
          </button>
          <button type="button" className="btn-pill btn-pill--ghost" onClick={() => setNeedRefresh(false)}>
            Later
          </button>
        </div>
      ) : null}
    </>
  );
}
