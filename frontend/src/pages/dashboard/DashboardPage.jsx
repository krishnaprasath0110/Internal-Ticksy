import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import {
  Activity,
  CircleDot,
  Clock,
  CheckCircle2,
  Check,
  AlertOctagon,
  RefreshCw,
  BarChart3,
  ListFilter,
  ArrowUpRight,
} from 'lucide-react';
import { ticketService } from '../../services/ticket';
import { userService } from '../../services/user';
import { dashboardService } from '../../services/dashboard';
import { useAuth } from '../../context/AuthContext';
import { ROLES, isGlobalViewer, isDepartmentManager } from '../../utils/roles';
import OpenTicketPeopleStack from '../../components/tickets/OpenTicketPeopleStack';
import AgentsList from '../../components/dashboard/AgentsList';
import AgentMetrics from '../../components/dashboard/AgentMetrics';
import ResolutionTimeMetrics from '../../components/dashboard/ResolutionTimeMetrics';
import PriorityMetrics from '../../components/dashboard/PriorityMetrics';
import FRTMetrics from '../../components/dashboard/FRTMetrics';
import ClosureSlaHealth from '../../components/dashboard/ClosureSlaHealth';
import AgentActiveTicketBreakdown from '../../components/dashboard/AgentActiveTicketBreakdown';
import AgentQueueSection from '../../components/dashboard/AgentQueueSection';

const KpiCard = ({ title, count, subtitle, icon: Icon, iconBg, iconColor, gradient, to }) => (
  <Link to={to} className="block group">
    <div
      className={`h-full rounded-2xl border border-slate-200/80 dark:border-zinc-800 ${
        gradient || 'bg-white dark:bg-zinc-900'
      } p-5 sm:p-6 shadow-card transition-all duration-200 group-hover:shadow-card-hover group-hover:-translate-y-0.5 group-hover:border-slate-300/90 dark:group-hover:border-zinc-700`}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{title}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-subtle ${iconBg}`}>
          <Icon className={`h-4 w-4 ${iconColor}`} strokeWidth={1.8} />
        </span>
      </div>
      <div className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {count}
      </div>
      {subtitle && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 dark:text-zinc-500">
          <span>{subtitle}</span>
          <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      )}
    </div>
  </Link>
);

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ticketCounts, setTicketCounts] = useState({
    total: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
    not_applicable: 0,
    delayed: 0,
    delayed_open: 0,
    delayed_in_progress: 0,
    delayed_closed: 0,
  });
  const [recentTickets, setRecentTickets] = useState([]);
  const [agents, setAgents] = useState([]);
  const [openPeople, setOpenPeople] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mainTab, setMainTab] = useState('dashboard');
  const [ticketTab, setTicketTab] = useState('overview');
  const [agentDashboardData, setAgentDashboardData] = useState(null);
  const [loadingAgentData, setLoadingAgentData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [recentTicketsLoaded, setRecentTicketsLoaded] = useState(false);
  const [selectedDepartmentFilter, setSelectedDepartmentFilter] = useState('all');

  const agentOnlyList = useMemo(
    () => (agents || []).filter((a) => a?.role?.name === ROLES.AGENT),
    [agents]
  );

  const departmentOptions = useMemo(() => {
    const map = new Map();
    agentOnlyList.forEach((a) => {
      const deptName = a?.department?.name || (a?.is_initial_agent ? 'Initial Support Group' : 'Unassigned');
      const key = a?.department_id ? String(a.department_id) : a?.is_initial_agent ? 'initial' : 'unassigned';
      if (!map.has(key)) map.set(key, deptName);
    });
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [agentOnlyList]);

  const filteredAgents = useMemo(() => {
    if (selectedDepartmentFilter === 'all') return agentOnlyList;
    if (selectedDepartmentFilter === 'initial') return agentOnlyList.filter((a) => !a?.department_id && a?.is_initial_agent);
    if (selectedDepartmentFilter === 'unassigned') return agentOnlyList.filter((a) => !a?.department_id && !a?.is_initial_agent);
    return agentOnlyList.filter((a) => String(a?.department_id) === String(selectedDepartmentFilter));
  }, [agentOnlyList, selectedDepartmentFilter]);

  const fetchTicketCounts = useCallback(async () => {
    try {
      const countsData = await dashboardService.getDashboardTicketCounts({});
      if (!countsData) return;
      setTicketCounts((prev) => {
        const keys = Object.keys(countsData);
        if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === countsData[k])) {
          return prev;
        }
        return countsData;
      });
    } catch (err) {
      console.error('Error fetching ticket counts:', err);
    }
  }, []);

  const fetchOpenPeople = useCallback(async () => {
    try {
      const rows = await dashboardService.getAgentOpenTicketAgeingMetrics();
      if (Array.isArray(rows)) {
        const mapped = rows
          .filter((r) => (r.total_active || r.open || 0) > 0)
          .map((r) => ({
            id: r.agent_id,
            name: r.agent_name,
            email: '',
            openCount: r.total_active ?? r.open ?? 0,
          }));
        setOpenPeople((prev) => {
          if (
            prev.length === mapped.length &&
            prev.every(
              (p, i) =>
                p.id === mapped[i].id &&
                p.name === mapped[i].name &&
                p.openCount === mapped[i].openCount
            )
          ) {
            return prev;
          }
          return mapped;
        });
      }
    } catch {
      // silent
    }
  }, []);

  const fetchAgentDashboard = useCallback(async (agentId, { silent = false } = {}) => {
    if (!agentId) return;
    try {
      if (!silent) setLoadingAgentData(true);
      const data = await ticketService.getAgentDashboard(agentId, {});
      setAgentDashboardData((prev) => {
        if (!silent || !prev || !data) return data;
        const prevTickets = prev.tickets || [];
        const nextTickets = data.tickets || [];
        const ticketsSame =
          prevTickets.length === nextTickets.length &&
          prevTickets.every(
            (t, i) =>
              t.id === nextTickets[i]?.id &&
              t.updated_at === nextTickets[i]?.updated_at &&
              t.status?.id === nextTickets[i]?.status?.id
          );
        const catsSame =
          JSON.stringify(prev.category_breakdown || []) ===
          JSON.stringify(data.category_breakdown || []);
        return ticketsSame && catsSame ? prev : data;
      });
    } catch (err) {
      if (!silent) console.error('Failed to fetch agent dashboard:', err);
    } finally {
      if (!silent) setLoadingAgentData(false);
    }
  }, []);

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      let agentsPromise = Promise.resolve([]);

      if (isGlobalViewer(user)) {
        agentsPromise = userService.getUsers();
      } else if (isDepartmentManager(user) && user?.department_id) {
        agentsPromise = userService.getUsers({ department_id: Number(user.department_id) });
      }

      const [countsData, agentsData] = await Promise.all([
        dashboardService.getDashboardTicketCounts({}),
        agentsPromise,
      ]);

      const activeAgents = (agentsData || []).filter((a) => a.is_active !== false);
      if (countsData) setTicketCounts(countsData);
      setAgents(activeAgents);
      setError(null);
    } catch (err) {
      setError(err?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    fetchData();
    fetchOpenPeople();
    if (user.role?.name === ROLES.AGENT) fetchAgentDashboard(user.id, { silent: false });

    const runSilent = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchTicketCounts();
      fetchOpenPeople();
      if (user.role?.name === ROLES.AGENT) fetchAgentDashboard(user.id, { silent: true });
    };

    const intervalId = setInterval(runSilent, 30000);
    const onVisibilityChange = () => {
      if (!document.hidden) runSilent();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [user, fetchData, fetchTicketCounts, fetchOpenPeople, fetchAgentDashboard]);

  useEffect(() => {
    if (selectedAgent) fetchAgentDashboard(selectedAgent.id);
  }, [selectedAgent, fetchAgentDashboard]);

  const fetchRecentTickets = useCallback(async () => {
    if (recentTicketsLoaded) return;
    try {
      const data = await ticketService.getTicketsPaginated({ page: 1, page_size: 10 });
      setRecentTickets(data.tickets || []);
      setRecentTicketsLoaded(true);
    } catch (err) {
      console.error('Error fetching recent tickets:', err);
    }
  }, [recentTicketsLoaded]);

  useEffect(() => {
    if (mainTab === 'tickets') fetchRecentTickets();
  }, [mainTab, fetchRecentTickets]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setRecentTicketsLoaded(false);
    await Promise.all([fetchData(), fetchOpenPeople()]);
    if (user?.role?.name === ROLES.AGENT) await fetchAgentDashboard(user.id);
    else if (selectedAgent) await fetchAgentDashboard(selectedAgent.id);
    setRefreshing(false);
  };

  const getDepartmentName = () => user?.user_departments?.[0]?.department?.name || user?.department?.name || '';

  if (loading) {
    return (
      <div className="p-5 sm:p-7 space-y-6 animate-pulse">
        <div className="h-7 w-40 rounded bg-gray-200 dark:bg-gray-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-gray-100 dark:bg-gray-800/70" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 sm:p-8">
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6">
          <h3 className="text-sm font-semibold text-rose-800 dark:text-rose-200">Error Loading Analytics</h3>
          <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={handleRefresh}
            className="btn-black mt-3"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const totalActive = (ticketCounts.open || 0) + (ticketCounts.in_progress || 0);
  const openRecentTickets = recentTickets.filter((t) => t.status?.name === 'open');
  const inProgressRecentTickets = recentTickets.filter((t) => t.status?.name === 'in-progress');
  const canViewOpsAnalytics = isGlobalViewer(user) || isDepartmentManager(user);

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="px-4 py-5 sm:px-7 sm:py-6 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
            Analytics
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Live helpdesk volume, SLA aging, and team workload
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-950 p-0.5">
            <button
              type="button"
              onClick={() => setMainTab('dashboard')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mainTab === 'dashboard'
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-subtle'
                  : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Overview
            </button>
            <button
              type="button"
              onClick={() => setMainTab('tickets')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                mainTab === 'tickets'
                  ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-subtle'
                  : 'text-gray-500 hover:text-gray-900 dark:text-gray-400'
              }`}
            >
              <ListFilter className="h-3.5 w-3.5" />
              Recent Tickets
            </button>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh metrics"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Spacious 5-6 People Strip */}
      {openPeople.length > 0 && (
        <OpenTicketPeopleStack
          people={openPeople}
          onSelectPerson={(id) => id && navigate(`/tickets?agent_id=${id}&status=open,in-progress`)}
          maxVisible={6}
          label="Open with"
        />
      )}

      {mainTab === 'dashboard' ? (
        <div className="space-y-6">
          {/* Spacious 3-column KPI Grid (never cramped 6-in-a-row) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <KpiCard
              title="Total Active"
              count={totalActive}
              subtitle="Open + In Progress"
              icon={Activity}
              iconBg="bg-slate-100 dark:bg-zinc-800"
              iconColor="text-slate-700 dark:text-zinc-200"
              gradient="bg-gradient-to-br from-white via-white to-slate-50/95 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-800/70"
              to="/tickets?status=open,in-progress"
            />
            <KpiCard
              title="Open Tickets"
              count={ticketCounts.open || 0}
              subtitle="Awaiting action or triage"
              icon={CircleDot}
              iconBg="bg-emerald-50 dark:bg-emerald-950/60"
              iconColor="text-emerald-600 dark:text-emerald-400"
              gradient="bg-gradient-to-br from-white via-white to-emerald-50/55 dark:from-zinc-900 dark:via-zinc-900 dark:to-emerald-950/25"
              to="/tickets?status=open"
            />
            <KpiCard
              title="In Progress"
              count={ticketCounts.in_progress || 0}
              subtitle="Currently being worked"
              icon={Clock}
              iconBg="bg-amber-50 dark:bg-amber-950/60"
              iconColor="text-amber-600 dark:text-amber-400"
              gradient="bg-gradient-to-br from-white via-white to-amber-50/55 dark:from-zinc-900 dark:via-zinc-900 dark:to-amber-950/25"
              to="/tickets?status=in-progress"
            />
            <KpiCard
              title="Resolved"
              count={ticketCounts.resolved || 0}
              subtitle="Awaiting final confirmation"
              icon={Check}
              iconBg="bg-sky-50 dark:bg-sky-950/60"
              iconColor="text-sky-600 dark:text-sky-400"
              gradient="bg-gradient-to-br from-white via-white to-sky-50/55 dark:from-zinc-900 dark:via-zinc-900 dark:to-sky-950/25"
              to="/tickets?status=resolved"
            />
            <KpiCard
              title="Closed"
              count={ticketCounts.closed || 0}
              subtitle="Completed tickets"
              icon={CheckCircle2}
              iconBg="bg-indigo-50 dark:bg-indigo-950/60"
              iconColor="text-indigo-600 dark:text-indigo-400"
              gradient="bg-gradient-to-br from-white via-white to-indigo-50/45 dark:from-zinc-900 dark:via-zinc-900 dark:to-indigo-950/25"
              to="/tickets?status=closed"
            />

            {/* Spacious Delayed Tickets Card */}
            <div className="h-full rounded-2xl border border-rose-200/80 dark:border-rose-900/70 bg-gradient-to-br from-rose-50/75 via-white to-rose-50/40 dark:from-rose-950/35 dark:via-zinc-900 dark:to-rose-950/20 p-5 sm:p-6 shadow-card">
              <div className="flex items-center justify-between gap-3 mb-3">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Delayed Tickets
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-950/80 shadow-subtle">
                  <AlertOctagon className="h-4 w-4 text-rose-600 dark:text-rose-400" strokeWidth={1.8} />
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Link
                  to="/tickets?delayed=true&status=open"
                  className="rounded-xl border border-rose-200/70 dark:border-rose-900/60 bg-white dark:bg-zinc-900 p-3.5 shadow-subtle hover:border-rose-300 hover:shadow-card transition-all"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Open</div>
                  <div className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {ticketCounts.delayed_open || 0}
                  </div>
                </Link>
                <Link
                  to="/tickets?delayed=true&status=in-progress"
                  className="rounded-xl border border-rose-200/70 dark:border-rose-900/60 bg-white dark:bg-zinc-900 p-3.5 shadow-subtle hover:border-rose-300 hover:shadow-card transition-all"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">In Progress</div>
                  <div className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {ticketCounts.delayed_in_progress || 0}
                  </div>
                </Link>
              </div>
            </div>
          </div>

          {/* 2-Column Analytical Cards: Open Ticket FRT + SLA Health */}
          {canViewOpsAnalytics && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <ResolutionTimeMetrics />
              <ClosureSlaHealth />
            </div>
          )}

          {/* First Response Time Analysis */}
          {canViewOpsAnalytics && <FRTMetrics />}

          {/* 2-Column Agent Active Breakdown + Priority Distribution */}
          {canViewOpsAnalytics && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <AgentActiveTicketBreakdown />
              <PriorityMetrics />
            </div>
          )}

          {/* Organization Agent Workload Inspector */}
          {canViewOpsAnalytics && (
            <div className="surface-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
                    {isGlobalViewer(user)
                      ? 'Organization Agent Workload'
                      : `${getDepartmentName()} Agent Workload`}
                  </h2>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    Select an agent to inspect category breakdown and assigned tickets
                  </p>
                </div>

                {isGlobalViewer(user) && departmentOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedDepartmentFilter('all')}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                        selectedDepartmentFilter === 'all'
                          ? 'bg-[#111827] text-white shadow-sm dark:bg-[#0B0D12] dark:border dark:border-zinc-700'
                          : 'border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      All ({agentOnlyList.length})
                    </button>
                    {departmentOptions.map((dept) => (
                      <button
                        key={dept.key}
                        type="button"
                        onClick={() => setSelectedDepartmentFilter(dept.key)}
                        className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                          selectedDepartmentFilter === dept.key
                            ? 'bg-[#111827] text-white shadow-sm dark:bg-[#0B0D12] dark:border dark:border-zinc-700'
                            : 'border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {dept.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-4 lg:relative border-b lg:border-b-0 lg:border-r border-gray-100 dark:border-gray-800 p-4 sm:p-5 lg:p-0">
                  <div className="lg:absolute lg:inset-0 lg:p-5 flex flex-col">
                    <AgentsList
                      agents={filteredAgents}
                      selectedAgent={selectedAgent}
                      onAgentSelect={setSelectedAgent}
                    />
                  </div>
                </div>
                <div className="lg:col-span-8 lg:min-h-[440px] p-4 sm:p-6 flex flex-col">
                  {selectedAgent ? (
                    loadingAgentData ? (
                      <div className="flex-1 min-h-[220px] animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800/70" />
                    ) : (
                      <div className="space-y-5">
                        <AgentMetrics
                          agent={selectedAgent}
                          tickets={agentDashboardData?.tickets || []}
                          categoryBreakdown={agentDashboardData?.category_breakdown || []}
                        />
                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                              Assigned Tickets ({(agentDashboardData?.tickets || []).length})
                            </span>
                            <Link
                              to={`/tickets?agent_id=${selectedAgent.id}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300"
                            >
                              View All <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                          {(agentDashboardData?.tickets || []).length === 0 ? (
                            <p className="text-xs text-gray-400">
                              No tickets assigned to {selectedAgent.name}.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {(agentDashboardData?.tickets || []).slice(0, 10).map((t) => (
                                <Link
                                  key={t.id}
                                  to={`/tickets/${t.id}`}
                                  className="dialer-row flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 px-4 py-3 hover:bg-slate-50/90 dark:hover:bg-zinc-800/40"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                                      #{t.id} · {t.title}
                                    </div>
                                    <div className="text-[11px] text-gray-400 truncate">
                                      {t.category?.name || 'Uncategorized'}
                                      {t.team?.name ? ` · ${t.team.name}` : ''}
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                                    {t.status?.description || t.status?.name || 'Open'}
                                  </span>
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="flex flex-1 min-h-[220px] items-center justify-center rounded-xl border border-dashed border-gray-200 dark:border-gray-800 text-xs text-gray-400">
                      Select an agent on the left to inspect their workload
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Agent Self View */}
          {user?.role?.name === ROLES.AGENT && (
            <div className="space-y-5">
              <div className="surface-card p-5 sm:p-6">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">
                  My Work Queue Metrics
                </h2>
                {loadingAgentData ? (
                  <div className="h-32 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800/70" />
                ) : (
                  <AgentMetrics
                    agent={user}
                    tickets={agentDashboardData?.tickets || []}
                    categoryBreakdown={agentDashboardData?.category_breakdown || []}
                  />
                )}
              </div>

              <AgentQueueSection
                user={user}
                onTicketClaimed={() => {
                  fetchTicketCounts();
                  fetchAgentDashboard(user.id);
                }}
              />
            </div>
          )}
        </div>
      ) : (
        /* Recent Tickets Tab */
        <div className="surface-card overflow-hidden">
          <div className="flex items-center gap-1 border-b border-gray-100 dark:border-gray-800 px-5 pt-2">
            <button
              type="button"
              onClick={() => setTicketTab('overview')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                ticketTab === 'overview'
                  ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              Open &amp; In Progress
            </button>
            <button
              type="button"
              onClick={() => setTicketTab('all')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                ticketTab === 'all'
                  ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              All Recent
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {ticketTab === 'overview' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <RecentTicketColumn title="Recent Open" tickets={openRecentTickets.slice(0, 5)} />
                <RecentTicketColumn title="Recent In Progress" tickets={inProgressRecentTickets.slice(0, 5)} />
              </div>
            ) : (
              <RecentTicketColumn title="All Recent Tickets" tickets={recentTickets.slice(0, 10)} showStatus />
            )}
          </div>
        </div>
      )}
    </m.div>
  );
};

const RecentTicketColumn = ({ title, tickets, showStatus = false }) => (
  <div className="flex flex-col h-full">
    <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">{title}</h3>
    {tickets.length === 0 ? (
      <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-gray-200 dark:border-gray-800 py-8 text-center text-xs text-gray-400">
        No tickets found
      </div>
    ) : (
      <div className="flex-1 divide-y divide-slate-100 dark:divide-zinc-800 rounded-2xl border border-slate-200/80 dark:border-zinc-800 overflow-hidden">
        {tickets.map((t) => (
          <Link
            key={t.id}
            to={`/tickets/${t.id}`}
            className="dialer-row flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/90 dark:hover:bg-zinc-800/40"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                <span className="font-mono text-gray-400 mr-1.5">#{t.id}</span>
                {t.title}
              </div>
              <div className="mt-0.5 text-[11px] text-gray-400 truncate">{t.description}</div>
            </div>
            {showStatus && (
              <span className="shrink-0 rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-300">
                {t.status?.name || 'open'}
              </span>
            )}
          </Link>
        ))}
      </div>
    )}
  </div>
);

export default DashboardPage;
