import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  approveProfile,
  fetchProfile,
  listContradictions,
  resolveContradiction,
  saveProfileStep,
  uploadDocument,
  type DocumentProfilePlanResponse,
  type ProfileView,
} from "../../api/onboarding";
import { usePermissions } from "../../auth/usePermissions";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { LoadingState } from "../../components/ui/LoadingState";
import { NavIcon } from "../../components/ui/NavIcon";
import { PageHeader } from "../../components/ui/PageHeader";
import {
  PAYMENT_METHODS,
  PROFILE_TOPICS,
  TONES,
  completeness,
  isProfileTopic,
  summarySections,
  type PaymentMethodId,
  type ProfileSnapshot,
  type ProfileStepValue,
  type ProfileTopic,
  type ToneId,
} from "../../../netlify/functions/_shared/onboarding/profile-interview.ts";

const PROMPTS: Record<ProfileTopic, { title: string; hint: string }> = {
  business: {
    title: "What's the business called, and what do you sell or do?",
    hint: "Example: Ada's Kitchen — jollof, small chops, and weekend cakes.",
  },
  pricing: {
    title: "What are the main products or services, and the price of each?",
    hint: "Prices are in naira. Add as many as you need.",
  },
  hours: {
    title: "Which days are you open, and what are the hours?",
    hint: "Tap the days you open. Closed days stay off.",
  },
  location: {
    title: "Where are you, and do you deliver?",
    hint: "A shop address, the areas you serve, or both.",
  },
  payments: {
    title: "How do customers pay you?",
    hint: "Tap every method you accept.",
  },
  refunds: {
    title: "What's your refund or return policy?",
    hint: "Plain words are enough. Example: No refunds after food is prepared. Unworn items can be returned within 3 days.",
  },
  handover: {
    title: "When should a chat be handed to a person, and who should they reach?",
    hint: "The assistant uses this phone number. It does not message the customer about billing.",
  },
  tone: {
    title: "How should the assistant sound?",
    hint: "You can change this later.",
  },
};

const DAY_CHIPS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

const HOUR_PRESETS = [
  { label: "Weekdays 9–5", days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00" },
  { label: "Mon–Sat 8–6", days: [1, 2, 3, 4, 5, 6], open: "08:00", close: "18:00" },
  { label: "Every day 9–6", days: [0, 1, 2, 3, 4, 5, 6], open: "09:00", close: "18:00" },
];

const HANDOVER_CHIPS = ["Complaints", "Custom orders", "Payment confirmation", "Anything you are unsure about"];

type Mode = "choose" | "upload" | "chat" | "summary";

export function OnboardingPage() {
  const { canManageKnowledge } = usePermissions();
  const [params] = useSearchParams();
  const [view, setView] = useState<ProfileView | null>(null);
  const [mode, setMode] = useState<Mode>("choose");
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [approvedName, setApprovedName] = useState("");
  const [queue, setQueue] = useState<ProfileTopic[] | null>(null);
  const [documentNote, setDocumentNote] = useState("");

  useEffect(() => {
    let active = true;
    void fetchProfile()
      .then((next) => {
        if (!active) return;
        setView(next);
        const step = params.get("step");
        if (step && isProfileTopic(step)) {
          setQueue(null);
          setDocumentNote("");
          setMode("chat");
          setIndex(PROFILE_TOPICS.indexOf(step));
        } else if (next.completeness.score > 0 || next.snapshot.approvedAt) {
          setMode("summary");
        } else {
          setMode("choose");
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load your profile");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params]);

  function updateSnapshot(snapshot: ProfileSnapshot) {
    setView((current) => (current ? { ...current, snapshot } : current));
  }

  const topics = queue ?? PROFILE_TOPICS;

  function advance() {
    if (index >= topics.length - 1) setMode("summary");
    else setIndex((current) => current + 1);
  }

  function applyPlan(plan: DocumentProfilePlanResponse) {
    if (plan.engine === "unavailable") {
      setQueue(null);
      setDocumentNote("We couldn't read that document automatically. Answer the questions — nothing was filled in for you.");
      setIndex(0);
      setMode("chat");
      return;
    }
    setView((current) => ({
      snapshot: plan.snapshot,
      completeness: completeness(plan.snapshot),
      reminder: current?.reminder ?? null,
    }));
    if (plan.topics.length === 0) {
      setQueue(null);
      setDocumentNote("Check this against your document, then approve.");
      setMode("summary");
      return;
    }
    setQueue(plan.topics);
    setDocumentNote("These answers are filled in from your document. Change anything that looks wrong.");
    setIndex(0);
    setMode("chat");
  }

  async function commitStep(value: ProfileStepValue) {
    if (!canManageKnowledge) return;
    setBusy(true);
    setError("");
    try {
      const next = await saveProfileStep(value);
      setView(next);
      advance();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that answer");
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    advance();
  }

  async function approve() {
    if (!view || !canManageKnowledge) return;
    setBusy(true);
    setError("");
    try {
      const next = await approveProfile(view.snapshot);
      setView(next);
      setEditing(false);
      setApprovedName(next.workspaceName || view.snapshot.businessName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve the profile");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page-stack">
        <PageHeader title="Setup" description="Teach the assistant about your business." />
        <LoadingState label="Loading your profile…" />
      </div>
    );
  }

  return (
    <div className="page-stack profile-flow">
      <PageHeader
        title="Setup"
        description="This is what the assistant is allowed to tell customers."
      />
      {error ? <ErrorBanner message={error} /> : null}
      {!canManageKnowledge ? (
        <p className="settings-form__hint">Only an owner or admin can change the business profile.</p>
      ) : null}

      {mode === "choose" ? (
        <ChooseScreen
          onQuestions={() => {
            setQueue(null);
            setDocumentNote("");
            setIndex(0);
            setMode("chat");
          }}
          onUpload={() => setMode("upload")}
          disabled={!canManageKnowledge}
        />
      ) : null}

      {mode === "upload" ? (
        <UploadScreen
          disabled={!canManageKnowledge || busy}
          onBack={() => setMode("choose")}
          onQuestions={() => {
            setQueue(null);
            setDocumentNote("");
            setIndex(0);
            setMode("chat");
          }}
          onProcessed={applyPlan}
        />
      ) : null}

      {mode === "chat" && view ? (
        <ChatStep
          snapshot={view.snapshot}
          topics={topics}
          index={index}
          note={documentNote}
          busy={busy}
          disabled={!canManageKnowledge}
          onBack={() => {
            if (index === 0) setMode("choose");
            else setIndex((current) => current - 1);
          }}
          onSkip={skip}
          onContinue={(value) => void commitStep(value)}
        />
      ) : null}

      {mode === "summary" && view ? (
        <SummaryScreen
          view={view}
          editing={editing}
          busy={busy}
          approvedName={approvedName}
          canEdit={canManageKnowledge}
          onEdit={() => setEditing(true)}
          onChange={updateSnapshot}
          onApprove={() => void approve()}
          note={documentNote}
          onQuestions={() => {
            setQueue(null);
            setDocumentNote("");
            setIndex(0);
            setMode("chat");
          }}
          onUpload={() => setMode("upload")}
        />
      ) : null}
    </div>
  );
}

function ChooseScreen({
  onQuestions,
  onUpload,
  disabled,
}: {
  onQuestions: () => void;
  onUpload: () => void;
  disabled: boolean;
}) {
  return (
    <div className="profile-choice">
      <button type="button" className="profile-choice__card profile-choice__card--primary" onClick={onUpload} disabled={disabled}>
        <span className="profile-badge">Recommended</span>
        <NavIcon name="upload" size={28} />
        <span>Upload your business document</span>
        <small>Fastest and most accurate — upload your business plan, menu, price list or company profile</small>
      </button>
      <button type="button" className="profile-choice__card profile-choice__card--secondary" onClick={onQuestions} disabled={disabled}>
        <NavIcon name="chat-circle" size={28} />
        <span>Answer a few quick questions</span>
        <small>About 8 taps. Skip any you don't know.</small>
      </button>
    </div>
  );
}

function UploadScreen({
  disabled,
  onBack,
  onQuestions,
  onProcessed,
}: {
  disabled: boolean;
  onBack: () => void;
  onQuestions: () => void;
  onProcessed: (plan: DocumentProfilePlanResponse) => void;
}) {
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);

  async function onFile(file: File | null) {
    if (!file) return;
    setUploading(true);
    setMessage("");
    try {
      const result = await uploadDocument(file);
      onProcessed(result.profilePlan);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="profile-card">
      <h2>Upload your business document</h2>
      <p>A business plan, menu, price list, or company profile. PDF, DOCX, or TXT, up to 8 MB.</p>
      <label className="profile-upload">
        <NavIcon name="upload" size={22} />
        <span>{uploading ? "Reading…" : "Choose a file"}</span>
        <input
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,text/plain"
          disabled={disabled || uploading}
          onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
        />
      </label>
      {message ? <p>{message}</p> : null}
      <div className="profile-actions">
        <button type="button" className="btn-pill btn-pill--outline" onClick={onQuestions} disabled={uploading}>
          Answer questions instead
        </button>
        <button type="button" className="btn-pill btn-pill--ghost" onClick={onBack} disabled={uploading}>
          Back
        </button>
      </div>
    </section>
  );
}

function ChatStep({
  snapshot,
  topics,
  index,
  note,
  busy,
  disabled,
  onBack,
  onSkip,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  topics: readonly ProfileTopic[];
  index: number;
  note: string;
  busy: boolean;
  disabled: boolean;
  onBack: () => void;
  onSkip: () => void;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const topic = topics[index] ?? "business";
  const prompt = PROMPTS[topic];
  const total = Math.max(topics.length, 1);
  const progress = Math.round(((index + 1) / total) * 100);

  return (
    <section className="profile-card" aria-labelledby="profile-question">
      <div
        className="profile-progress"
        role="progressbar"
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-label={`Question ${index + 1} of ${total}`}
      >
        <span>
          Question {index + 1} of {total}
        </span>
        <div className="profile-progress__track">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <h2 id="profile-question">{prompt.title}</h2>
      <p className="profile-hint">{prompt.hint}</p>
      {note ? <p className="profile-hint">{note}</p> : null}
      <StepFields key={topic} topic={topic} snapshot={snapshot} disabled={disabled || busy} onContinue={onContinue} />
      <div className="profile-actions">
        <button type="button" className="btn-pill btn-pill--outline" onClick={onSkip} disabled={busy}>
          Skip
        </button>
        <button type="button" className="btn-pill btn-pill--ghost" onClick={onBack} disabled={busy}>
          Back
        </button>
      </div>
    </section>
  );
}

function StepFields({
  topic,
  snapshot,
  disabled,
  onContinue,
}: {
  topic: ProfileTopic;
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  if (topic === "business") return <BusinessFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "pricing") return <PricingFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "hours") return <HoursFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "location") return <LocationFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "payments") return <PaymentFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "refunds") return <RefundFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  if (topic === "handover") return <HandoverFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
  return <ToneFields snapshot={snapshot} disabled={disabled} onContinue={onContinue} />;
}

function BusinessFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [businessName, setBusinessName] = useState(snapshot.businessName);
  const [description, setDescription] = useState(snapshot.description);
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "business", businessName, description });
      }}
    >
      <label className="kb-field">
        Business name
        <input value={businessName} onChange={(event) => setBusinessName(event.target.value)} disabled={disabled} autoComplete="organization" />
      </label>
      <label className="kb-field">
        What you sell or do
        <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} disabled={disabled} />
      </label>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function PricingFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [items, setItems] = useState(
    snapshot.prices.length > 0
      ? snapshot.prices.map((item) => ({ name: item.name, price: String(item.price) }))
      : [{ name: "", price: "" }],
  );
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "pricing", items });
      }}
    >
      {items.map((item, row) => (
        <div className="profile-pair" key={row}>
          <label className="kb-field">
            Name
            <input
              value={item.name}
              disabled={disabled}
              onChange={(event) =>
                setItems((current) => current.map((entry, index) => (index === row ? { ...entry, name: event.target.value } : entry)))
              }
            />
          </label>
          <label className="kb-field">
            Price (₦)
            <input
              inputMode="decimal"
              value={item.price}
              disabled={disabled}
              onChange={(event) =>
                setItems((current) => current.map((entry, index) => (index === row ? { ...entry, price: event.target.value } : entry)))
              }
            />
          </label>
        </div>
      ))}
      <button
        type="button"
        className="btn-pill btn-pill--outline"
        disabled={disabled}
        onClick={() => setItems((current) => [...current, { name: "", price: "" }])}
      >
        Add another
      </button>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function HoursFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const openNow = snapshot.hours.filter((day) => !day.isClosed);
  const [openDays, setOpenDays] = useState<number[]>(openNow.map((day) => day.dayOfWeek));
  const [openTime, setOpenTime] = useState(openNow[0]?.openTime ?? "09:00");
  const [closeTime, setCloseTime] = useState(openNow[0]?.closeTime ?? "18:00");

  function toggle(day: number) {
    setOpenDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));
  }

  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "hours", openDays, openTime, closeTime });
      }}
    >
      <div className="profile-chips" role="group" aria-label="Opening days">
        {DAY_CHIPS.map((day) => (
          <button
            key={day.day}
            type="button"
            className={`profile-chip ${openDays.includes(day.day) ? "is-on" : ""}`}
            aria-pressed={openDays.includes(day.day)}
            disabled={disabled}
            onClick={() => toggle(day.day)}
          >
            {day.label}
          </button>
        ))}
      </div>
      <div className="profile-chips">
        {HOUR_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="profile-chip"
            disabled={disabled}
            onClick={() => {
              setOpenDays(preset.days);
              setOpenTime(preset.open);
              setCloseTime(preset.close);
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="profile-pair">
        <label className="kb-field">
          Opens
          <input type="time" value={openTime} disabled={disabled} onChange={(event) => setOpenTime(event.target.value)} />
        </label>
        <label className="kb-field">
          Closes
          <input type="time" value={closeTime} disabled={disabled} onChange={(event) => setCloseTime(event.target.value)} />
        </label>
      </div>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function LocationFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [location, setLocation] = useState(snapshot.location);
  const [areasServed, setAreasServed] = useState(snapshot.areasServed);
  const [delivery, setDelivery] = useState<"yes" | "no" | "">(
    snapshot.offersDelivery == null ? "" : snapshot.offersDelivery ? "yes" : "no",
  );
  const [deliveryFee, setDeliveryFee] = useState(snapshot.deliveryFee == null ? "" : String(snapshot.deliveryFee));
  const [deliveryAreas, setDeliveryAreas] = useState(snapshot.deliveryAreas);
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "location", location, areasServed, delivery, deliveryFee, deliveryAreas });
      }}
    >
      <label className="kb-field">
        Location
        <input value={location} disabled={disabled} onChange={(event) => setLocation(event.target.value)} placeholder="Lekki Phase 1, Lagos" />
      </label>
      <label className="kb-field">
        Areas served
        <input value={areasServed} disabled={disabled} onChange={(event) => setAreasServed(event.target.value)} placeholder="Lekki, VI, Ikoyi" />
      </label>
      <div className="profile-chips" role="group" aria-label="Delivery">
        {(["yes", "no"] as const).map((choice) => (
          <button
            key={choice}
            type="button"
            className={`profile-chip ${delivery === choice ? "is-on" : ""}`}
            aria-pressed={delivery === choice}
            disabled={disabled}
            onClick={() => setDelivery(choice)}
          >
            {choice === "yes" ? "We deliver" : "No delivery"}
          </button>
        ))}
      </div>
      {delivery === "yes" ? (
        <div className="profile-pair">
          <label className="kb-field">
            Delivery fee (₦)
            <input inputMode="decimal" value={deliveryFee} disabled={disabled} onChange={(event) => setDeliveryFee(event.target.value)} placeholder="1500 or free" />
          </label>
          <label className="kb-field">
            Delivery areas
            <input value={deliveryAreas} disabled={disabled} onChange={(event) => setDeliveryAreas(event.target.value)} />
          </label>
        </div>
      ) : null}
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function PaymentFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [methods, setMethods] = useState<PaymentMethodId[]>(snapshot.paymentMethods);
  function toggle(id: PaymentMethodId) {
    setMethods((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "payments", methods });
      }}
    >
      <div className="profile-chips" role="group" aria-label="Payment methods">
        {PAYMENT_METHODS.map((method) => (
          <button
            key={method.id}
            type="button"
            className={`profile-chip ${methods.includes(method.id) ? "is-on" : ""}`}
            aria-pressed={methods.includes(method.id)}
            disabled={disabled}
            onClick={() => toggle(method.id)}
          >
            {method.label}
          </button>
        ))}
      </div>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function RefundFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [policy, setPolicy] = useState(snapshot.refundPolicy);
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "refunds", policy });
      }}
    >
      <label className="kb-field">
        Refund or return policy
        <textarea rows={4} value={policy} disabled={disabled} onChange={(event) => setPolicy(event.target.value)} />
      </label>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function HandoverFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [when, setWhen] = useState(snapshot.handoverWhen);
  const [name, setName] = useState(snapshot.handoverName);
  const [phone, setPhone] = useState(snapshot.handoverPhone);
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "handover", when, name, phone });
      }}
    >
      <div className="profile-chips">
        {HANDOVER_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            className="profile-chip"
            disabled={disabled}
            onClick={() => setWhen((current) => (current.includes(chip) ? current : `${current}${current ? ". " : ""}${chip}`))}
          >
            {chip}
          </button>
        ))}
      </div>
      <label className="kb-field">
        When to hand over
        <textarea rows={3} value={when} disabled={disabled} onChange={(event) => setWhen(event.target.value)} />
      </label>
      <div className="profile-pair">
        <label className="kb-field">
          Your name
          <input value={name} disabled={disabled} onChange={(event) => setName(event.target.value)} autoComplete="name" />
        </label>
        <label className="kb-field">
          Phone or WhatsApp
          <input value={phone} disabled={disabled} inputMode="tel" autoComplete="tel" onChange={(event) => setPhone(event.target.value)} />
        </label>
      </div>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Continue
      </button>
    </form>
  );
}

function ToneFields({
  snapshot,
  disabled,
  onContinue,
}: {
  snapshot: ProfileSnapshot;
  disabled: boolean;
  onContinue: (value: ProfileStepValue) => void;
}) {
  const [tone, setTone] = useState<ToneId | "">(snapshot.tone);
  return (
    <form
      className="profile-fields"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue({ step: "tone", tone });
      }}
    >
      <div className="profile-chips" role="group" aria-label="Tone">
        {TONES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={`profile-chip profile-chip--large ${tone === choice.id ? "is-on" : ""}`}
            aria-pressed={tone === choice.id}
            disabled={disabled}
            onClick={() => setTone(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </div>
      <button className="btn-pill" type="submit" disabled={disabled}>
        Review profile
      </button>
    </form>
  );
}

function SummaryScreen({
  view,
  editing,
  busy,
  approvedName,
  canEdit,
  onEdit,
  onChange,
  onApprove,
  note,
  onQuestions,
  onUpload,
}: {
  view: ProfileView;
  editing: boolean;
  busy: boolean;
  approvedName: string;
  canEdit: boolean;
  onEdit: () => void;
  onChange: (snapshot: ProfileSnapshot) => void;
  onApprove: () => void;
  note: string;
  onQuestions: () => void;
  onUpload: () => void;
}) {
  const sections = summarySections(view.snapshot);
  const snapshot = view.snapshot;
  return (
    <section className="profile-card">
      <header className="profile-summary__head">
        <div>
          <p className="profile-score">{view.completeness.score}% complete</p>
          <h2>Business profile</h2>
        </div>
        {canEdit && !editing ? (
          <button type="button" className="btn-pill btn-pill--outline" onClick={onEdit}>
            Edit
          </button>
        ) : null}
      </header>
      {approvedName ? <p className="profile-hint">{approvedName} is saved. The assistant can use it.</p> : null}
      {!approvedName && note ? <p className="profile-hint">{note}</p> : null}
      <ol className="profile-summary">
        {sections.map((section) => (
          <li key={section.id} className={section.filled ? "is-filled" : ""}>
            <h3>{section.title}</h3>
            {editing ? (
              <SummaryEditor topic={section.id} snapshot={snapshot} onChange={onChange} />
            ) : (
              section.lines.map((line) => <p key={line}>{line}</p>)
            )}
          </li>
        ))}
      </ol>
      <ContradictionNote />
      <div className="profile-actions">
        <button type="button" className="btn-pill" disabled={!canEdit || busy} onClick={onApprove}>
          {busy ? "Saving…" : "Approve profile"}
        </button>
        <button type="button" className="btn-pill btn-pill--outline" onClick={onQuestions}>
          Answer again
        </button>
        <button type="button" className="btn-pill btn-pill--ghost" onClick={onUpload}>
          Upload a document
        </button>
        <Link to="/app" className="btn-pill btn-pill--ghost">
          Back to Home
        </Link>
      </div>
    </section>
  );
}

function SummaryEditor({
  topic,
  snapshot,
  onChange,
}: {
  topic: ProfileTopic;
  snapshot: ProfileSnapshot;
  onChange: (snapshot: ProfileSnapshot) => void;
}) {
  function patch(partial: Partial<ProfileSnapshot>) {
    onChange({ ...snapshot, ...partial });
  }
  if (topic === "business") {
    return (
      <div className="profile-fields">
        <input value={snapshot.businessName} onChange={(event) => patch({ businessName: event.target.value })} aria-label="Business name" />
        <textarea rows={3} value={snapshot.description} onChange={(event) => patch({ description: event.target.value })} aria-label="What you sell" />
      </div>
    );
  }
  if (topic === "pricing") {
    const rows = snapshot.prices.length > 0 ? snapshot.prices : [{ name: "", price: 0, currency: "NGN", description: "" }];
    return (
      <div className="profile-fields">
        {rows.map((item, index) => (
          <div className="profile-pair" key={index}>
            <input
              value={item.name}
              aria-label={`Item ${index + 1} name`}
              onChange={(event) =>
                patch({
                  prices: rows.map((row, rowIndex) => (rowIndex === index ? { ...row, name: event.target.value } : row)),
                })
              }
            />
            <input
              inputMode="decimal"
              value={String(item.price)}
              aria-label={`Item ${index + 1} price`}
              onChange={(event) =>
                patch({
                  prices: rows.map((row, rowIndex) =>
                    rowIndex === index ? { ...row, price: Number(event.target.value) || 0, currency: "NGN" } : row,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
    );
  }
  if (topic === "refunds") {
    return (
      <textarea rows={4} value={snapshot.refundPolicy} aria-label="Refund policy" onChange={(event) => patch({ refundPolicy: event.target.value })} />
    );
  }
  if (topic === "handover") {
    return (
      <div className="profile-fields">
        <textarea rows={3} value={snapshot.handoverWhen} aria-label="When to hand over" onChange={(event) => patch({ handoverWhen: event.target.value })} />
        <input value={snapshot.handoverName} aria-label="Handover name" onChange={(event) => patch({ handoverName: event.target.value })} />
        <input value={snapshot.handoverPhone} aria-label="Handover phone" inputMode="tel" onChange={(event) => patch({ handoverPhone: event.target.value })} />
      </div>
    );
  }
  if (topic === "location") {
    return (
      <div className="profile-fields">
        <input value={snapshot.location} aria-label="Location" onChange={(event) => patch({ location: event.target.value })} />
        <input value={snapshot.areasServed} aria-label="Areas served" onChange={(event) => patch({ areasServed: event.target.value })} />
      </div>
    );
  }
  if (topic === "payments") {
    return <p>{snapshot.paymentMethods.join(", ") || "Use Answer again to pick payment methods."}</p>;
  }
  if (topic === "tone") {
    return (
      <div className="profile-chips">
        {TONES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={`profile-chip ${snapshot.tone === choice.id ? "is-on" : ""}`}
            aria-pressed={snapshot.tone === choice.id}
            onClick={() => patch({ tone: choice.id })}
          >
            {choice.label}
          </button>
        ))}
      </div>
    );
  }
  return <p>{summarySections(snapshot).find((section) => section.id === "hours")?.lines.join(" · ")}</p>;
}

function ContradictionNote() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    void listContradictions()
      .then((result) => setCount(result.chunks.length))
      .catch(() => setCount(0));
  }, []);
  if (count === 0) return null;
  return (
    <p className="profile-hint">
      {count} document {count === 1 ? "section needs" : "sections need"} a look before the assistant uses {count === 1 ? "it" : "them"}.{" "}
      <ContradictionActions onResolved={() => setCount(0)} />
    </p>
  );
}

function ContradictionActions({ onResolved }: { onResolved: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn-pill btn-pill--ghost"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void listContradictions()
          .then(async (result) => {
            for (const chunk of result.chunks) {
              await resolveContradiction(chunk.id, "confirm");
            }
            onResolved();
          })
          .finally(() => setBusy(false));
      }}
    >
      {busy ? "Saving…" : "Keep the document text"}
    </button>
  );
}
