import { useEffect, useRef, type FormEvent } from "react";
import { CaretLeft } from "@phosphor-icons/react";
import type { Conversation } from "../../data/conversations";
import { useKeyboardInset } from "../../pwa/useKeyboardInset";
import { EmptyState } from "../ui/EmptyState";

interface ConversationDetailProps {
  conversation: Conversation | null;
  canReply: boolean;
  draft: string;
  busy?: boolean;
  onDraftChange: (value: string) => void;
  onSend: (event: FormEvent) => void;
  onBack?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onResolve?: () => void;
}

function speaker(conversation: Conversation, role: Conversation["messages"][number]["role"]): string {
  if (role === "customer") return conversation.customer.name;
  if (role === "staff") return "You";
  if (role === "system") return "Note";
  return "Assistant";
}

export function ConversationDetail({
  conversation,
  canReply,
  draft,
  busy,
  onDraftChange,
  onSend,
  onBack,
  onPause,
  onResume,
  onResolve,
}: ConversationDetailProps) {
  const threadRef = useRef<HTMLDivElement>(null);
  useKeyboardInset(Boolean(onBack) && Boolean(conversation));

  useEffect(() => {
    const node = threadRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [conversation?.id, conversation?.messages.length]);

  if (!conversation) {
    return (
      <div className="conv-detail conv-detail--empty">
        <EmptyState
          title="Select a conversation"
          description="Choose a thread to read it and reply."
        />
      </div>
    );
  }

  const paused = conversation.conversationStatus === "escalated";

  return (
    <section className="conv-detail">
      <header className="conv-detail__header">
        <div>
          {onBack ? (
            <button type="button" className="conv-back" onClick={onBack}>
              <CaretLeft size={18} aria-hidden="true" />
              Chats
            </button>
          ) : null}
          <h2 className="conv-detail__name">{conversation.customer.name}</h2>
        </div>
        {canReply ? (
          <div className="handover">
            <span className={`handover__label ${paused ? "" : "is-active"}`}>Assistant is replying</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={!paused}
              aria-label={paused ? "You're replying" : "Assistant is replying"}
              disabled={busy}
              onClick={() => (paused ? onResume?.() : onPause?.())}
            />
            <span className={`handover__label ${paused ? "is-active" : ""}`}>You're replying</span>
          </div>
        ) : (
          <p className="conv-hold">{paused ? "You're replying" : "Assistant is replying"}</p>
        )}
      </header>

      <div className="conv-thread" ref={threadRef}>
        {conversation.messages.map((message) => (
          <article
            key={message.id}
            className={`conv-message conv-message--${message.role}`}
          >
            <header className="conv-message__meta">
              <span>{speaker(conversation, message.role)}</span>
              {message.deliveryStatus ? (
                <span className={`conv-message__delivery conv-message__delivery--${message.deliveryStatus}`}>
                  {message.deliveryStatus === "sent" ? "Sent" : "Not sent"}
                </span>
              ) : null}
            </header>
            <p className="conv-message__body">{message.content}</p>
            {message.deliveryStatus === "failed" && message.deliveryError ? (
              <p className="conv-message__delivery-error">{message.deliveryError}</p>
            ) : null}
          </article>
        ))}
      </div>

      {canReply ? (
        <form className="conv-reply" onSubmit={onSend}>
          <label className="sr-only" htmlFor="chat-reply">
            Reply
          </label>
          <textarea
            id="chat-reply"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            placeholder="Write a reply"
            rows={onBack ? 2 : 3}
            maxLength={4000}
            disabled={busy}
            required
          />
          <div className="conv-reply__actions">
            <button className="btn-pill" type="submit" disabled={busy || !draft.trim()}>
              {busy ? "Sending…" : "Send"}
            </button>
            {onResolve ? (
              <button className="btn-pill btn-pill--ghost" type="button" onClick={onResolve} disabled={busy}>
                Mark resolved
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </section>
  );
}
