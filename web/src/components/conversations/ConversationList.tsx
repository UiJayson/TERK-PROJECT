import type { Conversation } from "../../data/conversations";

interface ConversationListProps {
  conversations: Conversation[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
}: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <div className="conv-list-empty">
        <p>No conversations yet.</p>
      </div>
    );
  }

  return (
    <ul className="conv-list">
      {conversations.map((conversation) => (
        <li key={conversation.id}>
          <button
            type="button"
            className={`conv-list-item ${selectedId === conversation.id ? "is-selected" : ""}`}
            onClick={() => onSelect(conversation.id)}
          >
            <span className="conv-list-item__top">
              <span className="conv-list-item__name">{conversation.customer.name}</span>
              {conversation.conversationStatus === "escalated" ? (
                <span className="conv-waiting">Waiting</span>
              ) : null}
            </span>
            <p className="conv-list-item__preview">{conversation.preview}</p>
          </button>
        </li>
      ))}
    </ul>
  );
}
