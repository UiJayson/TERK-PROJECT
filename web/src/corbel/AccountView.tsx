import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "../auth/AuthContext";
import { usePermissions } from "../auth/usePermissions";
import type { AuthSession } from "../auth/types";
import { fetchNotificationPreferences, type NotificationPreferences } from "../api/notifications";
import { PhoneAlerts } from "../pwa/PhoneAlerts";
import { Avatar, Segmented } from "./primitives";
import { hueOf } from "./derive";
import { useCorbelLook } from "./palette";
import { useCorbelToast } from "./toast";
import { CALM, Field, INPUT, PalettePicker, Row, SetCard, Switch } from "./settings-ui";

type SetTab = "profile" | "appearance" | "workspace" | "notifications";

const SET_TABS: { id: SetTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "workspace", label: "Workspace" },
  { id: "notifications", label: "Notifications" },
];

interface Draft {
  name: string;
  workspaceName: string;
  prefs: NotificationPreferences;
}

const EMPTY_PREFS: NotificationPreferences = {
  emailEnabled: true,
  whatsappEnabled: true,
  adminEmail: null,
  adminWhatsApp: null,
};

export function AccountView() {
  const { theme, palette, setTheme: onTheme, setPalette: onPalette } = useCorbelLook();
  const { user, workspace, refresh } = useAuth();
  const { canManageSettings, isStaff, role } = usePermissions();
  const toast = useCorbelToast();
  const [tab, setTab] = useState<SetTab>("profile");
  const [saved, setSaved] = useState<Draft>({
    name: user?.name ?? "",
    workspaceName: workspace?.name ?? "",
    prefs: EMPTY_PREFS,
  });
  const [draft, setDraft] = useState<Draft>(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const next = { name: user?.name ?? "", workspaceName: workspace?.name ?? "" };
    setSaved((current) => ({ ...current, ...next }));
    setDraft((current) => ({ ...current, ...next }));
  }, [user?.name, workspace?.name]);

  useEffect(() => {
    void fetchNotificationPreferences()
      .then((prefs) => {
        setSaved((current) => ({ ...current, prefs }));
        setDraft((current) => ({ ...current, prefs }));
      })
      .catch(() => undefined);
  }, []);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  async function save() {
    if (!canManageSettings || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name,
          workspaceName: draft.workspaceName,
          notificationPreferences: draft.prefs,
        }),
      });
      const data = (await response.json()) as AuthSession & { error?: string; notificationPreferences?: NotificationPreferences };
      if (!response.ok) throw new Error(data.error ?? "Could not save settings");
      const prefs = data.notificationPreferences ?? draft.prefs;
      const next = { name: draft.name, workspaceName: draft.workspaceName, prefs };
      setSaved(next);
      setDraft(next);
      await refresh();
      toast("Settings saved");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save settings";
      setError(message);
      toast(message);
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    setDraft(saved);
    setError("");
    toast("Changes discarded");
  }

  const roleLabel = role === "owner" ? "Owner" : role === "admin" ? "Admin" : "Staff";

  return (
    <div className="grid gap-4 pb-2">
      {isStaff ? <p className="cb-muted text-[13px]">Staff accounts have read-only access to settings.</p> : null}
      {error ? <p className="text-[13px] text-[var(--cb-down)]">{error}</p> : null}

      <div className="cb-noscroll -mx-1 overflow-x-auto px-1 py-0.5">
        <Segmented<SetTab> items={SET_TABS} value={tab} onChange={setTab} label="Settings sections" tabs />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          role="tabpanel"
          aria-label={SET_TABS.find((item) => item.id === tab)?.label}
          className="grid gap-4"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.18 } }}
          transition={{ duration: 0.45, ease: CALM }}
        >
          {tab === "profile" ? (
            <SetCard i={0} title="Your profile" sub="How you appear in the workspace.">
              <div className="flex items-center gap-3.5">
                <Avatar name={draft.name || "You"} hue={hueOf(draft.name || "You")} size={56} />
                <span className="grid min-w-0">
                  <b className="truncate text-[16px] font-semibold">{draft.name || " "}</b>
                  <small className="cb-faint text-[12.5px]">{roleLabel} · {saved.workspaceName || "TERK"}</small>
                </span>
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Full name">
                  <input className={INPUT} value={draft.name} maxLength={60} autoComplete="name" disabled={!canManageSettings} readOnly={!canManageSettings} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
                </Field>
                <Field label="Email" hint="This is the email you sign in with.">
                  <input className={`${INPUT} cb-muted`} value={user?.email ?? ""} readOnly aria-readonly="true" />
                </Field>
                <Field label="Role" hint="Only another owner can change this.">
                  <input className={`${INPUT} cb-muted`} value={roleLabel} readOnly aria-readonly="true" />
                </Field>
              </div>
            </SetCard>
          ) : null}

          {tab === "appearance" ? (
            <SetCard i={0} title="Appearance" sub="Applies straight away, on this device.">
              <Row title="Theme" desc="Dark is easier on the eyes in the evening.">
                <Segmented<"light" | "dark">
                  items={[{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }]}
                  value={theme}
                  label="Theme"
                  onChange={(next) => onTheme(next)}
                />
              </Row>
              <div className="border-t border-[var(--cb-line)] pt-4">
                <Row id="cb-set-pal" title="Colour" desc="Black and white by default. Status colours keep their meaning in every palette.">
                  <PalettePicker value={palette} onChange={onPalette} />
                </Row>
              </div>
            </SetCard>
          ) : null}

          {tab === "workspace" ? (
            <SetCard i={0} title="Workspace" sub="The business name shown in the app. Business facts live in Setup.">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Company / workspace name" wide>
                  <input className={INPUT} value={draft.workspaceName} disabled={!canManageSettings} readOnly={!canManageSettings} onChange={(event) => setDraft((current) => ({ ...current, workspaceName: event.target.value }))} />
                </Field>
                <Field label="Workspace ID" hint="This identifier stays the same.">
                  <input className={`${INPUT} cb-muted`} value={workspace?.id ?? ""} readOnly aria-readonly="true" />
                </Field>
              </div>
            </SetCard>
          ) : null}

          {tab === "notifications" ? (
            <SetCard i={0} title="Alerts" sub="Email and WhatsApp alerts when a chat needs you.">
              <ul className="m-0 grid list-none p-0">
                <li className="border-b border-[var(--cb-line)] py-3.5 first:pt-0">
                  <Row title="Email alerts" desc="Send an email when a chat needs a person.">
                    <Switch on={draft.prefs.emailEnabled} disabled={!canManageSettings} label="Email alerts" onChange={(value) => setDraft((current) => ({ ...current, prefs: { ...current.prefs, emailEnabled: value } }))} />
                  </Row>
                </li>
                <li className="border-b border-[var(--cb-line)] py-3.5 last:border-b-0 last:pb-0">
                  <Row title="WhatsApp admin alerts" desc="Send a WhatsApp message to the admin number.">
                    <Switch on={draft.prefs.whatsappEnabled} disabled={!canManageSettings} label="WhatsApp admin alerts" onChange={(value) => setDraft((current) => ({ ...current, prefs: { ...current.prefs, whatsappEnabled: value } }))} />
                  </Row>
                </li>
              </ul>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Admin notification email">
                  <input className={INPUT} type="email" value={draft.prefs.adminEmail ?? ""} disabled={!canManageSettings} onChange={(event) => setDraft((current) => ({ ...current, prefs: { ...current.prefs, adminEmail: event.target.value.trim() || null } }))} />
                </Field>
                <Field label="Admin WhatsApp number">
                  <input className={INPUT} type="tel" value={draft.prefs.adminWhatsApp ?? ""} disabled={!canManageSettings} onChange={(event) => setDraft((current) => ({ ...current, prefs: { ...current.prefs, adminWhatsApp: event.target.value.trim() || null } }))} />
                </Field>
              </div>
            </SetCard>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {dirty && canManageSettings ? (
          <motion.div
            role="region"
            aria-label="Unsaved changes"
            className="cb-float sticky bottom-[96px] z-20 flex items-center gap-2 rounded-full p-1.5 pl-4 lg:bottom-3"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30, transition: { duration: 0.25 } }}
            transition={{ duration: 0.5, ease: CALM }}
          >
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">You have unsaved changes</span>
            <button type="button" className="cb-btn cb-btn-ghost cb-btn-sm" onClick={discard} disabled={busy}>Discard</button>
            <button type="button" className="cb-btn cb-btn-ink cb-btn-sm" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="app-shell cb-legacy" data-theme={theme}>
        <PhoneAlerts />
      </div>
    </div>
  );
}
