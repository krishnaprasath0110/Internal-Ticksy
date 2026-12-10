import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import { toast } from 'react-toastify';
import {
  Search,
  SlidersHorizontal,
  X,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CornerUpLeft,
  Inbox,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLES, isGlobalViewer, isWatcher } from '../../utils/roles';
import { userService } from '../../services/user';
import { getDepartments } from '../../services/department';
import { getCategories } from '../../services/category';
import { ticketService } from '../../services/ticket';
import Avatar from '../common/Avatar';

const STATUS_DOT = {
  open: { label: 'Open', dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/60' },
  'in-progress': { label: 'In Progress', dot: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-950/60' },
  resolved: { label: 'Resolved', dot: 'bg-blue-500', text: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/60' },
  closed: { label: 'Closed', dot: 'bg-gray-400', text: 'text-gray-600 dark:text-gray-300', bg: 'bg-gray-100 dark:bg-gray-800' },
  'not-applicable': { label: 'N/A', dot: 'bg-gray-400', text: 'text-gray-600 dark:text-gray-400', bg: 'bg-gray-100 dark:bg-gray-800' },
};

const PRIORITY_META = {
  low: { label: 'Low', icon: ArrowDown, color: 'text-emerald-600 dark:text-emerald-400' },
  medium: { label: 'Medium', icon: null, color: 'text-gray-600 dark:text-gray-300' },
  high: { label: 'High', icon: ArrowUp, color: 'text-rose-600 dark:text-rose-400' },
};

function formatShortAge(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

const PriorityCell = ({ ticket, canEdit, onPriorityUpdated }) => {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const current = (ticket.priority || 'low').toLowerCase();
  const meta = PRIORITY_META[current] || PRIORITY_META.low;
  const Icon = meta.icon;

  const handleSelect = async (e, nextPriority) => {
    e.stopPropagation();
    setOpen(false);
    if (nextPriority === current || saving) return;
    setSaving(true);
    try {
      await ticketService.updateTicketPriority(ticket.id, nextPriority);
      onPriorityUpdated?.(ticket.id, nextPriority);
      toast.success(`Ticket #${ticket.id} priority set to ${nextPriority}`);
    } catch (err) {
      toast.error(err?.detail || 'Failed to update priority');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative inline-block" ref={menuRef} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        disabled={!canEdit || saving}
        onClick={(e) => {
          e.stopPropagation();
          if (canEdit) setOpen((prev) => !prev);
        }}
        className={`group/prio inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
          canEdit
            ? 'hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer'
            : 'cursor-default'
        } ${open ? 'bg-gray-100 dark:bg-gray-800' : ''}`}
      >
        {Icon ? (
          <Icon className={`h-3.5 w-3.5 ${meta.color}`} strokeWidth={2.2} />
        ) : (
          <span className="inline-block h-2 w-2 rounded-full bg-gray-400 dark:bg-gray-500 mx-0.5" />
        )}
        <span className="text-gray-800 dark:text-gray-200">{meta.label}</span>
        {canEdit && (
          <ChevronDown
            className={`h-3 w-3 text-gray-400 transition-all duration-150 ${
              open ? 'opacity-100 rotate-180' : 'opacity-0 group-hover/row:opacity-100 group-hover/prio:opacity-100'
            }`}
          />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <m.div
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 mt-1 w-32 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-1 shadow-popover z-30"
          >
            {['low', 'medium', 'high'].map((lvl) => {
              const mItem = PRIORITY_META[lvl];
              const ItemIcon = mItem.icon;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={(e) => handleSelect(e, lvl)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    lvl === current
                      ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800/70'
                  }`}
                >
                  {ItemIcon ? (
                    <ItemIcon className={`h-3.5 w-3.5 ${mItem.color}`} strokeWidth={2.2} />
                  ) : (
                    <span className="inline-block h-2 w-2 rounded-full bg-gray-400 mx-0.5" />
                  )}
                  <span>{mItem.label}</span>
                </button>
              );
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const TicketRow = React.memo(({ ticket, index = 0, canEditPriority, onSelectTicket, onPriorityUpdated }) => {
  const statusKey = (ticket.status?.name || 'open').toLowerCase();
  const statusMeta = STATUS_DOT[statusKey] || STATUS_DOT.open;
  const senderDisplay = ticket.created_by?.name || ticket.sender_name || ticket.sender_email || 'External Sender';
  const senderEmailDisplay = ticket.created_by?.email || ticket.sender_email || '';
  const hasReplies = (ticket.thread_count || ticket.threads_count || 0) > 0;

  return (
    <m.tr
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.16,
        delay: Math.min(index * 0.012, 0.14),
        ease: [0.16, 1, 0.3, 1],
      }}
      onClick={() => onSelectTicket(ticket.id)}
      className="dialer-row group/row cursor-pointer border-b border-slate-100 dark:border-zinc-800/80 hover:bg-slate-50/90 dark:hover:bg-zinc-800/40"
    >
      {/* Customer / Requester (matches ticket-ui.jpg) */}
      <td className="py-3.5 pl-4 pr-3 sm:pl-6 whitespace-nowrap">
        <div className="flex items-center gap-3">
          <Avatar name={senderDisplay} email={senderEmailDisplay} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[165px]">
                {senderDisplay}
              </span>
              <span className="text-[11px] font-mono text-gray-400 tabular-nums">#{ticket.id}</span>
            </div>
            <div className="text-xs text-gray-400 dark:text-gray-500 truncate max-w-[200px]">
              {senderEmailDisplay || ticket.created_by?.department_name || 'Internal'}
            </div>
          </div>
        </div>
      </td>

      {/* Subject */}
      <td className="py-3.5 px-3 max-w-[360px]">
        <div className="flex items-center gap-1.5">
          {hasReplies && <CornerUpLeft className="h-3.5 w-3.5 text-gray-400 shrink-0" />}
          <span className="text-[13px] font-medium text-gray-800 dark:text-gray-100 truncate">
            {ticket.title}
          </span>
          {ticket.is_delayed && (
            <span className="shrink-0 rounded-full bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
              Delayed
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400 dark:text-gray-500 truncate">
          <span>{ticket.department?.name || (ticket.routing_stage === 'initial_triage' ? 'Initial Triage' : 'Unassigned')}</span>
          {ticket.category?.name && (
            <>
              <span>·</span>
              <span className="truncate">{ticket.category.name}</span>
            </>
          )}
        </div>
      </td>

      {/* Priority with inline hover dropdown */}
      <td className="py-3.5 px-3 whitespace-nowrap">
        <PriorityCell
          ticket={ticket}
          canEdit={canEditPriority}
          onPriorityUpdated={onPriorityUpdated}
        />
      </td>

      {/* Status */}
      <td className="py-3.5 px-3 whitespace-nowrap">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusMeta.bg} ${statusMeta.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
          {statusMeta.label}
        </span>
      </td>

      {/* Owner & Age */}
      <td className="py-3.5 pl-3 pr-4 sm:pr-6 whitespace-nowrap">
        <div className="flex items-center justify-between gap-3">
          {ticket.assigned_to ? (
            <div className="inline-flex items-center gap-2 min-w-0" title={ticket.assigned_to.email}>
              <Avatar name={ticket.assigned_to.name} email={ticket.assigned_to.email} size="xs" />
              <span className="text-xs font-medium text-gray-700 dark:text-gray-300 max-w-[120px] truncate">
                {ticket.assigned_to.name}
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
              {ticket.department?.name ? 'Queue' : 'Triage'}
            </span>
          )}
          <span className="text-xs text-slate-400 dark:text-zinc-500 tabular-nums shrink-0 text-right"
            title={ticket.created_at ? new Date(ticket.created_at).toLocaleString('en-IN') : ''}
          >
            {formatShortAge(ticket.created_at)}
          </span>
        </div>
      </td>
    </m.tr>
  );
});

TicketRow.displayName = 'TicketRow';

const TicketList = ({
  tickets = [],
  loading = false,
  resolutionTimeFilter = '',
  priorityFilterValue = '',
  agentIdFilter = '',
  syncedDepartmentFilter = '',
  syncedCategoryFilter = '',
  syncedBatchFilter = '',
  syncedProgramFilter = '',
  syncedUniversityFilter = '',
  syncedDateRangeFilter = 'all',
  syncedStartDateFilter = '',
  syncedEndDateFilter = '',
  statusFilterValue = '',
  delayedFilterValue = '',
  searchValue = '',
  onSearchChange = null,
  onTicketListFilterChange = null,
  onResolutionFilterChange = null,
  onPriorityFilterChange = null,
  onStatusFilterChange = null,
  onDelayedFilterChange = null,
  onPriorityUpdated = null,
  onClearAllFilters = null,
  serverPagination = null,
  isArchivedView = false,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEditPriority = !isWatcher(user);
  const handleSelectTicket = useCallback(
    (ticketId) => navigate(`/tickets/${ticketId}${window.location.search}`),
    [navigate]
  );

  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filters, setFilters] = useState({
    status: '',
    department: '',
    category: '',
    assigned_to: '',
    created_by: '',
    batch: '',
    program: '',
    university: '',
    date_range: 'all',
    custom_start_date: '',
    custom_end_date: '',
  });
  const [searchQuery, setSearchQuery] = useState(searchValue || '');
  const debounceRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(serverPagination ? serverPagination.currentPage : 1);
  const [localResolutionFilter, setLocalResolutionFilter] = useState(resolutionTimeFilter);
  const [localPriorityFilter, setLocalPriorityFilter] = useState(priorityFilterValue);
  const [localStatusFilter, setLocalStatusFilter] = useState(statusFilterValue);
  const [localDelayedFilter, setLocalDelayedFilter] = useState(delayedFilterValue);
  const ticketsPerPage = serverPagination ? serverPagination.pageSize : 20;

  const [directoryAgents, setDirectoryAgents] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [allCategoriesList, setAllCategoriesList] = useState([]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDepartments(), getCategories()])
      .then(([depts, cats]) => {
        if (cancelled) return;
        setDepartmentsList(Array.isArray(depts) ? depts : []);
        setAllCategoriesList(Array.isArray(cats) ? cats : []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!serverPagination || !user?.role?.name || user.role.name === ROLES.AGENT) return undefined;
    let cancelled = false;
    userService
      .getUsers({ role: 'agent' })
      .then((list) => {
        if (!cancelled) setDirectoryAgents(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setDirectoryAgents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [serverPagination, user?.role?.name]);

  useEffect(() => {
    if (!serverPagination) return;
    setFilters((prev) => ({
      ...prev,
      department: syncedDepartmentFilter || '',
      category: syncedCategoryFilter || '',
      batch: syncedBatchFilter || '',
      program: syncedProgramFilter || '',
      university: syncedUniversityFilter || '',
      assigned_to: agentIdFilter || '',
      date_range: syncedDateRangeFilter || ((syncedStartDateFilter || syncedEndDateFilter) ? 'custom' : 'all'),
      custom_start_date: syncedStartDateFilter || '',
      custom_end_date: syncedEndDateFilter || '',
    }));
  }, [
    serverPagination,
    syncedDepartmentFilter,
    syncedCategoryFilter,
    syncedBatchFilter,
    syncedProgramFilter,
    syncedUniversityFilter,
    agentIdFilter,
    syncedDateRangeFilter,
    syncedStartDateFilter,
    syncedEndDateFilter,
  ]);

  const mergedAgentOptions = useMemo(() => {
    const map = new Map();
    directoryAgents.forEach((a) => {
      if (a?.id != null) map.set(Number(a.id), { id: Number(a.id), name: a.name, email: a.email });
    });
    tickets.forEach((t) => {
      if (t.assigned_to?.id != null) {
        map.set(Number(t.assigned_to.id), { id: Number(t.assigned_to.id), name: t.assigned_to.name, email: t.assigned_to.email });
      }
    });
    return [...map.values()].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [directoryAgents, tickets]);

  const resolveAgentName = useCallback(
    (rawId) => {
      if (!rawId) return '';
      const idNum = parseInt(String(rawId), 10);
      return mergedAgentOptions.find((a) => a.id === idNum)?.name || `Agent #${idNum}`;
    },
    [mergedAgentOptions]
  );

  useEffect(() => {
    setLocalResolutionFilter(resolutionTimeFilter);
    setLocalPriorityFilter(priorityFilterValue);
    setLocalStatusFilter(statusFilterValue);
    setLocalDelayedFilter(delayedFilterValue);
    if (searchValue !== undefined && searchValue !== searchQuery) {
      setSearchQuery(searchValue);
    }
  }, [resolutionTimeFilter, priorityFilterValue, statusFilterValue, delayedFilterValue, searchValue]);

  const handleResolutionFilterChange = (value) => {
    setLocalResolutionFilter(value);
    onResolutionFilterChange?.(value);
  };

  const handlePriorityFilterChange = (value) => {
    setLocalPriorityFilter(value);
    onPriorityFilterChange?.(value);
  };

  const handleStatusFilterChange = (value) => {
    setLocalStatusFilter(value);
    onStatusFilterChange?.(value);
  };

  const formatLocalDate = (d) => {
    const y = d.getFullYear();
    const mStr = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${mStr}-${day}`;
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'department' ? { category: '' } : {}),
      ...(field === 'date_range' && value !== 'custom' ? { custom_start_date: '', custom_end_date: '' } : {}),
    }));

    const params = new URLSearchParams(window.location.search);
    const urlFieldMap = {
      assigned_to: 'agent_id',
      department: 'department_id',
      category: 'category_id',
      custom_start_date: 'start_date',
      custom_end_date: 'end_date',
    };
    const urlField = urlFieldMap[field] || field;
    if (value && value !== 'all') params.set(urlField, value);
    else params.delete(urlField);
    if (field === 'department') params.delete('category_id');
    if (field === 'date_range' && value !== 'custom') {
      params.delete('start_date');
      params.delete('end_date');
    }
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `${window.location.pathname}?${qs}` : window.location.pathname);

    if (onTicketListFilterChange && serverPagination) {
      const filterMap = {
        department: 'department',
        category: 'category',
        assigned_to: 'agent_id',
      };
      if (filterMap[field]) {
        const updatePayload = { [filterMap[field]]: value || '' };
        if (field === 'department') updatePayload.category = '';
        onTicketListFilterChange(updatePayload);
      }
      if (field === 'date_range') {
        const now = new Date();
        const todayStr = formatLocalDate(now);
        if (value === 'today') {
          onTicketListFilterChange({ date_range: 'today', start_date: todayStr, end_date: todayStr });
        } else if (value === 'week') {
          const weekStart = new Date(now);
          weekStart.setDate(weekStart.getDate() - 7);
          onTicketListFilterChange({ date_range: 'week', start_date: formatLocalDate(weekStart), end_date: todayStr });
        } else if (value === 'month') {
          const monthStart = new Date(now);
          monthStart.setMonth(monthStart.getMonth() - 1);
          onTicketListFilterChange({ date_range: 'month', start_date: formatLocalDate(monthStart), end_date: todayStr });
        } else if (value === 'custom') {
          onTicketListFilterChange({
            date_range: 'custom',
            start_date: filters.custom_start_date || '',
            end_date: filters.custom_end_date || '',
          });
        } else {
          onTicketListFilterChange({ date_range: 'all', start_date: '', end_date: '' });
        }
      }
      if (field === 'custom_start_date') onTicketListFilterChange({ date_range: 'custom', start_date: value || '' });
      if (field === 'custom_end_date') onTicketListFilterChange({ date_range: 'custom', end_date: value || '' });
    }
  };

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (onSearchChange) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => onSearchChange(value), 350);
    }
  };

  const activeFilterCount = [
    filters.department,
    filters.category,
    filters.assigned_to,
    localStatusFilter,
    localPriorityFilter,
    localResolutionFilter,
    localDelayedFilter,
    filters.date_range !== 'all' ? filters.date_range : '',
  ].filter(Boolean).length;

  const hasAnyFilter = Boolean(searchQuery || activeFilterCount > 0);

  const clearAll = () => {
    setSearchQuery('');
    setFilters({
      status: '',
      department: '',
      category: '',
      assigned_to: '',
      created_by: '',
      batch: '',
      program: '',
      university: '',
      date_range: 'all',
      custom_start_date: '',
      custom_end_date: '',
    });
    handleResolutionFilterChange('');
    handlePriorityFilterChange('');
    handleStatusFilterChange('');
    onDelayedFilterChange?.('');
    onSearchChange?.('');
    onClearAllFilters?.();
  };

  const useServerPaging = Boolean(serverPagination);
  const totalPages = useServerPaging ? serverPagination.totalPages : Math.ceil(tickets.length / ticketsPerPage);
  const effectivePage = useServerPaging ? serverPagination.currentPage : currentPage;
  const displayTotal = useServerPaging ? serverPagination.totalTickets : tickets.length;
  const currentTickets = useServerPaging
    ? tickets
    : tickets.slice((effectivePage - 1) * ticketsPerPage, effectivePage * ticketsPerPage);

  const changePage = (page) => {
    if (useServerPaging) serverPagination.onPageChange(page);
    else setCurrentPage(page);
  };

  return (
    <div>
      {/* Minimal Toolbar matching ticket-ui.jpg ("Search tickets" + "Filter" button) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            <input
              type="text"
              placeholder="Search tickets"
              value={searchQuery}
              onChange={handleSearchChange}
              className="input-field !pl-8 !pr-8 !py-1.5 !text-xs !rounded-lg"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  onSearchChange?.('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterDrawerOpen((prev) => !prev)}
            className={
              filterDrawerOpen || activeFilterCount > 0
                ? 'btn-black'
                : 'btn-secondary'
            }
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="ml-0.5 rounded-full bg-white/20 dark:bg-gray-900/20 px-1.5 text-[10px] font-semibold tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {hasAnyFilter && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
            >
              Clear filters
            </button>
          )}
          <span className="text-xs font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
            {displayTotal.toLocaleString()} {displayTotal === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>
      </div>

      {/* Smooth Animated Collapsible Filter Drawer */}
      <AnimatePresence initial={false}>
        {filterDrawerOpen && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="mb-4 rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-gradient-to-b from-slate-50/80 to-white dark:from-zinc-950/60 dark:to-zinc-900 p-4 sm:p-5 shadow-subtle">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">Status</label>
                  <select
                    value={localStatusFilter}
                    onChange={(e) => handleStatusFilterChange(e.target.value)}
                    className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                  >
                    <option value="">All Status</option>
                    <option value="open">Open</option>
                    <option value="in-progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                    <option value="breached">Breached</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Priority</label>
                  <select
                    value={localPriorityFilter}
                    onChange={(e) => handlePriorityFilterChange(e.target.value)}
                    className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                  >
                    <option value="">All Priorities</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                {isGlobalViewer(user) && (
                  <div>
                    <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Department</label>
                    <select
                      value={filters.department}
                      onChange={(e) => handleFilterChange('department', e.target.value)}
                      className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                    >
                      <option value="">All Departments</option>
                      {departmentsList.map((dept) => (
                        <option key={dept.id} value={dept.id}>{dept.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Category</label>
                  <select
                    value={filters.category}
                    onChange={(e) => handleFilterChange('category', e.target.value)}
                    className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                  >
                    <option value="">All Categories</option>
                    {allCategoriesList
                      .filter((c) => !filters.department || String(c.department_id) === String(filters.department))
                      .map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                  </select>
                </div>

                {user?.role?.name !== ROLES.AGENT && (
                  <div>
                    <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Agent</label>
                    <select
                      value={filters.assigned_to}
                      onChange={(e) => handleFilterChange('assigned_to', e.target.value)}
                      className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                    >
                      <option value="">All Agents</option>
                      {mergedAgentOptions.map((ag) => (
                        <option key={ag.id} value={ag.id}>{ag.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">Date Range</label>
                  <select
                    value={filters.date_range}
                    onChange={(e) => handleFilterChange('date_range', e.target.value)}
                    className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                  >
                    <option value="all">All Time</option>
                    <option value="today">Today</option>
                    <option value="week">This Week</option>
                    <option value="month">This Month</option>
                    <option value="custom">Custom Range</option>
                  </select>
                </div>

                {filters.date_range === 'custom' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">From</label>
                      <input
                        type="date"
                        value={filters.custom_start_date}
                        onChange={(e) => handleFilterChange('custom_start_date', e.target.value)}
                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1">To</label>
                      <input
                        type="date"
                        value={filters.custom_end_date}
                        onChange={(e) => handleFilterChange('custom_end_date', e.target.value)}
                        className="w-full rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Active Filter Chips */}
      {hasAnyFilter && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {filters.department && (
            <FilterChip
              label={`Dept: ${departmentsList.find((d) => String(d.id) === String(filters.department))?.name || filters.department}`}
              onRemove={() => handleFilterChange('department', '')}
            />
          )}
          {filters.category && (
            <FilterChip
              label={`Category: ${allCategoriesList.find((c) => String(c.id) === String(filters.category))?.name || filters.category}`}
              onRemove={() => handleFilterChange('category', '')}
            />
          )}
          {filters.assigned_to && (
            <FilterChip
              label={`Agent: ${resolveAgentName(filters.assigned_to)}`}
              onRemove={() => handleFilterChange('assigned_to', '')}
            />
          )}
          {localStatusFilter && (
            <FilterChip label={`Status: ${localStatusFilter}`} onRemove={() => handleStatusFilterChange('')} />
          )}
          {localPriorityFilter && (
            <FilterChip label={`Priority: ${localPriorityFilter}`} onRemove={() => handlePriorityFilterChange('')} />
          )}
          {localDelayedFilter === 'true' && (
            <FilterChip label="Delayed only" onRemove={() => onDelayedFilterChange?.('')} />
          )}
        </div>
      )}

      {/* Minimalist Ticket Table */}
      <div className="overflow-x-auto -mx-4 sm:-mx-7">
        {loading ? (
          <div className="px-4 sm:px-6 divide-y divide-gray-100 dark:divide-gray-800">
            {[...Array(6)].map((_, idx) => (
              <div key={idx} className="flex items-center justify-between py-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-gray-200 dark:bg-gray-800" />
                  <div className="space-y-1.5">
                    <div className="h-3 w-32 rounded bg-gray-200 dark:bg-gray-800" />
                    <div className="h-2.5 w-40 rounded bg-gray-100 dark:bg-gray-800/70" />
                  </div>
                </div>
                <div className="h-3 w-48 rounded bg-gray-200 dark:bg-gray-800 hidden md:block" />
                <div className="h-4 w-16 rounded-full bg-gray-100 dark:bg-gray-800" />
              </div>
            ))}
          </div>
        ) : currentTickets.length === 0 ? (
          <div className="py-16 text-center px-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 text-gray-400">
              <Inbox className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-medium text-gray-900 dark:text-gray-100">
              {isArchivedView ? 'No archived tickets' : 'No tickets found'}
            </h3>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {hasAnyFilter ? 'Try clearing or adjusting your active filters.' : 'Tickets matching this view will appear here.'}
            </p>
          </div>
        ) : (
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <th className="py-2.5 pl-4 pr-3 sm:pl-6 text-left text-xs font-medium text-gray-500 dark:text-gray-400">
                  Requester
                </th>
                <th className="py-2.5 px-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">
                  Subject
                </th>
                <th className="py-2.5 px-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">
                  Priority
                </th>
                <th className="py-2.5 px-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400">
                  Status
                </th>
                <th className="py-2.5 pl-3 pr-4 sm:pr-6 text-left text-xs font-medium text-gray-500 dark:text-gray-400">
                  Owner
                </th>
              </tr>
            </thead>
            <tbody>
              {currentTickets.map((ticket, index) => (
                <TicketRow
                  key={ticket.id}
                  index={index}
                  ticket={ticket}
                  canEditPriority={canEditPriority}
                  onPriorityUpdated={onPriorityUpdated}
                  onSelectTicket={handleSelectTicket}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Minimal Pagination */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-500 dark:text-gray-400">
          <span className="tabular-nums">
            Page {effectivePage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={effectivePage <= 1}
              onClick={() => changePage(Math.max(1, effectivePage - 1))}
              className="btn-secondary !px-2.5 !py-1"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={effectivePage >= totalPages}
              onClick={() => changePage(Math.min(totalPages, effectivePage + 1))}
              className="btn-secondary !px-2.5 !py-1"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const FilterChip = ({ label, onRemove }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-200">
    <span>{label}</span>
    <button
      type="button"
      onClick={onRemove}
      className="rounded-full p-0.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-white transition-colors"
    >
      <X className="h-2.5 w-2.5" />
    </button>
  </span>
);

export default TicketList;
