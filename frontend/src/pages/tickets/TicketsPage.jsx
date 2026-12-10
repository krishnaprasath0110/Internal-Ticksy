import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import { Download, Plus, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import TicketList from '../../components/tickets/TicketList';
import NewTicketForm from '../../components/tickets/NewTicketForm';
import OpenTicketPeopleStack from '../../components/tickets/OpenTicketPeopleStack';
import { ticketService } from '../../services/ticket';
import { dashboardService } from '../../services/dashboard';
import {
  isGlobalViewer,
  isDepartmentManager,
  isAgent,
  isInitialAgent,
  isWatcher,
  isGeneralManager,
} from '../../utils/roles';

const formatLocalDateYmd = (date) => {
  const y = date.getFullYear();
  const mStr = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${mStr}-${d}`;
};

const resolvePresetDateBounds = (preset) => {
  const now = new Date();
  const todayStr = formatLocalDateYmd(now);
  if (preset === 'today') return { startDate: todayStr, endDate: todayStr };
  if (preset === 'week') {
    const start = new Date(now);
    start.setDate(start.getDate() - 7);
    return { startDate: formatLocalDateYmd(start), endDate: todayStr };
  }
  if (preset === 'month') {
    const start = new Date(now);
    start.setMonth(start.getMonth() - 1);
    return { startDate: formatLocalDateYmd(start), endDate: todayStr };
  }
  return { startDate: '', endDate: '' };
};

const sortTicketsNewestFirst = (list) =>
  [...list].sort((a, b) => {
    const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return (b?.id || 0) - (a?.id || 0);
  });

const hasTicketChanged = (a, b) =>
  !a ||
  !b ||
  a.id !== b.id ||
  a.updated_at !== b.updated_at ||
  a.status?.id !== b.status?.id ||
  a.status?.name !== b.status?.name ||
  a.priority !== b.priority ||
  a.assigned_to?.id !== b.assigned_to?.id ||
  (a.thread_count || a.threads_count || 0) !== (b.thread_count || b.threads_count || 0) ||
  Boolean(a.is_delayed) !== Boolean(b.is_delayed) ||
  Boolean(a.is_archived) !== Boolean(b.is_archived);

const mergeTicketsSilently = (prev, incoming) => {
  const sorted = sortTicketsNewestFirst(incoming);
  const prevById = new Map((prev || []).map((t) => [t.id, t]));
  const next = sorted.map((item) => {
    const existing = prevById.get(item.id);
    return existing && !hasTicketChanged(existing, item) ? existing : item;
  });
  if (next.length === prev.length && next.every((item, i) => item === prev[i])) {
    return prev;
  }
  return next;
};

const toUtcDayBoundIso = (dateStr, isEnd = false) => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (str.includes('T')) return str;
  const parts = str.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return str;
  const [y, month, d] = parts;
  const dt = isEnd
    ? new Date(y, month - 1, d, 23, 59, 59, 999)
    : new Date(y, month - 1, d, 0, 0, 0, 0);
  return dt.toISOString();
};

const TicketsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewTicketForm, setShowNewTicketForm] = useState(false);
  const [selectedTab, setSelectedTab] = useState('All');
  const [filters, setFilters] = useState({ status: '', department: '' });
  const [successMessage, setSuccessMessage] = useState(null);
  const [dateRange, setDateRange] = useState({ startDate: '', endDate: '' });
  const [resolutionTimeFilter, setResolutionTimeFilter] = useState('');
  const [agentIdFilter, setAgentIdFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);
  const [delayedFilter, setDelayedFilter] = useState('');
  const [frtBucketFilter, setFrtBucketFilter] = useState('');
  const [closureSlaFilter, setClosureSlaFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [universityFilter, setUniversityFilter] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');
  const [dateRangeFilter, setDateRangeFilter] = useState('all');
  const [ticketScope, setTicketScope] = useState(() => {
    const p = new URLSearchParams(window.location.search).get('scope');
    return ['initial_triage', 'department_queue', 'assigned_to_me', 'all', 'archived'].includes(p) ? p : 'all';
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalTickets, setTotalTickets] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(20);
  const [openTicketAgents, setOpenTicketAgents] = useState([]);
  const [pendingNewCount, setPendingNewCount] = useState(0);
  const lastKnownTotalRef = useRef(null);

  const handleResolutionFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('resolution_time', value);
      params.delete('ageing');
    } else {
      params.delete('resolution_time');
      params.delete('ageing');
    }
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    setResolutionTimeFilter(value);
  };

  const handlePriorityFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set('priority', value);
    else params.delete('priority');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    setPriorityFilter(value);
  };

  const handleStatusFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set('status', value);
    else params.delete('status');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    setStatusFilter(value);
  };

  const handleDelayedFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set('delayed', value);
    else params.delete('delayed');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    setDelayedFilter(value);
  };

  const clearAllFilters = () => {
    setSelectedTab('All');
    setFilters({ status: '', department: '' });
    setDateRange({ startDate: '', endDate: '' });
    setResolutionTimeFilter('');
    setAgentIdFilter('');
    setPriorityFilter('');
    setDelayedFilter('');
    setFrtBucketFilter('');
    setClosureSlaFilter('');
    setDepartmentFilter('');
    setStatusFilter('');
    window.history.replaceState({}, '', window.location.pathname);
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const resolutionTimeParam = params.get('resolution_time');
    const ageingParam = params.get('ageing');
    const agentIdParam = params.get('agent_id');
    const statusParam = params.get('status');
    const priorityParam = params.get('priority');
    const delayedParam = params.get('delayed');
    const frtBucketParam = params.get('frt_bucket');
    const closureSlaParam = params.get('closure_sla');
    const pageParam = params.get('page');
    const searchParam = params.get('search');
    const departmentParam = params.get('department_id') || params.get('department');
    const categoryParam = params.get('category_id') || params.get('category');
    const batchParam = params.get('batch_id') || params.get('batch');
    const programParam = params.get('program_id') || params.get('program');
    const universityParam = params.get('university_id') || params.get('university');
    const startDateParam = params.get('start_date') || params.get('custom_start_date');
    const endDateParam = params.get('end_date') || params.get('custom_end_date');
    const dateRangeParam = params.get('date_range');
    const scopeParam = params.get('scope');

    setTicketScope(
      scopeParam && ['initial_triage', 'department_queue', 'assigned_to_me', 'all', 'archived'].includes(scopeParam)
        ? scopeParam
        : 'all'
    );
    setCurrentPage(pageParam ? parseInt(pageParam, 10) || 1 : 1);
    setSearchQuery(searchParam || '');
    setDepartmentFilter(departmentParam || '');
    setCategoryFilter(categoryParam || '');
    setBatchFilter(batchParam || '');
    setProgramFilter(programParam || '');
    setUniversityFilter(universityParam || '');
    setAgentIdFilter(agentIdParam || '');

    if (startDateParam || endDateParam) {
      setStartDateFilter(startDateParam || '');
      setEndDateFilter(endDateParam || '');
      setDateRangeFilter(dateRangeParam || 'custom');
    } else if (dateRangeParam && ['today', 'week', 'month'].includes(dateRangeParam)) {
      const bounds = resolvePresetDateBounds(dateRangeParam);
      setStartDateFilter(bounds.startDate);
      setEndDateFilter(bounds.endDate);
      setDateRangeFilter(dateRangeParam);
    } else {
      setStartDateFilter('');
      setEndDateFilter('');
      setDateRangeFilter('all');
    }

    setFrtBucketFilter(frtBucketParam || '');
    setClosureSlaFilter(closureSlaParam || '');
    setResolutionTimeFilter(resolutionTimeParam || ageingParam || '');
    setPriorityFilter(priorityParam || '');
    setDelayedFilter(delayedParam || '');

    if (resolutionTimeParam) {
      const resolvedStatus = statusParam || 'closed';
      setSelectedTab(resolvedStatus);
      setStatusFilter(resolvedStatus);
    } else if (ageingParam) {
      const resolvedStatus = statusParam || 'open';
      setSelectedTab(resolvedStatus);
      setStatusFilter(resolvedStatus);
    } else if (frtBucketParam || closureSlaParam) {
      const resolvedStatus = statusParam || 'open,in-progress';
      setSelectedTab(resolvedStatus);
      setStatusFilter(resolvedStatus);
    } else if (statusParam) {
      setSelectedTab(statusParam);
      setStatusFilter(statusParam);
    } else {
      setSelectedTab('All');
      setStatusFilter('');
    }

    setFilters({ status: statusParam || '', department: '' });
    setIsInitialized(true);
  }, [location.search]);

  useEffect(() => {
    if (!isInitialized) return;
    const params = new URLSearchParams(window.location.search);
    if (currentPage > 1) params.set('page', currentPage.toString());
    else params.delete('page');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }, [currentPage, isInitialized]);

  const fetchOpenTicketAgents = useCallback(async () => {
    try {
      const rows = await dashboardService.getAgentOpenTicketAgeingMetrics();
      if (!Array.isArray(rows)) return;
      const mapped = rows
        .filter((r) => (r.total_active || r.open || 0) > 0)
        .map((r) => ({
          id: r.agent_id,
          name: r.agent_name,
          email: '',
          openCount: r.total_active ?? r.open ?? 0,
        }));
      setOpenTicketAgents((prev) => {
        if (
          prev.length === mapped.length &&
          prev.every(
            (p, idx) =>
              p.id === mapped[idx].id &&
              p.name === mapped[idx].name &&
              p.openCount === mapped[idx].openCount
          )
        ) {
          return prev;
        }
        return mapped;
      });
    } catch {
      // silent non-critical refresh
    }
  }, []);

  // Fetch active agents with open tickets for the 5-6 person avatar strip
  useEffect(() => {
    fetchOpenTicketAgents();
  }, [fetchOpenTicketAgents]);

  const fetchTickets = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const params = { page: currentPage, page_size: pageSize };
      if (ticketScope && ticketScope !== 'all') params.scope = ticketScope;
      if (agentIdFilter) params.agent_id = agentIdFilter;
      if (priorityFilter) params.priority = priorityFilter;
      if (delayedFilter === 'true') params.delayed = 'true';
      if (frtBucketFilter) params.frt_bucket = frtBucketFilter;
      if (closureSlaFilter) params.closure_sla = closureSlaFilter;
      if (statusFilter) params.status = statusFilter;

      if (resolutionTimeFilter) {
        if (selectedTab === 'open' || statusFilter === 'open') {
          params.ageing = resolutionTimeFilter;
          params.status = 'open';
        } else if (selectedTab === 'closed' || statusFilter === 'closed') {
          params.resolution_time_range = resolutionTimeFilter;
          params.status = 'closed';
        }
      }

      if (selectedTab !== 'All' && !statusFilter && !resolutionTimeFilter) {
        params.status = selectedTab;
      }

      if (filters.status) params.status = filters.status;
      if (filters.department) params.department_id = filters.department;
      if (dateRange.startDate) params.start_date = dateRange.startDate;
      if (dateRange.endDate) params.end_date = dateRange.endDate;
      if (searchQuery) params.search = searchQuery;
      if (departmentFilter) params.department_id = departmentFilter;
      if (categoryFilter) params.category_id = categoryFilter;
      if (batchFilter) params.batch_id = batchFilter;
      if (programFilter) params.program_id = programFilter;
      if (universityFilter) params.university_id = universityFilter;
      if (startDateFilter) params.start_date = toUtcDayBoundIso(startDateFilter, false);
      if (endDateFilter) params.end_date = toUtcDayBoundIso(endDateFilter, true);

      const data = await ticketService.getTicketsPaginated(params);
      const incoming = data.tickets || [];
      const incomingTotal = data.total || 0;
      const incomingTotalPages = data.total_pages || 1;

      if (silent && currentPage > 1) {
        if (lastKnownTotalRef.current !== null && incomingTotal > lastKnownTotalRef.current) {
          setPendingNewCount((prev) => prev + (incomingTotal - lastKnownTotalRef.current));
        }
        lastKnownTotalRef.current = incomingTotal;
        setTotalTickets((prev) => (prev === incomingTotal ? prev : incomingTotal));
        setTotalPages((prev) => (prev === incomingTotalPages ? prev : incomingTotalPages));
        return;
      }

      lastKnownTotalRef.current = incomingTotal;
      if (currentPage === 1) setPendingNewCount(0);

      setTickets((prev) => (silent ? mergeTicketsSilently(prev, incoming) : sortTicketsNewestFirst(incoming)));
      setTotalTickets((prev) => (prev === incomingTotal ? prev : incomingTotal));
      setTotalPages((prev) => (prev === incomingTotalPages ? prev : incomingTotalPages));
    } catch (error) {
      if (!silent) console.error('Error fetching tickets:', error);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [
    currentPage,
    pageSize,
    ticketScope,
    agentIdFilter,
    priorityFilter,
    delayedFilter,
    frtBucketFilter,
    closureSlaFilter,
    statusFilter,
    resolutionTimeFilter,
    selectedTab,
    filters,
    dateRange,
    searchQuery,
    departmentFilter,
    categoryFilter,
    batchFilter,
    programFilter,
    universityFilter,
    startDateFilter,
    endDateFilter,
  ]);

  useEffect(() => {
    if (!isInitialized) return undefined;
    fetchTickets({ silent: false });

    const runSilentSync = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchTickets({ silent: true });
      fetchOpenTicketAgents();
    };

    const intervalId = setInterval(runSilentSync, 30000);
    const onVisibilityChange = () => {
      if (!document.hidden) runSilentSync();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isInitialized, fetchTickets, fetchOpenTicketAgents]);

  const handleNewTicket = async (ticketData) => {
    const response = await ticketService.createTicket(ticketData);
    await fetchTickets();
    setShowNewTicketForm(false);
    setSuccessMessage({
      ticketId: response?.id || response?.data?.id,
      title: (typeof ticketData?.get === 'function' ? ticketData.get('title') : ticketData?.title) || 'New Ticket',
    });
    setTimeout(() => setSuccessMessage(null), 5000);
  };

  const handleSearchChange = (value) => {
    setSearchQuery(value);
    setCurrentPage(1);
    const params = new URLSearchParams(window.location.search);
    if (value) params.set('search', value);
    else params.delete('search');
    params.delete('page');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  const handleTicketListFilterChange = (filterObj) => {
    const { department, category, batch, program, university, agent_id, start_date, end_date, date_range } = filterObj;
    if (department !== undefined) setDepartmentFilter(department);
    if (category !== undefined) setCategoryFilter(category);
    if (batch !== undefined) setBatchFilter(batch);
    if (program !== undefined) setProgramFilter(program);
    if (university !== undefined) setUniversityFilter(university);
    if (agent_id !== undefined) setAgentIdFilter(agent_id);
    if (date_range !== undefined) setDateRangeFilter(date_range || 'all');
    if (start_date !== undefined) setStartDateFilter(start_date);
    if (end_date !== undefined) setEndDateFilter(end_date);
    setCurrentPage(1);
  };

  const handleSelectOpenPerson = (agentId) => {
    setAgentIdFilter(agentId);
    setCurrentPage(1);
    const params = new URLSearchParams(window.location.search);
    if (agentId) params.set('agent_id', agentId);
    else params.delete('agent_id');
    params.delete('page');
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  const handlePriorityUpdated = useCallback((ticketId, nextPriority) => {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, priority: nextPriority } : t))
    );
  }, []);

  // Fallback to people derived from loaded open tickets if dashboard list is empty
  const openPeopleForStack = useMemo(() => {
    if (openTicketAgents.length > 0) return openTicketAgents;
    const map = new Map();
    tickets.forEach((t) => {
      const st = (t.status?.name || '').toLowerCase();
      if ((st === 'open' || st === 'in-progress') && t.assigned_to?.id) {
        const existing = map.get(t.assigned_to.id);
        if (existing) existing.openCount += 1;
        else {
          map.set(t.assigned_to.id, {
            id: t.assigned_to.id,
            name: t.assigned_to.name,
            email: t.assigned_to.email,
            openCount: 1,
          });
        }
      }
    });
    return [...map.values()];
  }, [openTicketAgents, tickets]);

  const isGlobal = isGlobalViewer(user);
  const isInitial = isInitialAgent(user);
  const canViewArchived = Boolean(user && (isGlobal || isDepartmentManager(user)));
  const canCreate = !isWatcher(user) && !isGeneralManager(user);

  useEffect(() => {
    if (user && ticketScope === 'archived' && !canViewArchived) {
      setTicketScope('all');
    } else if (user && ticketScope === 'assigned_to_me' && !isAgent(user)) {
      setTicketScope('all');
    }
  }, [user, ticketScope, canViewArchived]);

  const scopeTabs = [
    ...(isGlobal || isInitial ? [{ key: 'initial_triage', label: 'Unassigned' }] : []),
    ...((isGlobal || isInitial || isDepartmentManager(user) || (isAgent(user) && user?.department_id))
      ? [{ key: 'department_queue', label: 'Dept Queue' }]
      : []),
    ...(isAgent(user)
      ? [{ key: 'assigned_to_me', label: 'My open' }]
      : []),
    { key: 'all', label: 'All' },
    ...(canViewArchived ? [{ key: 'archived', label: 'Archived' }] : []),
  ];

  const viewTitle = useMemo(() => {
    if (delayedFilter === 'true') return 'Delayed';
    if (ticketScope === 'initial_triage') return 'Unassigned';
    if (ticketScope === 'department_queue') return 'Department Queue';
    if (ticketScope === 'assigned_to_me') return 'My open';
    if (ticketScope === 'archived') return 'Archive';
    if (statusFilter === 'open') return 'Open';
    if (statusFilter === 'in-progress') return 'In Progress';
    if (statusFilter === 'resolved') return 'Resolved';
    if (statusFilter === 'closed') return 'Closed';
    if (statusFilter === 'not-applicable') return 'Not Applicable';
    return 'All';
  }, [delayedFilter, ticketScope, statusFilter]);

  const exportCsv = () => {
    if (!tickets.length) return;
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['ID', 'Title', 'Status', 'Priority', 'Category', 'Requester', 'Requester Dept', 'Assigned To', 'Delayed', 'Archived', 'Created At'];
    const rows = tickets.map((t) => [
      t.id,
      t.title,
      t.status?.description || t.status?.name || '',
      t.priority || '',
      t.category?.name || '',
      t.created_by?.name || t.sender_name || '',
      t.created_by?.department_name || '',
      t.assigned_to?.name || 'Unassigned',
      t.is_delayed ? 'Yes' : 'No',
      t.is_archived ? 'Yes' : 'No',
      t.created_at || '',
    ]);
    const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ticksy_tickets_${ticketScope}_page${currentPage}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="px-4 py-5 sm:px-7 sm:py-6"
    >
      {successMessage && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Ticket #{successMessage.ticketId} &ldquo;{successMessage.title}&rdquo; created successfully.
          </span>
        </div>
      )}

      {showNewTicketForm ? (
        <NewTicketForm
          onSubmit={handleNewTicket}
          onCancel={() => {
            setShowNewTicketForm(false);
            navigate('/tickets');
          }}
        />
      ) : (
        <>
          {/* Header Row matching ticket-ui.jpg */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
              {viewTitle}
            </h1>

            <div className="flex items-center gap-2">
              {isGlobal && tickets.length > 0 && (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="btn-secondary"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
              )}
              {canCreate && (
                <button
                  type="button"
                  onClick={() => setShowNewTicketForm(true)}
                  className="btn-black lg:hidden"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Ticket
                </button>
              )}
            </div>
          </div>

          {/* Spacious 5–6 People Handling Open Tickets Strip */}
          {ticketScope !== 'archived' && openPeopleForStack.length > 0 && (
            <div className="mb-4">
              <OpenTicketPeopleStack
                people={openPeopleForStack}
                activePersonId={agentIdFilter}
                onSelectPerson={handleSelectOpenPerson}
                maxVisible={6}
                label="Open with"
              />
            </div>
          )}

          {/* Mobile/Compact Queue Tabs (Desktop already has the clean left Sidebar) */}
          <div className="mb-3 flex flex-wrap gap-1.5 lg:hidden">
            {scopeTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setTicketScope(tab.key);
                  setCurrentPage(1);
                  const params = new URLSearchParams(window.location.search);
                  if (tab.key && tab.key !== 'all') params.set('scope', tab.key);
                  else params.delete('scope');
                  const qs = params.toString();
                  window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
                }}
                className={
                  ticketScope === tab.key
                    ? 'btn-black !px-2.5 !py-1'
                    : 'btn-secondary !px-2.5 !py-1'
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          {ticketScope === 'archived' && canViewArchived && (
            <div className="mb-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-800/50 px-3.5 py-2 text-xs text-gray-600 dark:text-gray-300">
              {isGlobal
                ? 'Showing archived tickets across all departments. Records are preserved and can still be reopened.'
                : 'Showing archived tickets for your department only.'}
            </div>
          )}

          {pendingNewCount > 0 && currentPage > 1 && (
            <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/80 dark:bg-sky-950/40 px-3.5 py-2 text-xs text-sky-800 dark:text-sky-200">
              <span>
                {pendingNewCount} new {pendingNewCount === 1 ? 'ticket' : 'tickets'} arrived.
              </span>
              <button
                type="button"
                onClick={() => {
                  setPendingNewCount(0);
                  setCurrentPage(1);
                }}
                className="font-semibold underline hover:no-underline"
              >
                View newest at top
              </button>
            </div>
          )}

          <TicketList
            loading={loading}
            tickets={tickets}
            isArchivedView={ticketScope === 'archived'}
            resolutionTimeFilter={resolutionTimeFilter}
            priorityFilterValue={priorityFilter}
            agentIdFilter={agentIdFilter}
            syncedDepartmentFilter={departmentFilter}
            syncedCategoryFilter={categoryFilter}
            syncedBatchFilter={batchFilter}
            syncedProgramFilter={programFilter}
            syncedUniversityFilter={universityFilter}
            syncedDateRangeFilter={dateRangeFilter}
            syncedStartDateFilter={startDateFilter}
            syncedEndDateFilter={endDateFilter}
            statusFilterValue={statusFilter}
            delayedFilterValue={delayedFilter}
            searchValue={searchQuery}
            onSearchChange={handleSearchChange}
            onTicketListFilterChange={handleTicketListFilterChange}
            onResolutionFilterChange={(v) => {
              handleResolutionFilterChange(v);
              setCurrentPage(1);
            }}
            onPriorityFilterChange={(v) => {
              handlePriorityFilterChange(v);
              setCurrentPage(1);
            }}
            onStatusFilterChange={(v) => {
              handleStatusFilterChange(v);
              setCurrentPage(1);
            }}
            onDelayedFilterChange={(v) => {
              handleDelayedFilterChange(v);
              setCurrentPage(1);
            }}
            onPriorityUpdated={handlePriorityUpdated}
            onClearAllFilters={() => {
              clearAllFilters();
              setSearchQuery('');
              setDepartmentFilter('');
              setCategoryFilter('');
              setBatchFilter('');
              setProgramFilter('');
              setUniversityFilter('');
              setAgentIdFilter('');
              setDateRangeFilter('all');
              setStartDateFilter('');
              setEndDateFilter('');
              setCurrentPage(1);
            }}
            serverPagination={{
              currentPage,
              totalPages,
              totalTickets,
              pageSize,
              onPageChange: setCurrentPage,
            }}
          />
        </>
      )}
    </m.div>
  );
};

export default TicketsPage;
