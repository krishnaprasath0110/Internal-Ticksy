import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import TicketList from '../../components/tickets/TicketList';
import { getStatus } from '../../services/status';
import NewTicketForm from '../../components/tickets/NewTicketForm';
import { ticketService } from '../../services/ticket';
import { getRoles } from '../../services/role';
import { userService } from '../../services/user';
import {
  ROLES,
  isGlobalViewer,
  isDepartmentManager,
  isAgent,
  isInitialAgent,
  isWatcher,
  isGeneralManager,
} from '../../utils/roles';

const formatLocalDateYmd = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const resolvePresetDateBounds = (preset) => {
  const now = new Date();
  const todayStr = formatLocalDateYmd(now);
  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }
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

const toUtcDayBoundIso = (dateStr, isEnd = false) => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (str.includes('T')) return str;
  const parts = str.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return str;
  const [y, m, d] = parts;
  const dt = isEnd
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  return dt.toISOString();
};

const TicketsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [status, setStatus] = useState([]);
  const [roles, setRoles] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewTicketForm, setShowNewTicketForm] = useState(false);
  const [selectedTab, setSelectedTab] = useState('All');
  const [filters, setFilters] = useState({
    status: '',
    department: ''
  });
  const [successMessage, setSuccessMessage] = useState(null);
  const [agents, setAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState('');
  const [dateRange, setDateRange] = useState({
    startDate: '',
    endDate: ''
  });
  const [resolutionTimeFilter, setResolutionTimeFilter] = useState('');
  const [agentIdFilter, setAgentIdFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [priorityFilterUI, setPriorityFilterUI] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);
  const [localResolutionFilter, setLocalResolutionFilter] = useState('');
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
  // Server-side pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalTickets, setTotalTickets] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(20);

  // Handle resolution filter change and update URL
  const handleResolutionFilterChange = (value) => {
    setLocalResolutionFilter(value);
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('resolution_time', value);
      params.delete('ageing');
    } else {
      params.delete('resolution_time');
      params.delete('ageing');
    }
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    setResolutionTimeFilter(value);
  };

  // Handle priority filter change and update URL
  const handlePriorityFilterChange = (value) => {
    setPriorityFilterUI(value);
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('priority', value);
    } else {
      params.delete('priority');
    }
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    setPriorityFilter(value);
  };

  // Handle status filter change and update URL
  const handleStatusFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('status', value);
    } else {
      params.delete('status');
    }
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    setStatusFilter(value);
  };

  // Handle delayed filter change and update URL
  const handleDelayedFilterChange = (value) => {
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('delayed', value);
    } else {
      params.delete('delayed');
    }
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
    setDelayedFilter(value);
  };

  // Clear all filters
  const clearAllFilters = () => {
    setSelectedTab('All');
    setFilters({ status: '', department: '' });
    setSelectedAgent('');
    setDateRange({ startDate: '', endDate: '' });
    setResolutionTimeFilter('');
    setAgentIdFilter('');
    setPriorityFilter('');
    setPriorityFilterUI('');
    setLocalResolutionFilter('');
    setDelayedFilter('');
    setFrtBucketFilter('');
    setClosureSlaFilter('');
    setDepartmentFilter('');
    setStatusFilter('');
    window.history.replaceState({}, '', window.location.pathname);
  };

  // Initialize from URL parameters on mount FIRST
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

    if (scopeParam && ['initial_triage', 'department_queue', 'assigned_to_me', 'all', 'archived'].includes(scopeParam)) {
      setTicketScope(scopeParam);
    }

    // Restore page from URL
    if (pageParam) {
      setCurrentPage(parseInt(pageParam) || 1);
    }
    // Always sync these from URL so list state matches the address bar (and clears when params are removed)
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

    if (resolutionTimeParam || ageingParam || agentIdParam || priorityParam || delayedParam || frtBucketParam || closureSlaParam || statusParam) {
      if (resolutionTimeParam) {
        setResolutionTimeFilter(resolutionTimeParam);
        const resolvedStatus = statusParam || 'closed';
        setSelectedTab(resolvedStatus);
        setStatusFilter(resolvedStatus);
      } else if (ageingParam) {
        setResolutionTimeFilter(ageingParam);
        const resolvedStatus = statusParam || 'open';
        setSelectedTab(resolvedStatus);
        setStatusFilter(resolvedStatus);
      } else if (frtBucketParam) {
        const resolvedStatus = statusParam || 'open,in-progress';
        setSelectedTab(resolvedStatus);
        setStatusFilter(resolvedStatus);
      } else if (closureSlaParam) {
        const resolvedStatus = statusParam || 'open,in-progress';
        setSelectedTab(resolvedStatus);
        setStatusFilter(resolvedStatus);
      } else if (statusParam) {
        setSelectedTab(statusParam);
        setStatusFilter(statusParam);
      }

      if (agentIdParam) {
        setAgentIdFilter(agentIdParam);
      }
      if (priorityParam) {
        setPriorityFilter(priorityParam);
        setPriorityFilterUI(priorityParam);
      }
      if (delayedParam) {
        setDelayedFilter(delayedParam);
      }
      setFilters({ status: '', department: '' });
      setSelectedAgent('');
      setDateRange({ startDate: '', endDate: '' });
    } else if (statusParam) {
      setSelectedTab(statusParam);
      setStatusFilter(statusParam);
      setFilters(prev => ({ ...prev, status: statusParam }));
    }

    setIsInitialized(true);
  }, [location.search]);

  // Sync page to URL whenever it changes
  useEffect(() => {
    if (!isInitialized) return;
    const params = new URLSearchParams(window.location.search);
    if (currentPage > 1) {
      params.set('page', currentPage.toString());
    } else {
      params.delete('page');
    }
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
  }, [currentPage, isInitialized]);

  // Fetch tickets ONLY after initialization
  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    fetchStatus();
    fetchRoles();
    fetchTickets();

    const intervalId = setInterval(() => {
      fetchTickets();
    }, 30000);
    return () => clearInterval(intervalId);
  }, [filters, selectedAgent, dateRange, resolutionTimeFilter, agentIdFilter, priorityFilter, delayedFilter, frtBucketFilter, closureSlaFilter, statusFilter, searchQuery, departmentFilter, categoryFilter, batchFilter, programFilter, universityFilter, startDateFilter, endDateFilter, ticketScope, isInitialized, currentPage]);

  const fetchStatus = async () => {
    try {
      const data = await getStatus();
      setStatus(data);
    } catch (error) {
      console.error('Error fetching status:', error);
    }
  };

  const fetchRoles = async () => {
    try {
      const response = await getRoles();
      setRoles(response);
    } catch (error) {
      console.error('Error fetching roles:', error);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      let params = {
        page: currentPage,
        page_size: pageSize,
      };
      if (ticketScope && ticketScope !== 'all') {
        params.scope = ticketScope;
      }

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
      setTickets(data.tickets || []);
      setTotalTickets(data.total || 0);
      setTotalPages(data.total_pages || 1);
    } catch (error) {
      console.error('Error fetching tickets:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const handleNewTicket = async (ticketData) => {
    try {
      const response = await ticketService.createTicket(ticketData);
      await fetchTickets();
      setShowNewTicketForm(false);
      setSuccessMessage({
        ticketId: response?.id || response?.data?.id,
        title: (typeof ticketData?.get === 'function' ? ticketData.get('title') : ticketData?.title) || 'New Ticket'
      });
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (error) {
      console.error('Error creating ticket:', error);
    }
  };

  const handleCancel = () => {
    setShowNewTicketForm(false);
    navigate('/tickets');
  };

  const handleAgentChange = (event) => {
    setSelectedAgent(event.target.value);
  };

  const handleDateChange = (field) => (event) => {
    setDateRange(prev => ({
      ...prev,
      [field]: event.target.value
    }));
  };

  const resetPage = () => {
    setCurrentPage(1);
  };

  const handleSearchChange = (value) => {
    setSearchQuery(value);
    setCurrentPage(1);
    const params = new URLSearchParams(window.location.search);
    if (value) {
      params.set('search', value);
    } else {
      params.delete('search');
    }
    params.delete('page');
    window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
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

  const filteredTickets = tickets;

  const isGlobal = isGlobalViewer(user);
  const isInitial = isInitialAgent(user);
  const canViewArchived = Boolean(user && (isGlobal || isDepartmentManager(user)));
  const isResolverUser = Boolean(
    user && (isGlobal || isDepartmentManager(user) || isAgent(user))
  );
  const canCreateOrMutate = !isWatcher(user) && !isGeneralManager(user);

  useEffect(() => {
    if (user && ticketScope === 'archived' && !canViewArchived) {
      setTicketScope('all');
    }
  }, [user, ticketScope, canViewArchived]);

  const scopeTabs = [
    ...(isGlobal || isInitial ? [{ key: 'initial_triage', label: 'Initial Triage Queue' }] : []),
    ...((isGlobal || isInitial || isDepartmentManager(user) || (isAgent(user) && user?.department_id))
      ? [{ key: 'department_queue', label: 'Department Queue' }]
      : []),
    ...(isAgent(user) || isDepartmentManager(user) || isGlobal
      ? [{ key: 'assigned_to_me', label: 'Assigned to Me' }]
      : []),
    { key: 'all', label: isGlobal || isInitial ? 'All Organization Tickets' : 'All Accessible Tickets' },
    ...(canViewArchived ? [{ key: 'archived', label: 'Archived Records' }] : []),
  ];

  const exportCsv = () => {
    if (!filteredTickets.length) return;
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['ID', 'Title', 'Status', 'Priority', 'Category', 'Requester', 'Requester Dept', 'Assigned To', 'Delayed', 'Archived', 'Created At'];
    const rows = filteredTickets.map((t) => [
      t.id,
      t.title,
      t.status?.description || t.status?.name || '',
      t.priority || '',
      t.category?.name || '',
      t.created_by?.name || '',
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
    <div className="min-h-screen py-2 sm:py-4 px-0 sm:px-4 lg:px-8">
      <div className="max-w-[1920px] mx-auto">
        <div className="mb-4 sm:mb-6 px-4 sm:px-0">
          {successMessage && (
            <div className="fixed top-4 right-4 bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded z-50">
              <p>
                Ticket #{successMessage.ticketId} &ldquo;{successMessage.title}&rdquo; created successfully!
              </p>
            </div>
          )}
        </div>

        {showNewTicketForm ? (
          <div className="p-4 sm:p-6">
            <NewTicketForm
              onSubmit={handleNewTicket}
              onCancel={handleCancel}
            />
          </div>
        ) : (
          <div>
            {/* Enterprise Queue Tabs */}
            <div className="mb-4 px-4 sm:px-0 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {scopeTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setTicketScope(tab.key);
                      setCurrentPage(1);
                      const params = new URLSearchParams(window.location.search);
                      if (tab.key && tab.key !== 'all') {
                        params.set('scope', tab.key);
                      } else {
                        params.delete('scope');
                      }
                      const qs = params.toString();
                      window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${ticketScope === tab.key
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {isGlobal && filteredTickets.length > 0 && (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 shadow-sm"
                >
                  Export CSV
                </button>
              )}
            </div>

            <div className="mt-2">
              {ticketScope === 'archived' && canViewArchived && (
                <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700 flex items-center justify-between gap-2">
                  <span>
                    {isGlobal
                      ? 'Showing archived tickets across all departments. Records are never deleted and can still be opened or reassigned.'
                      : 'Showing archived tickets for your department only. Records are never deleted and can still be opened or reassigned.'}
                  </span>
                </div>
              )}
              <TicketList
                loading={loading}
                tickets={filteredTickets}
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
                onResolutionFilterChange={(v) => { handleResolutionFilterChange(v); resetPage(); }}
                onPriorityFilterChange={(v) => { handlePriorityFilterChange(v); resetPage(); }}
                onStatusFilterChange={(v) => { handleStatusFilterChange(v); resetPage(); }}
                onDelayedFilterChange={(v) => { handleDelayedFilterChange(v); resetPage(); }}
                onClearAllFilters={() => { clearAllFilters(); setSearchQuery(''); setDepartmentFilter(''); setCategoryFilter(''); setBatchFilter(''); setProgramFilter(''); setUniversityFilter(''); setAgentIdFilter(''); setDateRangeFilter('all'); setStartDateFilter(''); setEndDateFilter(''); resetPage(); }}
                serverPagination={{
                  currentPage,
                  totalPages,
                  totalTickets,
                  pageSize,
                  onPageChange: setCurrentPage,
                }}
              />
              {!loading && filteredTickets.length === 0 && ticketScope !== 'archived' && (
                <div className="bg-white rounded-none sm:rounded-lg shadow-sm overflow-hidden text-center py-12">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No tickets found</h3>
                  <p className="mt-1 text-sm text-gray-500">Get started by creating a new ticket.</p>
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => setShowNewTicketForm(true)}
                      className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                    >
                      <svg className="-ml-1 mr-2 h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                      </svg>
                      New Ticket
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TicketsPage;
