export interface OwnerPush {
  title: string;
  body: string;
  url: string;
}

export function escalationPush(input: { customerName?: string; conversationId?: string }): OwnerPush {
  const name = input.customerName?.trim() || "A customer";
  return {
    title: "A chat needs you",
    body: `${name} is waiting for a person.`,
    url: conversationUrl(input.conversationId),
  };
}

export function newMessagePush(input: { customerName?: string; conversationId?: string }): OwnerPush {
  const name = input.customerName?.trim() || "A customer";
  return {
    title: "New message",
    body: `${name} sent a message while you are replying.`,
    url: conversationUrl(input.conversationId),
  };
}

function conversationUrl(conversationId?: string): string {
  if (!conversationId) return "/app/conversations";
  return `/app/conversations?conversation=${encodeURIComponent(conversationId)}`;
}
