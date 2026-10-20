import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { testAgent } from "../../api/agents";
import { fetchChannelsStatus } from "../../api/channels";
import { fetchKnowledgeOverview } from "../../api/knowledge";
import { useAuth } from "../../auth/AuthContext";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { PageHeader } from "../../components/ui/PageHeader";

interface TestMessage {
  role: "user" | "assistant";
  content: string;
}

export function DashboardHome() {
  const { user, workspace } = useAuth();
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<TestMessage[]>([]);
  const [history, setHistory] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [paused, setPaused] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState<
    "connected" | "disconnected" | "error" | "unknown"
  >("unknown");

  async function load() {
    setError("");
    setLoading(true);
    try {
      const knowledge = await fetchKnowledgeOverview();
      setNeedsSetup(knowledge.needsSetup);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load home");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void fetchChannelsStatus()
      .then((status) => setWhatsappStatus(status.whatsapp.status))
      .catch(() => setWhatsappStatus("unknown"));
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || sending) return;

    setInput("");
    setSendError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setSending(true);

    try {
      const result = await testAgent("reception", message, {
        conversationId,
        history,
      });
      setConversationId(result.conversation_id ?? conversationId);
      if (result.escalated) {
        setPaused(true);
        return;
      }
      setPaused(false);
      setHistory((current) => [
        ...current,
        { role: "user", content: message },
        { role: "assistant", content: result.reply },
      ]);
      setMessages((current) => [...current, { role: "assistant", content: result.reply }]);
    } catch (err) {
      const text = err instanceof Error ? err.message.trim() : "";
      setSendError(text || "The assistant could not reply.");
    } finally {
      setSending(false);
    }
  }

  const firstName = user?.name?.split(" ")[0] ?? "there";

  return (
    <div className="page-stack">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={workspace?.name ?? "Your workspace"}
      />

      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <div className="skeleton" style={{ height: 280, borderRadius: 16 }} aria-busy="true" />
      ) : (
        <>
          {needsSetup ? (
            <section className="dash-card" aria-label="Setup">
              <div className="dash-card__header">
                <div>
                  <h2 className="dash-card__title">Tell the assistant about your business</h2>
                  <p className="dash-card__crumb">
                    Name, what you do, hours, one price, and a phone number.
                  </p>
                </div>
              </div>
              <Link to="/app/setup" className="btn-pill">
                Answer five questions
              </Link>
            </section>
          ) : null}

          <section className="dash-card" aria-label="WhatsApp">
            <div className="dash-card__header">
              <div>
                <h2 className="dash-card__title">WhatsApp</h2>
                <p className="dash-card__crumb">
                  {whatsappStatus === "connected"
                    ? "Connected"
                    : whatsappStatus === "error"
                      ? "Needs attention"
                      : whatsappStatus === "disconnected"
                        ? "Not connected"
                        : "Status unavailable"}
                </p>
              </div>
              <Link to="/app/integrations" className="btn-pill btn-pill--outline">
                {whatsappStatus === "connected" ? "Manage" : "Connect"}
              </Link>
            </div>
          </section>

          <section className="dash-card home-test" aria-label="Try the assistant">
            <div className="dash-card__header">
              <div>
                <h2 className="dash-card__title">Try the assistant</h2>
                <p className="dash-card__crumb">Ask a question. The reply is saved in Chats.</p>
              </div>
            </div>

            <div className="agent-test">
              <div className="agent-test__messages" aria-live="polite">
                {messages.length === 0 ? (
                  <p className="empty-panel__hint">
                    Try a question here, or <Link to="/app/knowledge">add what the assistant should know</Link>.
                  </p>
                ) : null}
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`agent-test__bubble agent-test__bubble--${message.role}`}
                  >
                    {message.content}
                  </div>
                ))}
                {sending ? <p className="empty-panel__hint">Thinking…</p> : null}
              </div>

              {paused ? (
                <p className="home-test__paused">
                  The assistant is paused on this chat. Answer from Chats, or turn it back on there.
                </p>
              ) : null}
              {sendError ? <p className="auth-form__error">{sendError}</p> : null}

              <form className="agent-test__form" onSubmit={(event) => void handleSubmit(event)}>
                <label className="sr-only" htmlFor="home-test-message">
                  Message
                </label>
                <input
                  id="home-test-message"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="What are your opening hours?"
                  disabled={sending}
                />
                <button className="btn-pill" type="submit" disabled={sending || !input.trim()}>
                  {sending ? "Sending…" : "Send"}
                </button>
              </form>
            </div>

            {conversationId ? (
              <p className="home-test__link">
                <Link to={`/app/conversations?id=${encodeURIComponent(conversationId)}`}>
                  Open this chat
                </Link>
              </p>
            ) : null}
          </section>
        </>
      )}
    </div>
  );
}
