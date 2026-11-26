import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight, ArrowUpRight, Bell, BriefcaseBusiness, Check, ChevronDown,
  ChevronRight, CircleHelp, Clock3, Command, FilePlus2, Filter, Headphones, LayoutDashboard,
  LifeBuoy, LogOut, MessageSquare, MoreHorizontal, Search, Send, ShieldCheck, Sparkles, Ticket, X
} from "lucide-react";
import "./style.css";

type Role = "employee" | "agent" | "admin";
type Status = "open" | "in_progress" | "waiting" | "resolved" | "closed";
type Category = "IT" | "HR" | "Facilities";

interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: string;
}

interface ServiceRequest {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  category: Category;
  priority: "low" | "medium" | "high" | "urgent";
  status: Status;
  due_at: string;
  created_at: string;
  updated_at: string;
  requester_id: string;
  requester_name?: string;
  requester_department?: string;
  assignee_name?: string | null;
  assigned_to?: string | null;
}

interface EventItem {
  id: string;
  event_type: string;
  message: string;
  created_at: string;
  actor_name: string;
}

interface Agent {
  id: string;
  name: string;
  email: string;
  department: string;
}

interface DashboardSummary {
  total: number;
  active: number;
  resolved: number;
  overdue: number;
}

type RequestFilter = "all" | Status | "active" | "overdue";

const API_BASE = "/api";
const statusLabels: Record<Status, string> = {
  open: "Open", in_progress: "In progress", waiting: "Waiting", resolved: "Resolved", closed: "Closed"
};
const demoAccounts = [
  { role: "employee" as const, label: "Employee", email: "employee@example.com", password: "employee123" },
  { role: "agent" as const, label: "IT agent · Sam", email: "agent@example.com", password: "agent123" },
  { role: "agent" as const, label: "IT agent · Taylor", email: "taylor@example.com", password: "taylor123" },
  { role: "agent" as const, label: "HR agent · Morgan", email: "morgan@example.com", password: "morgan123" },
  { role: "agent" as const, label: "Facilities · Casey", email: "casey@example.com", password: "casey123" },
  { role: "admin" as const, label: "Administrator", email: "admin@example.com", password: "admin123" }
];

async function request<T>(path: string, token: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Something went wrong. Please try again.");
  return body as T;
}

function formatRelative(value: string) {
  const date = new Date(value);
  const days = Math.round((date.getTime() - Date.now()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === -1) return "Yesterday";
  if (days > 0) return `In ${days} days`;
  if (days > -7) return `${Math.abs(days)} days ago`;
  return date.toLocaleDateString("en", { month: "short", day: "numeric" });
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function getInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("orbit-token") || "");
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [summary, setSummary] = useState<DashboardSummary>({ total: 0, active: 0, resolved: 0, overdue: 0 });
  const [byCategory, setByCategory] = useState<{ category: Category; count: number }[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selected, setSelected] = useState<ServiceRequest | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [showNotifications, setShowNotifications] = useState(false);
  const [activeNav, setActiveNav] = useState("Overview");
  const [filterOpen, setFilterOpen] = useState(false);

  const isStaff = user?.role === "agent" || user?.role === "admin";

  const loadData = useCallback(async (currentToken: string) => {
    setLoading(true);
    setError("");
    try {
      const [me, dashboard, list] = await Promise.all([
        request<{ user: User }>("/me", currentToken),
        request<{ summary: DashboardSummary; byCategory: { category: Category; count: number }[] }>("/dashboard", currentToken),
        request<{ requests: ServiceRequest[] }>("/requests?limit=100", currentToken)
      ]);
      setUser(me.user);
      setSummary(dashboard.summary);
      setByCategory(dashboard.byCategory);
      setRequests(list.requests);
      if (me.user.role !== "employee") {
        const team = await request<{ agents: Agent[] }>("/agents", currentToken);
        setAgents(team.agents);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to load service requests.";
      setError(message);
      if (message.includes("session") || message.includes("Authentication")) logout();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      localStorage.setItem("orbit-token", token);
      void loadData(token);
    } else {
      localStorage.removeItem("orbit-token");
      setLoading(false);
    }
  }, [token, loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as HTMLElement | null)?.matches("input, textarea, select")) return;
      event.preventDefault();
      document.querySelector<HTMLInputElement>(".search-field input")?.focus();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function logout() {
    setToken("");
    setUser(null);
    setSelected(null);
    setRequests([]);
    localStorage.removeItem("orbit-token");
  }

  async function openRequest(item: ServiceRequest) {
    setSelected(item);
    setEvents([]);
    setError("");
    try {
      const result = await request<{ request: ServiceRequest; events: EventItem[] }>(`/requests/${item.id}`, token);
      setSelected(result.request);
      setEvents(result.events);
    } catch (reason) {
      setSelected(null);
      setError(reason instanceof Error ? reason.message : "Could not open request.");
    }
  }

  async function createRequest(values: { title: string; description: string; category: Category; priority: string }) {
    try {
      await request("/requests", token, { method: "POST", body: JSON.stringify(values) });
      setShowCreate(false);
      setToast("Your request has been submitted.");
      await loadData(token);
    } catch (reason) {
      throw reason instanceof Error ? reason : new Error("Could not submit request.");
    }
  }

  async function updateRequest(id: string, updates: Record<string, unknown>, successMessage: string) {
    try {
      await request(`/requests/${id}`, token, { method: "PATCH", body: JSON.stringify(updates) });
      setToast(successMessage);
      await loadData(token);
      const refreshed = await request<{ request: ServiceRequest; events: EventItem[] }>(`/requests/${id}`, token);
      setSelected(refreshed.request);
      setEvents(refreshed.events);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update request.");
    }
  }

  async function addComment(id: string, message: string) {
    await request(`/requests/${id}/comments`, token, { method: "POST", body: JSON.stringify({ message }) });
    const refreshed = await request<{ request: ServiceRequest; events: EventItem[] }>(`/requests/${id}`, token);
    setSelected(refreshed.request);
    setEvents(refreshed.events);
  }

  const visibleRequests = useMemo(() => requests.filter((item) => {
    const matchesSearch = `${item.ticket_number} ${item.title} ${item.description} ${item.category} ${item.status} ${item.requester_name || ""} ${item.requester_department || ""}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = filter === "all" || (filter === "active"
      ? ["open", "in_progress", "waiting"].includes(item.status)
      : filter === "overdue"
        ? new Date(item.due_at) < new Date() && !["resolved", "closed"].includes(item.status)
        : item.status === filter);
    const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
    return matchesSearch && matchesStatus && matchesCategory;
  }), [requests, search, filter, categoryFilter]);

  const overdueRequests = useMemo(() => requests.filter((item) => new Date(item.due_at) < new Date() && !["resolved", "closed"].includes(item.status)), [requests]);
  const isOverview = activeNav === "Overview";

  if (!token) {
    return <LoginScreen onLogin={(nextToken) => setToken(nextToken)} />;
  }
  if (!user) {
    return loading
      ? <div className="loading-screen"><div className="spinner" /> Loading your service desk…</div>
      : <div className="loading-screen"><div className="bootstrap-error"><strong>We couldn’t connect to your service desk.</strong><span>{error || "Please try again in a moment."}</span><div><button className="secondary-button" onClick={() => void loadData(token)}>Try again</button><button className="secondary-button" onClick={logout}>Sign out</button></div></div></div>;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Command size={19} strokeWidth={2.5} /></div>
          <span>orbit<span className="brand-period">.</span></span>
          <span className="brand-caption">EMPLOYEE SERVICES</span>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-switch"><span className="workspace-icon">A</span><span>Arrowstack</span><ChevronDown size={15} /></div>
        <div className="nav-section-label">MENU</div>
        <nav className="main-nav">
          <button className={`nav-item ${activeNav === "Overview" ? "selected" : ""}`} onClick={() => setActiveNav("Overview")}><LayoutDashboard size={17} /><span>Overview</span></button>
          <button className={`nav-item ${activeNav === "My requests" ? "selected" : ""}`} onClick={() => setActiveNav("My requests")}><Ticket size={17} /><span>{isStaff ? "All requests" : "My requests"}</span><span className="nav-count">{summary.active}</span></button>
        </nav>
        <div className="sidebar-bottom">
          <a className="help-card" href="mailto:helpdesk@example.com?subject=Orbit%20service%20desk%20help"><div className="help-card-icon"><CircleHelp size={17} /></div><div><strong>Need a hand?</strong><span>Email the service desk</span></div><ArrowUpRight size={15} /></a>
          <div className="sidebar-profile">
            <div className="avatar avatar-indigo">{getInitials(user.name)}</div>
            <div className="profile-copy"><strong>{user.name}</strong><span>{user.role === "employee" ? user.department : user.role}</span></div>
            <button className="icon-button profile-menu" aria-label="Sign out" onClick={logout}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{isOverview ? "Overview" : isStaff ? "All requests" : "My requests"}</strong></div>
          <div className="topbar-actions"><div className="today-pill"><span className="live-dot" /> Service desk</div><div className="notification-wrap"><button className="icon-button notification-button" aria-label={`Request alerts${overdueRequests.length ? `, ${overdueRequests.length} overdue` : ""}`} aria-expanded={showNotifications} onClick={() => setShowNotifications((open) => !open)}><Bell size={18} />{overdueRequests.length > 0 && <i />}</button>{showNotifications && <div className="notification-popover"><strong>Past SLA requests</strong>{overdueRequests.length ? overdueRequests.slice(0, 5).map((item) => <button key={item.id} onClick={() => { setShowNotifications(false); void openRequest(item); }}><span>{item.title}</span><small>{item.ticket_number} · {item.status.replace("_", " ")}</small></button>) : <p>You’re all caught up. No overdue requests.</p>}<button className="notification-view-all" onClick={() => { setShowNotifications(false); setActiveNav("My requests"); setFilter("overdue"); setCategoryFilter("all"); }}>View all overdue requests</button></div>}</div><div className="topbar-divider" /><button className="avatar avatar-indigo top-avatar" aria-label={`Sign out ${user.name}`} title="Sign out" onClick={logout}>{getInitials(user.name)}</button></div>
        </header>

        <div className="page-wrap">
          <section className="welcome-row">
            <div><div className="eyebrow"><Sparkles size={14} /> {isOverview ? "YOUR SERVICE DESK" : isStaff ? "REQUEST MANAGEMENT" : "YOUR REQUEST HISTORY"}</div><h1>{isOverview ? `Good morning, ${user.name.split(" ")[0]}.` : isStaff ? "All service requests" : "My requests"}</h1><p>{isOverview ? "A little help goes a long way. Here's your service desk at a glance." : isStaff ? "Search, filter, assign, and update requests across your organization." : "Search and track every request you’ve submitted."}</p></div>
            <button className="primary-button" onClick={() => setShowCreate(true)}><FilePlus2 size={17} /> New request</button>
          </section>

          {error && <div className="error-banner" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button></div>}

          {isOverview && <section className="metrics-grid" aria-label="Request summary">
            <MetricCard label={isStaff ? "Total requests" : "Requests submitted"} value={summary.total} icon={<Ticket size={19} />} tone="blue" note="All time" onClick={() => { setActiveNav("My requests"); setFilter("all"); setCategoryFilter("all"); }} />
            <MetricCard label="Active requests" value={summary.active} icon={<Clock3 size={19} />} tone="amber" note="Open or being worked" onClick={() => { setActiveNav("My requests"); setFilter("active"); setCategoryFilter("all"); }} />
            <MetricCard label="Resolved" value={summary.resolved} icon={<Check size={19} />} tone="green" note="Successfully completed" onClick={() => { setActiveNav("My requests"); setFilter("resolved"); setCategoryFilter("all"); }} />
            <MetricCard label="Past SLA" value={summary.overdue} icon={<ArrowUpRight size={19} />} tone={summary.overdue ? "rose" : "green"} note={summary.overdue ? "Needs attention" : "You’re on track"} onClick={() => { setActiveNav("My requests"); setFilter("overdue"); setCategoryFilter("all"); }} />
          </section>}

          <div className={`content-grid ${isOverview ? "" : "requests-only"}`}>
            <section className="requests-panel">
              <div className="panel-heading">
                <div><div className="panel-title-row"><h2>{isOverview ? isStaff ? "Recent service requests" : "Recent requests" : isStaff ? "All requests" : "My requests"}</h2><span className="subtle-count">{visibleRequests.length}</span></div><p>{isOverview ? "The latest activity in your service desk." : isStaff ? "Review and manage requests across your organization." : "Keep an eye on everything you’ve asked for."}</p></div>
                {isOverview ? <button className="text-button" onClick={() => { setActiveNav("My requests"); setFilter("all"); setCategoryFilter("all"); }}>View all <ArrowRight size={15} /></button> : <button className="text-button" onClick={() => setActiveNav("Overview")}><LayoutDashboard size={15} /> Overview</button>}
              </div>
              <div className="request-toolbar">
                <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search requests..." aria-label="Search requests" />{search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={14} /></button>}<kbd>/</kbd></label>
                <div className="filter-wrap"><button className={`filter-button ${filter !== "all" || categoryFilter !== "all" ? "filter-active" : ""}`} onClick={() => setFilterOpen(!filterOpen)}><Filter size={15} /> Filter{(filter !== "all" || categoryFilter !== "all") && <span className="filter-dot" />}</button>{filterOpen && <div className="filter-menu"><strong>By status</strong>{(["all", "active", "overdue", "open", "in_progress", "waiting", "resolved", "closed"] as RequestFilter[]).map((item) => <button key={item} className={filter === item ? "active" : ""} onClick={() => { setFilter(item); if (item === "all") setCategoryFilter("all"); setFilterOpen(false); }}>{item === "all" ? "All requests" : item === "active" ? "Active requests" : item === "overdue" ? "Past SLA" : statusLabels[item]}</button>)}<strong>By service area</strong>{(["all", "IT", "HR", "Facilities"] as const).map((item) => <button key={item} className={categoryFilter === item ? "active" : ""} onClick={() => { setCategoryFilter(item); setFilterOpen(false); }}>{item === "all" ? "All service areas" : item}</button>)}</div>}</div>
              </div>
              {loading ? <div className="loading-state"><div className="spinner" /> Loading requests…</div> : visibleRequests.length ? (
                <div className="request-list">
                  {visibleRequests.slice(0, activeNav === "Overview" ? 5 : 100).map((item) => <RequestRow key={item.id} item={item} isStaff={isStaff} onClick={() => void openRequest(item)} />)}
                </div>
              ) : <EmptyState onCreate={() => setShowCreate(true)} onClear={() => { setSearch(""); setFilter("all"); setCategoryFilter("all"); }} hasSearch={Boolean(search || filter !== "all" || categoryFilter !== "all")} />}
              {!loading && visibleRequests.length > 5 && activeNav === "Overview" && <button className="list-footer" onClick={() => setActiveNav("My requests")}>See all {visibleRequests.length} requests <ArrowRight size={15} /></button>}
            </section>
            {isOverview && <aside className="right-rail">
              <section className="tip-card"><div className="tip-top"><div className="tip-icon"><LifeBuoy size={18} /></div><span className="tip-tag">QUICK TIP</span><MoreHorizontal size={17} /></div><h3>Better details, faster help.</h3><p>Include your device, location, and what you’ve already tried. It helps our team get right to the fix.</p><div className="tip-divider" /><div className="tip-footer"><span>Make every request count</span><ArrowUpRight size={15} /></div></section>
              <section className="sla-card"><div className="rail-heading"><h3>By service area</h3><span>LAST 30 DAYS</span></div>{byCategory.length ? byCategory.map(({ category, count }) => <button className={`sla-row category-summary ${categoryFilter === category ? "category-selected" : ""}`} key={category} onClick={() => { setCategoryFilter(categoryFilter === category ? "all" : category); setFilter("all"); setActiveNav("My requests"); }}><span className={`priority-dot ${category === "IT" ? "blue" : category === "HR" ? "amber" : "green"}`} /><span>{category}</span><strong>{count} {count === 1 ? "request" : "requests"}</strong></button>) : <p className="sla-footnote">No requests in the last 30 days.</p>}<div className="sla-divider" /><div className="rail-heading response-heading"><h3>Response times</h3><span>OUR TARGETS</span></div>{[{ label: "Urgent", time: "4 hours", tone: "rose" }, { label: "High", time: "8 hours", tone: "amber" }, { label: "Medium", time: "24 hours", tone: "blue" }, { label: "Low", time: "72 hours", tone: "slate" }].map((sla) => <div className="sla-row" key={sla.label}><span className={`priority-dot ${sla.tone}`} /><span>{sla.label}</span><strong>{sla.time}</strong></div>)}<p className="sla-footnote"><ShieldCheck size={14} /> Targets are elapsed hours</p></section>
              <div className="rail-note"><Headphones size={15} /><span>Questions? <a href="mailto:helpdesk@example.com">Talk to the service desk</a></span></div>
            </aside>}
          </div>
          <footer className="page-footer"><span>© 2026 Orbit Employee Services</span><span><span className="footer-dot" /> Service desk connected</span><span>Built for better work.</span></footer>
        </div>
      </main>

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onSubmit={createRequest} />}
      {selected && <DetailModal
        item={selected}
        events={events}
        staff={isStaff}
        agents={agents}
        onClose={() => setSelected(null)}
        onUpdate={(updates, message) => void updateRequest(selected.id, updates, message)}
        onComment={(message) => addComment(selected.id, message)}
      />}
      {toast && <div className="toast" role="status"><span className="toast-check"><Check size={15} /></span>{toast}</div>}
    </div>
  );
}

function MetricCard({ label, value, icon, tone, note, onClick }: { label: string; value: number; icon: React.ReactNode; tone: string; note: string; onClick: () => void }) {
  return <button type="button" className="metric-card metric-card-button" onClick={onClick} aria-label={`${label}: ${value}. Show matching requests.`}><div className={`metric-icon ${tone}`}>{icon}</div><span className="metric-label">{label}</span><div className="metric-bottom"><strong>{value}</strong><span className="metric-note">{note}</span></div></button>;
}

function StatusBadge({ status }: { status: Status }) {
  return <span className={`status-badge status-${status}`}><span />{statusLabels[status]}</span>;
}

function RequestRow({ item, isStaff, onClick }: { item: ServiceRequest; isStaff: boolean; onClick: () => void }) {
  const overdue = new Date(item.due_at) < new Date() && !["resolved", "closed"].includes(item.status);
  return <button className="request-row" onClick={onClick}>
    <div className={`category-icon category-${item.category.toLowerCase()}`}>{item.category === "IT" ? <Command size={17} /> : item.category === "HR" ? <BriefcaseBusiness size={17} /> : <LifeBuoy size={17} />}</div>
    <div className="request-main"><div className="request-title-line"><strong>{item.title}</strong>{overdue && <span className="overdue-label">Past SLA</span>}</div><div className="request-meta"><span>{item.ticket_number}</span><i />{item.category}<i />{isStaff ? item.requester_name : `Submitted ${formatRelative(item.created_at)}`}</div></div>
    <div className="request-status"><StatusBadge status={item.status} /><span className="request-date">{isStaff ? item.requester_department : ""}{isStaff ? <i /> : null}{formatRelative(item.created_at)}</span></div>
    <ChevronRight className="row-chevron" size={17} />
  </button>;
}

function EmptyState({ onCreate, onClear, hasSearch }: { onCreate: () => void; onClear: () => void; hasSearch: boolean }) {
  return <div className="empty-state"><div className="empty-icon"><Ticket size={22} /></div><strong>{hasSearch ? "No requests match those filters" : "Nothing here just yet"}</strong><p>{hasSearch ? "Try a different search or clear your filters." : "When you submit a request, it’ll show up here."}</p>{hasSearch ? <button className="secondary-button" onClick={onClear}>Clear search and filters</button> : <button className="secondary-button" onClick={onCreate}><FilePlus2 size={15} /> Create a request</button>}</div>;
}

function LoginScreen({ onLogin }: { onLogin: (token: string) => void }) {
  const [email, setEmail] = useState("employee@example.com");
  const [password, setPassword] = useState("employee123");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const result = await request<{ token: string }>("/auth/login", "", { method: "POST", body: JSON.stringify({ email, password }) });
      onLogin(result.token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="login-screen"><div className="login-glow" /><div className="login-card"><div className="login-brand"><span className="brand-mark"><Command size={19} strokeWidth={2.5} /></span><span>orbit<span className="brand-period">.</span></span></div><div className="login-eyebrow">EMPLOYEE SERVICES</div><h1>Support that<br />keeps work moving.</h1><p className="login-intro">Sign in to raise a request, track progress, and get back to what matters.</p><form onSubmit={submit}><label>Email address<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="primary-button login-submit" disabled={submitting}>{submitting ? "Signing in…" : "Sign in"}<ArrowRight size={16} /></button></form><div className="demo-divider"><span />DEMO ACCESS<span /></div><div className="demo-accounts">{demoAccounts.map((account) => <button key={account.email} onClick={() => { setEmail(account.email); setPassword(account.password); setError(""); }}><span>{account.label}</span><ArrowUpRight size={13} /></button>)}</div><div className="login-note"><ShieldCheck size={14} /> Demo accounts are for local evaluation only</div></div><div className="login-footer"><span>© 2026 Orbit Employee Services</span><span>Thoughtful support, built in.</span></div></div>;
}

function CreateModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (values: { title: string; description: string; category: Category; priority: string }) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<Category>("IT");
  const [priority, setPriority] = useState("medium");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await onSubmit({ title, description, category, priority });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit request.");
    } finally {
      setSubmitting(false);
    }
  }
  return <Modal onClose={onClose} wide><div className="modal-heading"><div><div className="modal-kicker"><FilePlus2 size={14} /> NEW SERVICE REQUEST</div><h2>How can we help?</h2><p>Give us a few details so we can get the right person on it.</p></div><button className="icon-button modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button></div><form className="create-form" onSubmit={handleSubmit}><label>What do you need help with?<input value={title} onChange={(event) => setTitle(event.target.value)} minLength={5} maxLength={120} placeholder="e.g. Set up my new laptop" required autoFocus /></label><div className="form-grid"><label>Service area<select value={category} onChange={(event) => setCategory(event.target.value as Category)}><option>IT</option><option>HR</option><option>Facilities</option></select></label><label>How urgent is it?<select value={priority} onChange={(event) => setPriority(event.target.value)}><option value="low">Low · within 72 hours</option><option value="medium">Medium · within 24 hours</option><option value="high">High · within 8 hours</option><option value="urgent">Urgent · within 4 hours</option></select></label></div><label>Tell us a little more<textarea value={description} onChange={(event) => setDescription(event.target.value)} minLength={10} maxLength={3000} placeholder="Include any helpful details, what you’ve tried, and where you’re based." rows={4} required /></label><div className="form-hint"><Clock3 size={14} /> We’ll aim to respond within {priority === "urgent" ? "4 hours" : priority === "high" ? "8 hours" : priority === "low" ? "72 hours" : "24 hours"}.</div>{error && <div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={submitting}>{submitting ? "Submitting…" : "Submit request"}<ArrowRight size={16} /></button></div></form></Modal>;
}

function DetailModal({ item, events, staff, agents, onClose, onUpdate, onComment }: { item: ServiceRequest; events: EventItem[]; staff: boolean; agents: Agent[]; onClose: () => void; onUpdate: (updates: Record<string, unknown>, message: string) => void; onComment: (message: string) => Promise<void> }) {
  const [comment, setComment] = useState("");
  const [commentError, setCommentError] = useState("");
  const [posting, setPosting] = useState(false);
  const overdue = new Date(item.due_at) < new Date() && !["resolved", "closed"].includes(item.status);
  async function submitComment(event: React.FormEvent) {
    event.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    setCommentError("");
    try {
      await onComment(comment.trim());
      setComment("");
    } catch (reason) {
      setCommentError(reason instanceof Error ? reason.message : "Could not add comment.");
    } finally {
      setPosting(false);
    }
  }
  return <Modal onClose={onClose} wide><div className="detail-layout"><div className="detail-main"><div className="detail-topline"><span className="ticket-code">{item.ticket_number}</span><StatusBadge status={item.status} /><button className="icon-button modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button></div><h2 className="detail-title">{item.title}</h2><div className="detail-subtitle"><span>{item.category}</span><i /><span>Created {formatDateTime(item.created_at)}</span></div><div className="detail-description">{item.description}</div><div className="activity-heading"><MessageSquare size={16} /><h3>Activity</h3><span>{events.length}</span></div><div className="event-list">{events.map((event) => <div className="event-item" key={event.id}><div className={`event-marker ${event.event_type}`}><span /></div><div className="event-copy"><div><strong>{event.actor_name}</strong><span>{formatDateTime(event.created_at)}</span></div><p>{event.message}</p></div></div>)}{events.length === 0 && <p className="muted-copy">No updates yet.</p>}</div><form className="comment-form" onSubmit={submitComment}><input aria-label="Add a comment" placeholder="Write an update or ask a question…" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={2000} /><button className="comment-send" disabled={!comment.trim() || posting} aria-label="Send comment"><Send size={16} /></button></form>{commentError && <p className="form-error">{commentError}</p>}</div><aside className="detail-sidebar"><div className="detail-side-title">REQUEST DETAILS</div><div className="detail-field"><span>Requester</span><div className="detail-person"><span className="avatar avatar-small">{getInitials(item.requester_name || "Employee")}</span><strong>{item.requester_name || "You"}</strong></div></div><div className="detail-field"><span>Department</span><strong>{item.requester_department || "—"}</strong></div><div className="detail-field"><span>Priority</span><strong className="priority-value"><i className={`priority-dot ${item.priority}`} />{item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}</strong></div><div className="detail-field"><span>Response target</span><strong className={overdue ? "overdue-text" : ""}>{overdue ? "Past SLA" : formatDateTime(item.due_at)}</strong></div><div className="detail-field"><span>Assigned to</span><strong>{item.assignee_name || "Unassigned"}</strong></div>{staff && <><div className="detail-side-title manage-title">MANAGE REQUEST</div><label className="manage-label">Update status<select value={item.status} onChange={(event) => onUpdate({ status: event.target.value }, "Request status updated.")}><option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting">Waiting</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></label><label className="manage-label">Assign to<select value={item.assigned_to || ""} onChange={(event) => onUpdate({ assignedTo: event.target.value || null }, "Request assignment updated.")}><option value="">Unassigned</option>{agents.map((agent) => <option value={agent.id} key={agent.id}>{agent.name}</option>)}</select></label></>}</aside></div></Modal>;
}

function Modal({ children, onClose, wide }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true">{children}</section></div>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
