import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import {
  fetchAnalyticsSummary,
  fetchConversationsPage,
  notifyWaitingChatsChanged,
  pauseAssistant,
  replyToConversation,
  resolveConversation,
  resumeAssistant,
  type RuntimeConversation,
} from "../api/runtime";
import { usePermissions } from "../auth/usePermissions";
import { ConversationDetail } from "../components/conversations/ConversationDetail";
import type { Conversation } from "../data/conversations";
import { Avatar, Count, Segmented, useMedia } from "./primitives";
import { channelLabel, hueOf, relativeFromIso } from "./derive";
import { ChatSheet } from "./ChatSheet";
import { ChatsSkeleton } from "./skeletons";
import { useCorbelToast } from "./toast";

type ChatTab = "all" | "escalated" | "open" | "resolved";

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

function statusLabel(status: RuntimeConversation["conversationStatus"]): string {
  if (status === "escalated") return "Waiting on you";
  if (status === "resolved") return "Resolved";
  return "Open";
}

function statusColor(status: RuntimeConversation["conversationStatus"]): string {
  if (status === "escalated") return "var(--cb-coral)";
  if (status === "resolved") return "var(--cb-up)";
  return "var(--cb-primary)";
}

export function ChatsView() {
  const { canWriteConversations } = usePermissions();
  const toast = useCorbelToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = searchParams.get("conversation") ?? searchParams.get("id");
  const [items, setItems] = useState<RuntimeConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<ChatTab>("all");
  const [channel, setChannel] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(requestedId);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [avgResponse, setAvgResponse] = useState<number | null>(null);
  const phone = useMedia("(max-width: 900px)");

  const load = useCallback(async () => {
    setError("");
    try {
      const [page, summary] = await Promise.all([
        fetchConversationsPage({ limit: 100 }),
        fetchAnalyticsSummary().catch(() => null),
      ]);
      setItems(page.items);
      setAvgResponse(summary ? summary.averageResponseTimeSeconds : null);
      setSelectedId((current) => {
        if (requestedId && page.items.some((item) => item.id === requestedId)) return requestedId;
        if (current && page.items.some((item) => item.id === current)) return current;
        return null;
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

  const channels = useMemo(() => [...new Set(items.map((item) => item.channel))], [items]);
  const counts = useMemo(() => {
    const next: Partial<Record<ChatTab, number>> = { all: items.length };
    next.escalated = items.filter((item) => item.conversationStatus === "escalated").length;
    next.open = items.filter((item) => (item.conversationStatus ?? "open") === "open").length;
    next.resolved = items.filter((item) => item.conversationStatus === "resolved").length;
    return next;
  }, [items]);

  const shown = items.filter((item) => {
    const status = item.conversationStatus ?? "open";
    if (tab !== "all" && status !== tab) return false;
    if (channel !== "all" && item.channel !== channel) return false;
    const hay = `${item.customer.name} ${item.customer.phone ?? ""} ${item.preview}`.toLowerCase();
    return !query.trim() || hay.includes(query.trim().toLowerCase());
  });

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekCount = items.filter((item) => new Date(item.createdAt).getTime() >= weekAgo).length;

  function openChat(id: string) {
    setSelectedId(id);
    setSearchParams({ conversation: id });
    if (phone) window.scrollTo({ top: 0 });
  }

  function closeChat() {
    setSelectedId(null);
    setSearchParams({});
  }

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
      toast("Reply sent");
    } catch (err) {
      const messageText = err instanceof Error ? err.message : "Could not send reply";
      setError(messageText);
      toast(messageText);
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<void>, fallback: string, done: string) {
    if (!selected || !canWriteConversations) return;
    setBusy(true);
    setError("");
    try {
      await action();
      notifyWaitingChatsChanged();
      await load();
      toast(done);
    } catch (err) {
      const messageText = err instanceof Error ? err.message : fallback;
      setError(messageText);
      toast(messageText);
    } finally {
      setBusy(false);
    }
  }

  const stats = [
    { label: "Waiting on you", value: counts.escalated ?? 0, meta: "Handed to a person" },
    { label: "Open chats", value: counts.open ?? 0, meta: "Still with the assistant" },
    { label: "Chats, last 7 days", value: weekCount, meta: "Started in the last week" },
    { label: "Avg. response", value: avgResponse ?? 0, meta: avgResponse === null ? "Not available" : "Seconds, workspace average" },
  ];

  const detail = (
    <ConversationDetail
      conversation={selected ? toConversation(selected) : null}
      canReply={canWriteConversations}
      draft={draft}
      busy={busy}
      onDraftChange={setDraft}
      onSend={(event) => void handleSend(event)}
      onBack={phone ? closeChat : undefined}
      onPause={canWriteConversations && selected ? () => void run(() => pauseAssistant(selected.id), "Could not take over this chat", "You are replying") : undefined}
      onResume={canWriteConversations && selected ? () => void run(() => resumeAssistant(selected.id), "Could not turn the assistant back on", "Assistant is replying") : undefined}
      onResolve={canWriteConversations && selected ? () => void run(() => resolveConversation(selected.id), "Could not resolve conversation", "Chat resolved") : undefined}
    />
  );

  if (phone && selected) {
    return (
      <div className="cb-chat cb-pane flex h-[calc(100dvh-228px-env(safe-area-inset-bottom))] flex-col overflow-hidden">
        {error ? <p className="px-4 pt-3 text-[13px] text-[var(--cb-down)]">{error}</p> : null}
        {detail}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <p className="text-[13px] text-[var(--cb-down)]">{error}</p> : null}
      {loading ? <ChatsSkeleton /> : null}
      {!loading && items.length === 0 ? (
        <div className="cb-empty">
          <b>No chats yet</b>
          <span>Try the assistant on Home.</span>
        </div>
      ) : null}
      {!loading && items.length > 0 ? (
        <>
          <section aria-label="Chat figures" className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
            {stats.map((stat, i) => (
              <motion.div
                key={stat.label}
                className={`${i === 0 ? "cb-tile cb-sky" : "cb-pane"} grid min-w-0 content-start gap-1.5 rounded-[22px] px-5 py-[18px] max-sm:p-4`}
                initial={{ opacity: 0, y: 26, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 + i * 0.07 }}
              >
                <p className="cb-muted text-[12.5px] font-semibold">{stat.label}</p>
                <p className="text-[26px] font-semibold leading-[1.1] tracking-[-0.025em] max-sm:text-[22px]">
                  <Count value={stat.value} format={(n) => (stat.label === "Avg. response" ? n.toFixed(1) : Math.round(n).toLocaleString("en-US"))} duration={1.1} delay={0.3} />
                </p>
                <p className="cb-faint truncate text-[12.5px]">{stat.meta}</p>
              </motion.div>
            ))}
          </section>

          <div className="grid gap-3">
            <div className="cb-noscroll -m-[3px] overflow-x-auto p-[3px]">
              <div className="min-w-max">
                <Segmented
                  tabs
                  label="Chat status"
                  items={[
                    { id: "all", label: "All" },
                    { id: "escalated", label: "Waiting on you" },
                    { id: "open", label: "Open" },
                    { id: "resolved", label: "Resolved" },
                  ]}
                  value={tab}
                  onChange={setTab}
                  counts={counts}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Channel">
                {["all", ...channels].map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={channel === id}
                    onClick={() => setChannel(id)}
                    className={`h-8 rounded-full px-[13px] text-[12.5px] font-semibold transition-colors ${channel === id ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "cb-muted bg-[var(--cb-glass-2)] shadow-[inset_0_0_0_1px_var(--cb-line)] hover:text-[var(--cb-text)]"}`}
                  >
                    {id === "all" ? "All channels" : channelLabel(id)}
                  </button>
                ))}
              </div>
              <label className="relative ml-auto min-w-0 flex-[1_1_220px] sm:max-w-[320px]">
                <span className="sr-only">Search chats</span>
                <Search size={16} className="cb-faint pointer-events-none absolute left-[13px] top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input className="cb-input rounded-full pl-9 max-md:text-base" placeholder="Customer, phone or message" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
            </div>
          </div>

          <section className="cb-pane overflow-hidden" aria-label="Chats">
            <div className="cb-scroll overflow-x-auto">
              <table className="w-full border-collapse text-[13.5px]">
                <thead>
                  <tr className="cb-muted bg-[var(--cb-surface-2)] text-left text-xs">
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] py-2.5 pl-5 pr-3.5 font-semibold max-sm:pl-4">Customer</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-md:hidden">Last active</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-lg:hidden">Channel</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 text-right font-semibold max-md:hidden">Messages</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] px-3.5 py-2.5 font-semibold max-lg:hidden">Handled by</th>
                    <th scope="col" className="whitespace-nowrap border-b border-[var(--cb-line)] py-2.5 pl-3.5 pr-5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((item, i) => (
                    <motion.tr
                      key={item.id}
                      tabIndex={0}
                      aria-label={`${item.customer.name}, ${statusLabel(item.conversationStatus)}`}
                      onClick={() => openChat(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          openChat(item.id);
                        }
                      }}
                      className="cb-row cursor-pointer border-b border-[var(--cb-line)] last:border-b-0"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, delay: Math.min(i, 10) * 0.035 + 0.1 }}
                    >
                      <td className="whitespace-nowrap py-1.5 pl-5 pr-3.5 max-sm:pl-4">
                        <span className="flex items-center gap-2.5 leading-[1.3]">
                          <Avatar name={item.customer.name} hue={hueOf(item.customer.name)} size={28} />
                          <span className="min-w-0">
                            <b className="block font-semibold">{item.customer.name}</b>
                            <small className="cb-faint block max-w-[220px] truncate text-xs">{item.preview}</small>
                          </span>
                        </span>
                      </td>
                      <td className="cb-muted whitespace-nowrap px-3.5 py-1.5 max-md:hidden">{relativeFromIso(item.updatedAt)}</td>
                      <td className="cb-muted whitespace-nowrap px-3.5 py-1.5 max-lg:hidden">{channelLabel(item.channel)}</td>
                      <td className="whitespace-nowrap px-3.5 py-1.5 text-right max-md:hidden">{item.messages.length}</td>
                      <td className="cb-muted whitespace-nowrap px-3.5 py-1.5 max-lg:hidden">{item.agentUsed === "sales" ? "TERK Sales" : item.agentUsed === "marketing" ? "TERK Marketing" : "TERK Receptionist"}</td>
                      <td className="whitespace-nowrap py-1.5 pl-3.5 pr-5">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full" style={{ background: statusColor(item.conversationStatus) }} aria-hidden="true" />
                          {statusLabel(item.conversationStatus)}
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
              {!shown.length ? (
                <div className="cb-empty">
                  <b>No chats here</b>
                  <span>Try another status or clear the search.</span>
                </div>
              ) : null}
            </div>
          </section>
        </>
      ) : null}

      <ChatSheet
        open={!phone && Boolean(selected)}
        onClose={closeChat}
        title={selected?.customer.name ?? "Chat"}
        meta={selected ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: statusColor(selected.conversationStatus) }} aria-hidden="true" />
              {statusLabel(selected.conversationStatus)}
            </span>
            <span>{channelLabel(selected.channel)}</span>
            <span>Last active {relativeFromIso(selected.updatedAt)}</span>
          </>
        ) : null}
      >
        {detail}
      </ChatSheet>
    </div>
  );
}
