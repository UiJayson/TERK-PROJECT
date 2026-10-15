import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { saveSetupAnswers } from "../../api/knowledge";
import { useAuth } from "../../auth/AuthContext";
import { usePermissions } from "../../auth/usePermissions";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { PageHeader } from "../../components/ui/PageHeader";

export function SetupPage() {
  const { workspace, refresh } = useAuth();
  const { canManageKnowledge } = usePermissions();
  const [businessName, setBusinessName] = useState(workspace?.name ?? "");
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("");
  const [price, setPrice] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedName, setSavedName] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canManageKnowledge) return;
    setBusy(true);
    setError("");
    try {
      const saved = await saveSetupAnswers({
        businessName,
        description,
        hours,
        price,
        contact,
      });
      if (saved.renamed) await refresh();
      setSavedName(saved.workspaceName || businessName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save these facts");
    } finally {
      setBusy(false);
    }
  }

  if (savedName) {
    return (
      <div className="page-stack">
        <PageHeader
          title="The assistant can use this"
          description={`${savedName} is saved. Ask it about your hours from My Agents.`}
        />
        <section className="card setup-form">
          <p className="setup-form__done">
            {businessName.trim()} · {hours.trim()} · {price.trim()} · {contact.trim()}
          </p>
          <div className="setup-form__actions">
            <Link to="/app/agents" className="btn-pill">
              Try the assistant
            </Link>
            <Link to="/app" className="btn-pill btn-pill--outline">
              Back to Home
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Set up your assistant"
        description="Five facts it can use when it replies. This does not connect WhatsApp."
      />
      {error ? <ErrorBanner message={error} /> : null}
      <form className="card setup-form" onSubmit={(event) => void handleSubmit(event)}>
        {canManageKnowledge ? null : (
          <p className="settings-form__hint">Only an owner or admin can save these facts.</p>
        )}
        <label className="kb-field">
          Business name
          <input
            value={businessName}
            onChange={(event) => setBusinessName(event.target.value)}
            required
            maxLength={200}
            disabled={!canManageKnowledge || busy}
            autoComplete="organization"
          />
        </label>
        <label className="kb-field">
          What you do
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            maxLength={2000}
            rows={3}
            disabled={!canManageKnowledge || busy}
          />
        </label>
        <label className="kb-field">
          Hours
          <input
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            required
            maxLength={500}
            placeholder="Tuesday to Saturday, 10:00 to 18:00"
            disabled={!canManageKnowledge || busy}
          />
        </label>
        <label className="kb-field">
          One price
          <input
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
            maxLength={200}
            placeholder="Haircut, 25"
            disabled={!canManageKnowledge || busy}
          />
        </label>
        <label className="kb-field">
          Phone or WhatsApp number
          <input
            value={contact}
            onChange={(event) => setContact(event.target.value)}
            required
            maxLength={80}
            inputMode="tel"
            autoComplete="tel"
            disabled={!canManageKnowledge || busy}
          />
        </label>
        <div className="setup-form__actions">
          <button className="btn-pill" type="submit" disabled={!canManageKnowledge || busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          <Link to="/app" className="btn-pill btn-pill--outline">
            Back to Home
          </Link>
        </div>
      </form>
    </div>
  );
}
