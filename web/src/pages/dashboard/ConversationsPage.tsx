import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { usePermissions } from "../../auth/usePermissions";
import {
  fetchConversationsPage,
  notifyWaitingChatsChanged,
  pauseAssistant,
  replyToConversation,
  resolveConversation,
  resumeAssistant,
  type RuntimeConversation,
} from "../../api/runtime";
import { ConversationDetail } from "../../components/conversations/ConversationDetail";
import { ProfileReminderBanner } from "../../components/profile/ProfileReminder";
import { ConversationList } from "../../components/conversations/ConversationList";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import type { Conversation } from "../../data/conversations";

const PHONE_CHAT = "(max-width: 900px)";

function phoneChat(): boolean {
  return window.matchMedia(PHONE_CHAT).matches;
}

function toConversation(item: RuntimeConversation): Conversation {
  return {
    id: item.id,
    customer: item.customer,
    channel: item.channel,
    agentUsed: item.agentUsed,
    conversationStatus: item.conversationStatus,
    leadStatus: item.leadStatus,
    sentiment: item.sentiment,
    updatedAt: item.updatedAt,
    preview: item.preview,
    unread: item.unread,
    messages: item.messages,
  };
}

export function ConversationsPage() {
  const { canWriteConversations } = usePermissions();
  const [searchParams] = useSearchParams();
  const requestedId = searchParams.get("conversation") ?? searchParams.get("id");
  const [items, setItems] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [narrow, setNarrow] = useState(phoneChat);

  const load = useCallback(async () => {
    setError("");
    try {
      const page = await fetchConversationsPage({ limit: 50 });
      const mapped = page.items.map(toConversation);
      setItems(mapped);
      setSelectedId((current) => {
        if (requestedId && mapped.some((item) => item.id === requestedId)) return requestedId;
        if (current && mapped.some((item) => item.id === current)) return current;
        if (phoneChat()) return null;
        return mapped[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chats");
    } finally {
      setLoading(false);
    }
  }, [requestedId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (requestedId) setSelectedId(requestedId);
  }, [requestedId]);

  useEffect(() => {
    const query = window.matchMedia(PHONE_CHAT);
    const onChange = () => setNarrow(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!narrow && !selectedId && items.length > 0) {
      setSelectedId(items[0]?.id ?? null);
    }
  }, [narrow, selectedId, items]);

  const selected = items.find((conversation) => conversation.id === selectedId) ?? null;

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!selected || !canWriteConversations) return;
    const message = draft.trim();
    if (!message) return;
    setBusy(true);
    setError("");
    try {
      await replyToConversation(selected.id, message);
      setDraft("");
      notifyWaitingChatsChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reply");
    } finally {
      setBusy(false);
    }
  }

  async function handlePause() {
    if (!selected || !canWriteConversations) return;
    setBusy(true);
    setError("");
    try {
      await pauseAssistant(selected.id);
      notifyWaitingChatsChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not take over this chat");
    } finally {
      setBusy(false);
    }
  }

  async function handleResume() {
    if (!selected || !canWriteConversations) return;
    setBusy(true);
    setError("");
    try {
      await resumeAssistant(selected.id);
      notifyWaitingChatsChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not turn the assistant back on");
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve() {
    if (!selected || !canWriteConversations) return;
    setBusy(true);
    setError("");
    try {
      await resolveConversation(selected.id);
      notifyWaitingChatsChanged();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve conversation");
    } finally {
      setBusy(false);
    }
  }

  const threadOpen = narrow && Boolean(selected);
  const picking = narrow && !selected;

  return (
    <div className={`page-stack conv-page${threadOpen ? " conv-page--thread" : ""}${picking ? " conv-page--picking" : ""}`}>
      <PageHeader
        title="Chats"
        description="Read a thread and answer as yourself."
      />

      <ProfileReminderBanner />
      {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

      {loading ? (
        <LoadingState label="Loading chats…" />
      ) : items.length === 0 ? (
        <EmptyState title="Try the assistant on Home." />
      ) : (
        <div className="conv-layout">
          <aside className="conv-layout__list" aria-label="Chats">
            <ConversationList
              conversations={items}
              selectedId={selected?.id ?? null}
              onSelect={setSelectedId}
            />
          </aside>
          <div className="conv-layout__detail">
            <ConversationDetail
              conversation={selected}
              canReply={canWriteConversations}
              draft={draft}
              busy={busy}
              onDraftChange={setDraft}
              onSend={(event) => void handleSend(event)}
              onBack={narrow ? () => setSelectedId(null) : undefined}
              onPause={canWriteConversations ? () => void handlePause() : undefined}
              onResume={canWriteConversations ? () => void handleResume() : undefined}
              onResolve={canWriteConversations ? () => void handleResolve() : undefined}
            />
          </div>
        </div>
      )}
    </div>
  );
}
