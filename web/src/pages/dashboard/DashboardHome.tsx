import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchAgents, testAgent, updateAgent } from "../../api/agents";
import { openBillingPortal } from "../../api/billing";
import { fetchChannelsStatus } from "../../api/channels";
import { fetchKnowledgeOverview } from "../../api/knowledge";
import { fetchAnalyticsSummary, fetchConversations, type AnalyticsSummary, type RuntimeConversation } from "../../api/runtime";
import { useAuth } from "../../auth/AuthContext";
import { usePermissions } from "../../auth/usePermissions";
import type { WorkspaceAgent } from "../../auth/types";
import { BillingAlerts } from "../../components/billing/BillingAlerts";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { NavIcon } from "../../components/ui/NavIcon";
import { PageHeader } from "../../components/ui/PageHeader";
import { loadUsageStatus, type BillingAlert } from "../../lib/billing/usage";

const channelNames: Record<string, string> = { website: "Website", whatsapp: "WhatsApp", instagram: "Instagram", email: "Email", dashboard: "Dashboard" };
const agentIcon = (id: string) => id.startsWith("sales") ? "sales" : id.startsWith("marketing") ? "marketing" : "reception";
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("");

function relativeTime(iso: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

function DashboardSkeleton() {
  return <div className="overview-skeleton" role="status" aria-label="Loading dashboard" aria-busy="true">
    <div className="overview-metrics">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton overview-skeleton__metric" />)}</div>
    <div className="overview-layout"><div className="skeleton overview-skeleton__main" /><div className="skeleton overview-skeleton__main" /></div>
  </div>;
}

export function DashboardHome() {
  const { user } = useAuth();
  const { canManageAgents } = usePermissions();
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [agents, setAgents] = useState<WorkspaceAgent[]>([]);
  const [conversations, setConversations] = useState<RuntimeConversation[]>([]);
  const [knowledgeCount, setKnowledgeCount] = useState(0);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [history, setHistory] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [paused, setPaused] = useState(false);
  const [channels, setChannels] = useState({ whatsapp: false, instagram: false });
  const [togglingAgent, setTogglingAgent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [billingAlerts, setBillingAlerts] = useState<BillingAlert[]>([]);
  const [period, setPeriod] = useState<3 | 6>(6);
  const [inboxFilter, setInboxFilter] = useState<"all" | "escalated">("all");

  async function load() {
    setError("");
    setLoading(true);
    try {
      const [analytics, agentList, conversationList, knowledge, channelStatus, billing] = await Promise.all([
        fetchAnalyticsSummary(), fetchAgents(), fetchConversations(), fetchKnowledgeOverview(), fetchChannelsStatus(), loadUsageStatus().catch(() => null),
      ]);
      setSummary(analytics);
      setAgents(agentList);
      setConversations(conversationList);
      setKnowledgeCount(knowledge.items.length);
      setNeedsSetup(knowledge.needsSetup);
      setChannels({ whatsapp: channelStatus.whatsapp.connected, instagram: channelStatus.instagram.connected });
      setBillingAlerts(billing?.alerts ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your dashboard. Please try again.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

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

  async function toggleAgent(agent: WorkspaceAgent) {
    setTogglingAgent(agent.id);
    setError("");
    try {
      const updated = await updateAgent(agent.id, { enabled: !agent.enabled });
      setAgents((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update agent. Please try again."); }
    finally { setTogglingAgent(null); }
  }

  const activity = useMemo(() => (summary?.monthlyActivity ?? []).slice(-period), [summary, period]);
  const escalated = conversations.filter((item) => item.conversationStatus === "escalated");
  const recent = [...conversations].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .filter((item) => inboxFilter === "all" || item.conversationStatus === "escalated").slice(0, 4);
  const activeAgents = agents.filter((agent) => agent.enabled).length;
  const channelMix = summary?.channelMix ?? [];
  const channelTotal = channelMix.reduce((sum, item) => sum + item.value, 0);
  const hasActivity = activity.some((item) => item.conversations || item.leads);
  const plan = summary?.billing;
  const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date());
  const preview = import.meta.env.DEV && localStorage.getItem("harbor:preview") === "1";

  return <div className="page-stack overview">
    <PageHeader title={`Welcome back, ${user?.name?.split(" ")[0] ?? "there"}`}
      description="A clear view of your business, and the team behind it."
      actions={<><span className="overview-date"><NavIcon name="calendar" size={16} />{date}</span><Link to="/app/agents" className="agent-btn agent-btn--primary"><NavIcon name="plus" size={16} />Manage agents</Link></>} />
    {preview && <div className="preview-note"><span>Design preview</span> Sample workspace data</div>}
    {error && <ErrorBanner message={error} onRetry={() => void load()} />}
    <BillingAlerts alerts={billingAlerts} onManagePayment={() => void openBillingPortal().catch(() => undefined)} />
    {!loading && needsSetup ? (
      <section className="workspace-panel setup-panel" aria-label="Setup">
        <div>
          <h2>Tell the assistant about your business</h2>
          <p>Name, what you do, hours, one price, and a phone number.</p>
        </div>
        <Link to="/app/setup" className="agent-btn agent-btn--primary">Answer five questions</Link>
      </section>
    ) : null}
    {loading ? <DashboardSkeleton /> : error && !summary ? null : <>
      <section className="overview-metrics" aria-label="Workspace performance, all time">
        <article className="overview-metric overview-metric--featured">
          <div className="overview-metric__label">Total conversations<NavIcon name="chat" /></div>
          <p className="overview-metric__value">{(summary?.totalConversations ?? 0).toLocaleString()}</p>
          <div className="overview-metric__note"><span className="metric-caption">Across your connected channels</span><Link to="/app/conversations" aria-label="View conversations"><NavIcon name="arrow-up" size={18} /></Link></div>
        </article>
        <article className="overview-metric">
          <div className="overview-metric__label">Leads captured<NavIcon name="users" /></div>
          <p className="overview-metric__value">{(summary?.leadsCount ?? 0).toLocaleString()}</p>
          <div className="overview-metric__note"><span><strong>{summary?.leadConversion ?? 0}%</strong> conversion rate</span><Link to="/app/leads" aria-label="View leads"><NavIcon name="arrow-up" size={18} /></Link></div>
        </article>
        <article className="overview-metric">
          <div className="overview-metric__label">AI response rate<NavIcon name="agents" /></div>
          <p className="overview-metric__value">{(summary?.aiResponseRate ?? 0).toFixed(1)}<span>%</span></p>
          <div className="overview-metric__note"><span>Customer messages answered</span><NavIcon name="check-circle" size={17} /></div>
        </article>
        <article className="overview-metric">
          <div className="overview-metric__label">Avg. response time<NavIcon name="clock" /></div>
          <p className="overview-metric__value">{(summary?.averageResponseTimeSeconds ?? 0).toFixed(1)}<span>s</span></p>
          <div className="overview-metric__note"><span>Across all active agents</span><NavIcon name="clock" size={17} /></div>
        </article>
      </section>

      <div className="overview-layout">
        <div className="overview-primary">
          {!loading ? (
            <section className="workspace-panel home-test" aria-label="Try the assistant">
              <header className="workspace-panel__heading">
                <div>
                  <h2>Try the assistant</h2>
                  <p>Ask a question. The reply is saved in Chats.</p>
                </div>
              </header>
              <div className="agent-test">
                <div className="agent-test__messages" aria-live="polite">
                  {messages.length === 0 ? (
                    <p className="empty-panel__hint">
                      Try a question here, or <Link to="/app/knowledge">add what the assistant should know</Link>.
                    </p>
                  ) : null}
                  {messages.map((message, index) => (
                    <div key={`${message.role}-${index}`} className={`agent-test__bubble agent-test__bubble--${message.role}`}>
                      {message.content}
                    </div>
                  ))}
                  {sending ? <p className="empty-panel__hint">Thinking…</p> : null}
                </div>
                {paused ? (
                  <p className="home-test__paused">The assistant is paused on this chat. Answer from Chats, or turn it back on there.</p>
                ) : null}
                {sendError ? <p className="auth-form__error">{sendError}</p> : null}
                <form className="agent-test__form" onSubmit={(event) => void handleSubmit(event)}>
                  <label className="sr-only" htmlFor="home-test-message">Message</label>
                  <input
                    id="home-test-message"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder="What are your opening hours?"
                    disabled={sending}
                  />
                  <button className="agent-btn agent-btn--primary" type="submit" disabled={sending || !input.trim()}>
                    {sending ? "Sending…" : "Send"}
                  </button>
                </form>
              </div>
              {conversationId ? (
                <p className="home-test__link">
                  <Link to={`/app/conversations?conversation=${encodeURIComponent(conversationId)}`}>Open this chat</Link>
                </p>
              ) : null}
            </section>
          ) : null}
          <section className="workspace-panel activity-panel" aria-labelledby="activity-title">
            <header className="workspace-panel__heading">
              <div><h2 id="activity-title">Business activity</h2><p>Every conversation is an opportunity.</p></div>
              <div className="period-control" role="group" aria-label="Activity period">
                {([3, 6] as const).map((months) => <button key={months} type="button" aria-pressed={period === months} onClick={() => setPeriod(months)}>{months} months</button>)}
              </div>
            </header>
            <div className="activity-legend"><span><i />Conversations</span><span><i />Leads captured</span></div>
            {hasActivity ? <div className="activity-chart" role="img" aria-label={`${period}-month activity. ${activity.map((item) => `${item.month}: ${item.conversations} conversations, ${item.leads} leads`).join(". ")}`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activity} barGap={6} barCategoryGap="30%" margin={{ top: 10, right: 0, left: -22, bottom: 0 }}>
                  <defs><linearGradient id="overview-bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-1)" /><stop offset="100%" stopColor="var(--chart-3)" /></linearGradient></defs>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tickMargin={12} tick={{ fill: "var(--text-secondary)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--text-faint)", fontSize: 11 }} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "rgb(255 255 255 / 3%)" }} contentStyle={{ background: "var(--surface-sunken)", border: "1px solid var(--border-strong)", borderRadius: 12, fontSize: 12, color: "var(--text-primary)" }} />
                  <Bar dataKey="conversations" name="Conversations" fill="url(#overview-bar)" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                  <Bar dataKey="leads" name="Leads captured" fill="var(--chart-2)" radius={[5, 5, 0, 0]} maxBarSize={34} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div> : <div className="overview-empty"><NavIcon name="chart" size={30} /><h3>Your activity starts here</h3><p>Connect a channel and your conversations and leads will appear here.</p><Link to="/app/channels" className="text-link">Connect a channel <NavIcon name="arrow" size={16} /></Link></div>}
            <footer className="activity-footer"><span><NavIcon name="chart" size={15} />{activity.length ? `${activity[0].month} - ${activity[activity.length - 1].month}` : "No activity yet"}</span><Link to="/app/analytics" className="text-link">Explore analytics<NavIcon name="arrow-up" size={16} /></Link></footer>
          </section>

          <section className="workspace-panel inbox-panel" aria-labelledby="inbox-title">
            <header className="workspace-panel__heading"><div><h2 id="inbox-title">Recent conversations</h2><p>Pick up where your customers left off.</p></div><Link to="/app/conversations" className="panel-icon-link" aria-label="View all conversations"><NavIcon name="arrow-up" /></Link></header>
            <div className="inbox-tabs" role="group" aria-label="Filter recent conversations">
              <button type="button" aria-pressed={inboxFilter === "all"} onClick={() => setInboxFilter("all")}>All conversations</button>
              <button type="button" aria-pressed={inboxFilter === "escalated"} onClick={() => setInboxFilter("escalated")}>Needs attention <span>{escalated.length}</span></button>
            </div>
            {recent.length ? <div className="recent-conversations">
              <div className="recent-conversations__labels" aria-hidden="true"><span>Customer</span><span>Channel</span><span>Status</span><span>Last active</span></div>
              {recent.map((item) => <Link key={item.id} className="recent-conversation" to={`/app/conversations?conversation=${encodeURIComponent(item.id)}`}>
                <div className="recent-conversation__customer"><span className="customer-monogram">{initials(item.customer.name)}</span><span><strong>{item.customer.name}</strong><small>{item.preview || "Open conversation"}</small></span></div>
                <span className="recent-conversation__channel">{channelNames[item.channel] ?? item.channel}</span>
                <span className={`conversation-status conversation-status--${item.conversationStatus ?? "open"}`}>{item.conversationStatus === "escalated" ? "Needs attention" : item.conversationStatus === "resolved" ? "Resolved" : "Open"}</span>
                <time dateTime={item.updatedAt}>{relativeTime(item.updatedAt)}</time>
              </Link>)}
            </div> : <div className="overview-empty overview-empty--compact"><NavIcon name={inboxFilter === "escalated" ? "check-circle" : "chat"} size={28} /><h3>{inboxFilter === "escalated" ? "You're all caught up" : "Ready for your first conversation"}</h3><p>{inboxFilter === "escalated" ? "No recent conversations need your attention." : "Your customer conversations will appear here once a channel is connected."}</p></div>}
            <footer className="inbox-footer"><span>Showing {recent.length} recent {recent.length === 1 ? "conversation" : "conversations"}</span><Link to="/app/conversations" className="text-link">Open inbox <NavIcon name="arrow" size={16} /></Link></footer>
          </section>
        </div>

        <aside className="overview-secondary" aria-label="Your workspace at a glance">
          <section className="workspace-panel team-panel" aria-labelledby="team-title">
            <header className="workspace-panel__heading"><h2 id="team-title">Your AI team</h2><span className="team-count">{activeAgents}/{agents.length} active</span></header>
            <div className="team-list">{agents.length ? agents.map((agent) => <div className="team-member" key={agent.id}>
              <span className={`team-member__icon team-member__icon--${agentIcon(agent.id)}`}><NavIcon name={agentIcon(agent.id)} size={21} /></span>
              <div className="team-member__copy"><strong>{agent.name.replace(/ Agent$/, "")}</strong><span className={agent.enabled ? "team-member__active" : ""}>{agent.enabled ? "Active" : "Paused"}<span className="team-member__role">{agent.role.split(" & ")[0]}</span></span></div>
              <button type="button" role="switch" aria-checked={agent.enabled} aria-label={`${agent.enabled ? "Pause" : "Activate"} ${agent.name}`} disabled={!canManageAgents || togglingAgent === agent.id} onClick={() => void toggleAgent(agent)} className="switch" />
            </div>) : <p className="panel-note">Your configured agents will appear here.</p>}</div>
            <Link to="/app/agents" className="team-manage">Manage your team <NavIcon name="arrow" size={16} /></Link>
          </section>

          <section className="workspace-panel channels-panel" aria-labelledby="channels-title">
            <header className="workspace-panel__heading"><h2 id="channels-title">Your channels</h2><Link to="/app/channels" className="panel-icon-link" aria-label="Manage channels"><NavIcon name="arrow-up" size={18} /></Link></header>
            {channelMix.length ? <><div className="channel-distribution" role="img" aria-label={channelMix.map((item) => `${item.channel}: ${channelTotal ? Math.round(item.value / channelTotal * 100) : 0}%`).join(", ")}>
              {channelMix.map((item, index) => <span key={item.channel} style={{ flexGrow: item.value, background: `var(--chart-${index % 4 + 1})` }} />)}
            </div><div className="channel-source-list">{channelMix.map((item, index) => <div key={item.channel}><span><i style={{ background: `var(--chart-${index % 4 + 1})` }} />{channelNames[item.channel.toLowerCase()] ?? item.channel}</span><strong>{channelTotal ? Math.round(item.value / channelTotal * 100) : 0}%</strong></div>)}</div></> : <p className="panel-note">Channel activity appears after your first customer conversation.</p>}
            <div className="channel-connections"><span><NavIcon name="whatsapp" size={16} />WhatsApp</span><span className={channels.whatsapp ? "connection-ready" : ""}>{channels.whatsapp ? "Connected" : <Link to="/app/channels">Connect <NavIcon name="plus" size={12} /></Link>}</span></div>
            <div className="channel-connections"><span><NavIcon name="instagram" size={16} />Instagram</span><span className={channels.instagram ? "connection-ready" : ""}>{channels.instagram ? "Connected" : <Link to="/app/channels">Connect <NavIcon name="plus" size={12} /></Link>}</span></div>
          </section>

          <section className="workspace-panel brain-panel" aria-labelledby="brain-title">
            <div className="brain-panel__heading"><NavIcon name="book" size={22} /><h2 id="brain-title">Company Brain</h2><span>{knowledgeCount} entries</span></div>
            <p>Keep your team's knowledge one step ahead.</p><Link to="/app/knowledge" className="text-link">Manage knowledge<NavIcon name="arrow" size={16} /></Link>
          </section>
        </aside>
      </div>
      {plan && <section className="workspace-usage" aria-label="Plan usage"><div><NavIcon name="card" size={18} /><strong>{plan.planName} plan</strong><span>{plan.messagesUsed.toLocaleString()}{plan.messageLimit ? ` of ${plan.messageLimit.toLocaleString()}` : ""} messages used this month</span></div><Link to="/app/billing" className="text-link">{plan.plan === "free" ? "Explore plans" : "Manage plan"}<NavIcon name="arrow-up" size={15} /></Link></section>}
    </>}
  </div>;
}
