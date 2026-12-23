import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { usePermissions } from "../auth/usePermissions";
import type { AuthSession } from "../auth/types";
import { fetchNotificationPreferences, type NotificationPreferences } from "../api/notifications";
import { PhoneAlerts } from "../pwa/PhoneAlerts";
import { useCorbelLook, type CorbelPalette } from "./palette";

const PALETTES: { id: CorbelPalette; label: string; sw: string[] }[] = [
  { id: "mono", label: "Mono", sw: ["#121212", "#ffffff", "#e2e2de", "#a6a6a1"] },
  { id: "pastel", label: "Pastel", sw: ["#a9d2f1", "#a7e1ca", "#f1e08f", "#f6b4a3"] },
  { id: "ocean", label: "Ocean", sw: ["#173f5f", "#9fcbef", "#9fdce0", "#8fc6d6"] },
  { id: "sage", label: "Sage", sw: ["#234a3a", "#bfe0c4", "#ece2a8", "#e9c9a7"] },
];

export function AccountView() {
  const { theme, palette, setTheme: onTheme, setPalette: onPalette } = useCorbelLook();
  const { user, workspace, refresh } = useAuth();
  const { canManageSettings, isStaff } = usePermissions();
  const [name, setName] = useState(user?.name ?? "");
  const [workspaceName, setWorkspaceName] = useState(workspace?.name ?? "");
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    emailEnabled: true,
    whatsappEnabled: true,
    adminEmail: null,
    adminWhatsApp: null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    setName(user?.name ?? "");
    setWorkspaceName(workspace?.name ?? "");
  }, [user?.name, workspace?.name]);

  useEffect(() => {
    void fetchNotificationPreferences()
      .then(setNotificationPrefs)
      .catch(() => undefined);
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, workspaceName, notificationPreferences: notificationPrefs }),
      });
      const data = (await response.json()) as AuthSession & { error?: string; notificationPreferences?: NotificationPreferences };
      if (!response.ok) throw new Error(data.error ?? "Could not save settings");
      if (data.notificationPreferences) setNotificationPrefs(data.notificationPreferences);
      await refresh();
      setSuccess("Settings saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void handleSubmit(event)}>
      {isStaff ? <p className="cb-muted text-[13px]">Staff accounts have read-only access to settings.</p> : null}
      {error ? <p className="text-[13px] text-[var(--cb-down)]">{error}</p> : null}
      {success ? <p className="text-[13px] text-[var(--cb-up)]">{success}</p> : null}

      <section className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5" aria-label="Profile">
        <header>
          <h2 className="text-[17px] font-semibold">Profile</h2>
          <p className="cb-faint mt-0.5 text-[13px]">Your name and the email you sign in with.</p>
        </header>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Your name</span>
          <input className="cb-input" value={name} onChange={(event) => setName(event.target.value)} required disabled={!canManageSettings} readOnly={!canManageSettings} />
        </label>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Email</span>
          <input className="cb-input" value={user?.email ?? ""} disabled readOnly />
        </label>
      </section>

      <section className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5" aria-label="Appearance">
        <header>
          <h2 className="text-[17px] font-semibold">Appearance</h2>
          <p className="cb-faint mt-0.5 text-[13px]">Theme and colour apply straight away.</p>
        </header>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`cb-btn ${theme === "light" ? "cb-btn-ink" : ""}`} onClick={() => onTheme("light")}>Light</button>
          <button type="button" className={`cb-btn ${theme === "dark" ? "cb-btn-ink" : ""}`} onClick={() => onTheme("dark")}>Dark</button>
        </div>
        <div role="radiogroup" aria-label="Colour palette" className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          {PALETTES.map((option) => {
            const on = option.id === palette;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onPalette(option.id)}
                className={`relative flex items-center gap-2.5 rounded-[14px] p-2 pr-3.5 text-[13px] font-semibold ${on ? "bg-[var(--cb-glass-3)] shadow-[inset_0_0_0_1.5px_var(--cb-text)]" : "bg-[var(--cb-glass-2)] shadow-[inset_0_0_0_1px_var(--cb-line-2)]"}`}
              >
                <span aria-hidden="true" className="grid h-8 w-8 flex-none grid-cols-2 overflow-hidden rounded-[10px]">
                  {option.sw.map((color) => <i key={color} style={{ background: color }} />)}
                </span>
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5" aria-label="Workspace">
        <header>
          <h2 className="text-[17px] font-semibold">Workspace</h2>
          <p className="cb-faint mt-0.5 text-[13px]">The business name shown in the app. Business facts live in Setup.</p>
        </header>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Company / workspace name</span>
          <input className="cb-input" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} required disabled={!canManageSettings} readOnly={!canManageSettings} />
        </label>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Workspace ID</span>
          <input className="cb-input" value={workspace?.id ?? ""} disabled readOnly />
        </label>
      </section>

      <section className="cb-pane grid gap-[18px] p-4 sm:px-[22px] sm:py-5" aria-label="Notifications">
        <header>
          <h2 className="text-[17px] font-semibold">Notifications</h2>
          <p className="cb-faint mt-0.5 text-[13px]">Email and WhatsApp alerts when a chat needs you.</p>
        </header>
        <label className="flex items-center justify-between gap-3">
          <span className="font-semibold">Email alerts</span>
          <input type="checkbox" checked={notificationPrefs.emailEnabled} disabled={!canManageSettings} onChange={(event) => setNotificationPrefs((prefs) => ({ ...prefs, emailEnabled: event.target.checked }))} />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span className="font-semibold">WhatsApp admin alerts</span>
          <input type="checkbox" checked={notificationPrefs.whatsappEnabled} disabled={!canManageSettings} onChange={(event) => setNotificationPrefs((prefs) => ({ ...prefs, whatsappEnabled: event.target.checked }))} />
        </label>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Admin notification email</span>
          <input className="cb-input" type="email" value={notificationPrefs.adminEmail ?? ""} disabled={!canManageSettings} onChange={(event) => setNotificationPrefs((prefs) => ({ ...prefs, adminEmail: event.target.value.trim() || null }))} />
        </label>
        <label className="grid gap-1.5">
          <span className="cb-muted text-[12.5px] font-semibold">Admin WhatsApp number</span>
          <input className="cb-input" type="tel" value={notificationPrefs.adminWhatsApp ?? ""} disabled={!canManageSettings} onChange={(event) => setNotificationPrefs((prefs) => ({ ...prefs, adminWhatsApp: event.target.value.trim() || null }))} />
        </label>
      </section>

      {canManageSettings ? (
        <button type="submit" className="cb-btn cb-btn-ink justify-self-start" disabled={busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      ) : null}

      <div className="app-shell cb-legacy" data-theme={theme}>
        <PhoneAlerts />
      </div>
    </form>
  );
}
