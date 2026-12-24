import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Check, Clock, Download, MessageSquare } from "lucide-react";
import { fetchAgents, testAgent } from "../api/agents";
import { openBillingPortal } from "../api/billing";
import { fetchProfile } from "../api/onboarding";
import { fetchAnalyticsSummary, fetchConversationsPage, type AnalyticsSummary, type RuntimeConversation } from "../api/runtime";
import type { WorkspaceAgent } from "../auth/types";
import { BillingAlerts } from "../components/billing/BillingAlerts";
import { ProfileReminderBanner } from "../components/profile/ProfileReminder";
import { loadUsageStatus, type BillingAlert } from "../lib/billing/usage";
import { Donut, Equaliser, Gauge, Heatmap, KpiTile, MiniBars, MiniRing, MonthChart, Spark } from "./charts";
import { channelLabel, heatTotal, messageHeat, monthDelta } from "./derive";
import { InfoDot, Land, Segmented } from "./primitives";
import { useCorbelLook } from "./palette";
import { HomeSkeleton } from "./skeletons";
import { useCorbelToast } from "./toast";

const num = (n: number) => Math.round(n).toLocaleString("en-US");

export function HomeView() {
  const { theme } = useCorbelLook();
  const toast = useCorbelToast();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [conversations, setConversations] = useState<RuntimeConversation[]>([]);
  const [agents, setAgents] = useState<WorkspaceAgent[]>([]);
  const [score, setScore] = useState<number | null>(null);
  const [scoreNote, setScoreNote] = useState("Profile completeness is not available yet.");
  const [alerts, setAlerts] = useState<BillingAlert[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState("all");
  const [exported, setExported] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [history, setHistory] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError("");
      try {
        const [analytics, page, agentList, profile, billing] = await Promise.all([
          fetchAnalyticsSummary(),
          fetchConversationsPage({ limit: 100 }),
          fetchAgents(),
          fetchProfile().catch(() => null),
          loadUsageStatus().catch(() => null),
        ]);
        if (cancelled) return;
        setSummary(analytics);
        setConversations(page.items);
        setAgents(agentList);
        setAlerts(billing?.alerts ?? []);
        if (profile) {
          setScore(profile.completeness.score);
          const gap = profile.completeness.topics.find((topic) => !topic.filled);
          setScoreNote(gap ? gap.message : "Your business profile is complete.");
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load your dashboard.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const channels = useMemo(() => {
    const present = [...new Set(conversations.map((item) => item.channel))];
    return present;
  }, [conversations]);

  const scoped = scope === "all" ? conversations : conversations.filter((item) => item.channel === scope);
  const months = summary?.monthlyActivity ?? [];
  const conversationSeries = months.map((item) => item.conversations);
  const leadSeries = months.map((item) => item.leads);
  const heat = messageHeat(conversations, scope === "all" ? undefined : scope);
  const plan = summary?.billing;
  const usedShare = plan?.messageLimit ? Math.min(1, plan.messagesUsed / plan.messageLimit) : null;
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(new Date());

  const kpis = scope === "all" && summary
    ? [
        { label: "Conversations", tip: "Conversations across your channels.", value: summary.totalConversations, format: num, delta: monthDelta(conversationSeries), more: "See chats", spark: conversationSeries },
        { label: "Leads captured", tip: "Leads recorded for this workspace.", value: summary.leadsCount, format: num, delta: monthDelta(leadSeries), more: "See chats", spark: leadSeries },
        { label: "Messages used", tip: "Plan messages used this month.", value: plan?.messagesUsed ?? 0, format: num, delta: null, more: plan?.messageLimit ? `of ${plan.messageLimit.toLocaleString()} included` : "No message limit on this plan", spark: conversationSeries },
        { label: "Response rate", tip: "Share of customer messages the assistant answered.", value: summary.aiResponseRate, format: (n: number) => `${n.toFixed(1)}%`, delta: null, more: "See chats", spark: (summary.responseTrend ?? []).map((item) => item.rate) },
      ]
    : [
        { label: "Conversations", tip: "Chats on this channel in the loaded inbox.", value: scoped.length, format: num, delta: null, more: "See chats", spark: [scoped.length] },
        { label: "Waiting on you", tip: "Chats on this channel handed to a person.", value: scoped.filter((item) => item.conversationStatus === "escalated").length, format: num, delta: null, more: "See chats", spark: [0, scoped.filter((item) => item.conversationStatus === "escalated").length] },
        { label: "Open chats", tip: "Chats on this channel that are still open.", value: scoped.filter((item) => (item.conversationStatus ?? "open") === "open").length, format: num, delta: null, more: "See chats", spark: [scoped.length] },
        { label: "Customer messages", tip: "Customer messages in the loaded chats for this channel.", value: scoped.reduce((sum, item) => sum + item.messages.filter((message) => message.role === "customer").length, 0), format: num, delta: null, more: "See chats", spark: [heatTotal(heat)] },
      ];

  function exportCsv() {
    if (!summary) return;
    const rows = [
      ["TERK", "Dashboard export"],
      [],
      ["Figure", "Value"],
      ["Conversations", String(summary.totalConversations)],
      ["Leads", String(summary.leadsCount)],
      ["Response rate", `${summary.aiResponseRate}%`],
      ["Average response seconds", String(summary.averageResponseTimeSeconds)],
      [],
      ["Month", "Conversations", "Leads"],
      ...months.map((item) => [item.month, String(item.conversations), String(item.leads)]),
    ];
    const csv = rows.map((row) => row.map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "terk-dashboard.csv";
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExported(true);
    toast("Export downloaded");
    window.setTimeout(() => setExported(false), 1600);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || sending) return;
    setInput("");
    setSendError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setSending(true);
    try {
      const result = await testAgent("reception", message, { conversationId, history });
      setConversationId(result.conversation_id ?? conversationId);
      if (result.escalated) {
        setPaused(true);
        return;
      }
      setPaused(false);
      setHistory((current) => [...current, { role: "user", content: message }, { role: "assistant", content: result.reply }]);
      setMessages((current) => [...current, { role: "assistant", content: result.reply }]);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "The assistant could not reply.");
    } finally {
      setSending(false);
    }
  }

  const receptionist = agents.find((agent) => agent.id.startsWith("reception") || agent.name.toLowerCase().includes("receptionist"));

  return (
    <div className="flex flex-col gap-4">
      <div className={`app-shell cb-legacy`} data-theme={theme}>
        <BillingAlerts alerts={alerts} onManagePayment={() => void openBillingPortal().catch(() => undefined)} />
        <ProfileReminderBanner />
      </div>
      {error ? <p className="cb-empty"><b>{error}</b></p> : null}
      {loading ? <HomeSkeleton /> : null}
      {!loading && summary ? (
        <>
          <motion.div className="flex flex-wrap items-center justify-between gap-2.5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.15 }}>
            <div className="cb-noscroll max-w-full overflow-x-auto max-sm:flex-1">
              <Segmented
                tabs
                label="Channel"
                items={[{ id: "all", label: "All" }, ...channels.map((channel) => ({ id: channel, label: channelLabel(channel) }))]}
                value={scope}
                onChange={setScope}
              />
            </div>
            <p className="cb-faint flex items-center gap-1.5 text-[12.5px] max-md:hidden">
              <Clock size={15} aria-hidden="true" />
              {monthLabel}, month to date
            </p>
            <div className="flex gap-2 max-sm:w-full">
              <button type="button" className="cb-btn max-sm:flex-1" onClick={() => navigate("/app/conversations")}>
                <MessageSquare size={16} aria-hidden="true" />
                Open chats
              </button>
              <button type="button" className="cb-btn cb-btn-ink max-sm:flex-1" onClick={exportCsv} disabled={!summary}>
                <motion.span key={String(exported)} initial={{ scale: 0.72 }} animate={{ scale: 1 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} className="inline-flex">
                  {exported ? <Check size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
                </motion.span>
                Export
              </button>
            </div>
          </motion.div>

          <div className="@container">
            <div className="grid grid-cols-12 gap-4 max-sm:gap-3">
              <section aria-label="Key figures" className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4">
                {kpis.map((kpi, i) => (
                  <KpiTile key={kpi.label} i={i} tone={(["sky", "mint", "lemon", "coral"] as const)[i] ?? "sky"} label={kpi.label} tip={kpi.tip} value={kpi.value} format={kpi.format} delta={kpi.delta} more={kpi.more} onMore={() => navigate("/app/conversations")}>
                    {i === 2 && usedShare !== null && scope === "all" ? <MiniRing share={usedShare} delay={0.45} /> : i === 1 ? <Spark values={kpi.spark} delay={0.45} /> : i === 3 ? <Equaliser values={kpi.spark.map((value) => Math.min(1, value / Math.max(...kpi.spark, 1)))} delay={0.45} /> : <MiniBars values={kpi.spark.slice(-3)} delay={0.45} />}
                  </KpiTile>
                ))}
              </section>

              <Land i={1} className="cb-ocean col-span-12 flex flex-col p-5 max-sm:p-4 @[700px]:grid @[700px]:grid-cols-2 @[700px]:items-center @[700px]:gap-x-6 @[1100px]:col-span-4 @[1100px]:flex" label="Profile completeness">
                <header className="mb-3.5 flex min-h-8 items-center @[700px]:col-span-2">
                  <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">Profile completeness <InfoDot text="How much of your business profile is filled in." /></h2>
                </header>
                {score === null ? (
                  <div className="cb-empty"><b>No profile score yet</b><span>Finish setup to see how complete the business profile is.</span></div>
                ) : (
                  <Gauge score={score} />
                )}
                <div className="flex flex-col @[1100px]:contents">
                  <p className="cb-muted mt-4 text-[12.5px]">{scoreNote}</p>
                  <Link to="/app/onboarding" className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[12.5px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px]">
                    Complete your profile
                  </Link>
                </div>
              </Land>

              <Land i={2} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8" label="Conversations by month">
                <MonthChart months={months.map((item) => item.month)} values={conversationSeries} leads={leadSeries} />
              </Land>

              <Land i={3} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7" label="Messages by time">
                <Heatmap grid={heat} />
              </Land>

              <Land i={4} className="cb-pane col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5" label="Channels">
                <Donut
                  label="Channels"
                  parts={(scope === "all" ? summary.channelMix : [{ channel: channelLabel(scope), value: scoped.length }]).map((item) => ({
                    label: channelLabel(item.channel),
                    value: item.value,
                  }))}
                />
              </Land>
            </div>
          </div>

          <Land i={5} className="cb-pane p-5 max-sm:p-4" label="Your AI team">
            <header className="mb-3.5 flex min-h-8 items-center">
              <h2 className="flex items-center gap-1.5 text-[15px] font-semibold">Your AI team <InfoDot text="Who answers customers in this workspace." /></h2>
            </header>
            <ul className="m-0 grid list-none gap-0 p-0">
              <li className="flex items-center justify-between gap-3 border-b border-[var(--cb-line)] py-3.5 first:pt-0">
                <span className="grid min-w-0">
                  <b className="font-semibold">TERK Receptionist</b>
                  <small className="cb-faint text-[12.5px]">{receptionist?.enabled ? "Active" : receptionist ? "Paused" : "Status unavailable"}</small>
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${receptionist?.enabled ? "bg-[var(--cb-mint)] text-[#14202a]" : "cb-well cb-muted"}`}>
                  {receptionist?.enabled ? "Active" : receptionist ? "Paused" : "Unknown"}
                </span>
              </li>
              <li className="flex items-center justify-between gap-3 border-b border-[var(--cb-line)] py-3.5">
                <span className="grid min-w-0">
                  <b className="font-semibold">TERK Sales</b>
                  <small className="cb-faint text-[12.5px]">Coming soon</small>
                </span>
                <span className="cb-soon rounded-full px-2.5 py-1 text-[11px] font-semibold">Coming soon</span>
              </li>
              <li className="flex items-center justify-between gap-3 py-3.5 last:pb-0">
                <span className="grid min-w-0">
                  <b className="font-semibold">TERK Marketing</b>
                  <small className="cb-faint text-[12.5px]">Coming soon</small>
                </span>
                <span className="cb-soon rounded-full px-2.5 py-1 text-[11px] font-semibold">Coming soon</span>
              </li>
            </ul>
          </Land>

          <Land i={6} className="cb-pane p-5 max-sm:p-4" label="Try the assistant">
            <h2 className="text-[15px] font-semibold">Try the assistant</h2>
            <p className="cb-faint mb-3 text-[12.5px]">Ask a question. The reply is saved in Chats.</p>
            <div className="grid gap-2" aria-live="polite">
              {messages.length === 0 ? <p className="cb-muted text-[13px]">Try a question here, or add what the assistant should know in Knowledge.</p> : null}
              {messages.map((message, index) => (
                <p key={`${message.role}-${index}`} className={`rounded-[14px] px-3 py-2 text-[13.5px] ${message.role === "user" ? "bg-[var(--cb-pill)] text-[var(--cb-on-pill)]" : "bg-[var(--cb-well)]"}`}>
                  {message.content}
                </p>
              ))}
              {sending ? <p className="cb-faint text-[13px]">Thinking…</p> : null}
              {paused ? <p className="text-[13px]">The assistant is paused on this chat. Answer from Chats.</p> : null}
              {sendError ? <p className="text-[13px] text-[var(--cb-down)]">{sendError}</p> : null}
            </div>
            <form className="mt-3 flex gap-2" onSubmit={(event) => void handleSubmit(event)}>
              <label className="sr-only" htmlFor="home-test-message">Message</label>
              <input id="home-test-message" className="cb-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="What are your opening hours?" disabled={sending} />
              <button className="cb-btn cb-btn-ink" type="submit" disabled={sending || !input.trim()}>{sending ? "Sending…" : "Send"}</button>
            </form>
            {conversationId ? (
              <Link className="mt-2 inline-block text-[12.5px] font-semibold underline" to={`/app/conversations?conversation=${encodeURIComponent(conversationId)}`}>
                Open this chat
              </Link>
            ) : null}
          </Land>
        </>
      ) : null}
    </div>
  );
}
