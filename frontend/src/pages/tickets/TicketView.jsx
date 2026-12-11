import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  RotateCcw,
  CheckCircle2,
  ChevronDown,
  ArrowDown,
  ArrowUp,
  Clock,
  GitBranch,
  AlertCircle,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ticketService } from '../../services/ticket';
import { createThread, getThreadsByTicket } from '../../services/thread';
import { getStatus } from '../../services/status';
import { getCategories } from '../../services/category';
import { getDepartments } from '../../services/department';
import { getTeams } from '../../services/team';
import { userService } from '../../services/user';
import {
  ROLES,
  isAdmin,
  isWatcher,
  isGeneralManager,
  isDepartmentManager,
  canReassignCrossDept,
  isInitialAgent,
} from '../../utils/roles';
import Avatar from '../../components/common/Avatar';
import Modal from '../../components/common/Modal';
import TicketThreadSection, { AttachmentList } from '../../components/tickets/TicketThreadSection';
import { formatReplyMessage } from '../../utils/threadTree';

const STATUS_BADGE = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900',
  'in-progress': 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
  resolved: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900',
  closed: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
  'not-applicable': 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
};

const TicketView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reassigning, setReassigning] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [filteredCategories, setFilteredCategories] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [showStatusConfirm, setShowStatusConfirm] = useState(false);
  const [closingReason, setClosingReason] = useState('');
  const [availableAgents, setAvailableAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);

  const [teams, setTeams] = useState([]);
  const [routingMode, setRoutingMode] = useState('agent');
  const [reassignState, setReassignState] = useState({
    departmentId: '',
    teamId: '',
    categoryId: '',
    agentId: '',
  });
  const [showReassignConfirm, setShowReassignConfirm] = useState(false);
  const [reassignmentComment, setReassignmentComment] = useState('');
  const [reassignmentError, setReassignmentError] = useState('');
  const [reopenOnReassign, setReopenOnReassign] = useState(true);
  const [resolveNote, setResolveNote] = useState('');
  const [resolvingDirectly, setResolvingDirectly] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);
  const [activityOpen, setActivityOpen] = useState(false);
  const [routingOpen, setRoutingOpen] = useState(true);
  const [reopeningTicket, setReopeningTicket] = useState(false);
  const [updatingPriority, setUpdatingPriority] = useState(false);
  const [claimingTicket, setClaimingTicket] = useState(false);

  const watcherUser = isWatcher(user);
  const gmUser = isGeneralManager(user);
  const deptManagerUser = isDepartmentManager(user);
  const adminUser = isAdmin(user);
  const isResolverRole = Boolean(
    user && !watcherUser && [ROLES.AGENT, ROLES.DEPARTMENT_MANAGER, ROLES.GENERAL_MANAGER, ROLES.ADMIN].includes(user.role?.name)
  );
  const isInitialUser = Boolean(!watcherUser && isInitialAgent(user));
  const isDeptResolverOrAdmin = Boolean(
    !watcherUser &&
      !gmUser &&
      (adminUser ||
        isInitialUser ||
        (user?.role?.name &&
          ['agent', 'department-manager'].includes(user.role.name) &&
          ((user.department_id && ticket?.department_id === user.department_id) ||
            ticket?.assigned_to?.id === user.id)))
  );
  const canReassignCrossDeptFlag = Boolean(!watcherUser && (canReassignCrossDept(user) || isInitialUser));
  const canReassignTickets = Boolean(
    !watcherUser &&
      (canReassignCrossDept(user) ||
        isInitialUser ||
        (deptManagerUser && user?.department_id && ticket?.department_id === user.department_id))
  );
  const assignedToAnotherAgent = Boolean(
    user?.role?.name === ROLES.AGENT &&
      ticket?.assigned_to?.id &&
      ticket.assigned_to.id !== user.id
  );
  const canUpdateStatus = isDeptResolverOrAdmin && !assignedToAnotherAgent;

  const visibleDepartments = canReassignCrossDeptFlag
    ? departments
    : departments.filter((d) => d.id === user?.department_id);

  const visibleAgents = availableAgents.filter((agent) => {
    if (!agent?.is_active || agent?.role?.name !== ROLES.AGENT) return false;
    if (reassignState.departmentId && String(agent.department_id) !== String(reassignState.departmentId)) {
      return false;
    }
    return true;
  });

  const MAX_FILE_SIZE = 5 * 1024 * 1024;
  const MAX_FILES = 3;
  const allowedStatusNames = ['open', 'in-progress', 'resolved', 'closed'];
  const visibleStatuses = statuses.filter((s) => allowedStatusNames.includes(s.name?.toLowerCase()));
  const isTicketClosed = ['closed', 'resolved'].includes(ticket?.status?.name?.toLowerCase() || '');
  const canClaimTicket = Boolean(
    user?.role?.name === ROLES.AGENT &&
      !ticket?.assigned_to?.id &&
      !isTicketClosed &&
      isDeptResolverOrAdmin
  );

  const fetchThreads = async () => {
    try {
      const data = await getThreadsByTicket(id);
      setThreads(data);
    } catch {
      setError('Failed to load thread history');
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      setError(null);
      setLoading(true);
      try {
        const [ticketData, threadsData, catsData, deptsData, statusData] = await Promise.all([
          ticketService.getTicketById(id),
          getThreadsByTicket(id),
          getCategories(),
          getDepartments(),
          getStatus(),
        ]);
        setTicket(ticketData);
        setThreads(threadsData);
        setCategories(catsData);
        setDepartments(deptsData);
        setStatuses(statusData);
        try {
          const logs = await ticketService.getTicketActivity(id);
          setActivityLogs(Array.isArray(logs) ? logs : []);
        } catch {
          // non-fatal
        }
      } catch {
        setError('Failed to load ticket data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id]);

  useEffect(() => {
    if (!id) return undefined;
    let isMounted = true;
    const silentRefresh = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const [latestTicket, latestThreads] = await Promise.all([
          ticketService.getTicketById(id),
          getThreadsByTicket(id),
        ]);
        if (!isMounted) return;
        if (Array.isArray(latestThreads)) {
          setThreads((prev) =>
            prev.length === latestThreads.length &&
            prev[prev.length - 1]?.id === latestThreads[latestThreads.length - 1]?.id
              ? prev
              : latestThreads
          );
        }
        if (latestTicket) {
          setTicket((prev) =>
            prev &&
            prev.updated_at === latestTicket.updated_at &&
            prev.status?.id === latestTicket.status?.id &&
            prev.priority === latestTicket.priority &&
            prev.assigned_to?.id === latestTicket.assigned_to?.id
              ? prev
              : latestTicket
          );
        }
      } catch {
        // ignore transient errors
      }
    };
    const intervalId = setInterval(silentRefresh, 15000);
    const onVis = () => {
      if (!document.hidden) silentRefresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      isMounted = false;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [id]);

  const fetchDepartmentRoutingOptions = async (departmentId) => {
    if (!departmentId) {
      setAvailableAgents([]);
      setTeams([]);
      return;
    }
    try {
      const [deptUsers, deptTeams] = await Promise.all([
        userService.getUsers({ department_id: Number(departmentId), for_routing: true }),
        getTeams(Number(departmentId), false),
      ]);
      const operational = (deptUsers || []).filter((u) => u.is_active && u.role?.name !== ROLES.WATCHER);
      setAvailableAgents(operational);
      setTeams(Array.isArray(deptTeams) ? deptTeams : []);
    } catch (err) {
      console.error('Error fetching routing options:', err);
    }
  };

  useEffect(() => {
    if (ticket && departments.length > 0) {
      const targetDept = ticket.department_id || (canReassignCrossDeptFlag ? '' : user?.department_id || '');
      setSelectedDepartment(targetDept);
      setReassignState({
        departmentId: targetDept,
        teamId: ticket.team_id || '',
        categoryId: ticket.category_id || ticket.category?.id || '',
        agentId: ticket.assigned_to?.id || '',
      });
      setRoutingMode(ticket.assigned_to?.id ? 'agent' : 'queue');
      if (targetDept && canReassignTickets) {
        fetchDepartmentRoutingOptions(targetDept);
      }
    }
  }, [ticket, departments]);

  useEffect(() => {
    if (selectedDepartment && categories.length > 0) {
      const deptCats = categories.filter((c) => c.department_id === parseInt(selectedDepartment, 10));
      setFilteredCategories(deptCats);
      if (selectedCategory && !deptCats.some((c) => c.id === selectedCategory)) {
        setSelectedCategory(null);
      }
    } else {
      setFilteredCategories([]);
      if (selectedCategory) setSelectedCategory(null);
    }
  }, [selectedDepartment, categories]);

  const handleCreateReply = async ({ message, files = [], parentThread = null }) => {
    const trimmed = (message || '').trim();
    if (!trimmed && files.length === 0) return false;

    if (files.length > MAX_FILES) {
      toast.error(`You can only upload up to ${MAX_FILES} files at a time`);
      return false;
    }
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`File ${file.name} exceeds 5MB`);
        return false;
      }
    }

    try {
      const formData = new FormData();
      const bodyText = trimmed || '(Attachment)';
      const finalMessage = parentThread
        ? formatReplyMessage(parentThread, bodyText)
        : bodyText;
      formData.append('message', finalMessage);
      for (const file of files) {
        formData.append('attachments', file);
      }
      await createThread(ticket.id, formData);
      await fetchThreads();
      return true;
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to send reply');
      return false;
    }
  };

  const handleReassignmentChange = (field, value) => {
    const next = { ...reassignState, [field]: value };
    if (field === 'departmentId') {
      next.teamId = '';
      next.categoryId = '';
      next.agentId = '';
      setSelectedCategory(null);
      setSelectedAgent(null);
      if (value) fetchDepartmentRoutingOptions(value);
      else {
        setAvailableAgents([]);
        setTeams([]);
      }
    }
    setReassignState(next);
  };

  const handleDepartmentSelect = (departmentId) => {
    setSelectedDepartment(departmentId);
    handleReassignmentChange('departmentId', departmentId);
  };

  const handleCategorySelect = (categoryId) => {
    setSelectedCategory(categoryId ? parseInt(categoryId, 10) : null);
    handleReassignmentChange('categoryId', categoryId);
  };

  const handleAgentSelect = (agentId) => {
    const agent = availableAgents.find((a) => String(a.id) === String(agentId));
    setSelectedAgent(agent || null);
    handleReassignmentChange('agentId', agentId);
  };

  const isReassignButtonEnabled = Boolean(
    reassignState.departmentId &&
      (routingMode === 'queue' || (routingMode === 'agent' && reassignState.agentId))
  );

  const handleResolveDirectly = async () => {
    try {
      setResolvingDirectly(true);
      const updated = await ticketService.resolveTicket(id, resolveNote);
      setTicket(updated);
      await fetchThreads();
      ticketService.getTicketActivity(id).then((l) => setActivityLogs(Array.isArray(l) ? l : [])).catch(() => {});
      setResolveNote('');
      toast.success('Ticket resolved directly!');
    } catch (err) {
      toast.error(err?.detail || 'Failed to resolve ticket');
    } finally {
      setResolvingDirectly(false);
    }
  };

  const handleReassignConfirm = async () => {
    if (!reassignState.departmentId) {
      setReassignmentError('Department selection is mandatory.');
      return;
    }
    if (routingMode === 'agent' && !reassignState.agentId) {
      setReassignmentError('Please select a target agent or switch to Department Queue mode.');
      return;
    }
    try {
      setReassignmentError('');
      setReassigning(true);
      const shouldReopen = Boolean(reopenOnReassign && (isTicketClosed || ticket?.is_archived));
      const updated = await ticketService.routeTicket(id, {
        department_id: parseInt(reassignState.departmentId, 10),
        agent_id: routingMode === 'agent' && reassignState.agentId ? parseInt(reassignState.agentId, 10) : null,
        team_id: reassignState.teamId ? parseInt(reassignState.teamId, 10) : null,
        category_id: reassignState.categoryId ? parseInt(reassignState.categoryId, 10) : null,
        reason: reassignmentComment.trim() || null,
        reopen: shouldReopen,
      });
      setTicket(updated);
      await fetchThreads();
      ticketService.getTicketActivity(id).then((l) => setActivityLogs(Array.isArray(l) ? l : [])).catch(() => {});
      toast.success(routingMode === 'agent' ? 'Ticket routed & assigned' : 'Ticket routed to Department Queue');
      setReassignmentComment('');
      setShowReassignConfirm(false);
    } catch (err) {
      const msg = err?.detail || err?.message || 'Failed to route ticket.';
      setReassignmentError(msg);
      toast.error(msg);
    } finally {
      setReassigning(false);
    }
  };

  const handleReopenTicket = async () => {
    try {
      setReopeningTicket(true);
      const updated = await ticketService.reopenTicket(id);
      setTicket(updated);
      await fetchThreads();
      ticketService.getTicketActivity(id).then((l) => setActivityLogs(Array.isArray(l) ? l : [])).catch(() => {});
      toast.success('Ticket reopened');
    } catch (err) {
      toast.error(err?.detail || 'Failed to reopen ticket');
    } finally {
      setReopeningTicket(false);
    }
  };

  const handleClaimTicket = async () => {
    try {
      setClaimingTicket(true);
      const updated = await ticketService.claimTicket(id);
      setTicket(updated);
      await fetchThreads();
      ticketService.getTicketActivity(id).then((l) => setActivityLogs(Array.isArray(l) ? l : [])).catch(() => {});
      toast.success('Ticket claimed and assigned to you');
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to claim ticket');
    } finally {
      setClaimingTicket(false);
    }
  };

  const handleStatusChange = (statusId) => {
    const st = statuses.find((s) => String(s.id) === String(statusId));
    if (!st) return;
    setStatusError(null);
    setPendingStatusChange(st);
    setShowStatusConfirm(true);
    if (st.name.toLowerCase() === 'closed') setClosingReason('');
  };

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;
    if (pendingStatusChange.name.toLowerCase() === 'closed' && !closingReason.trim()) {
      toast.error('Please provide a reason for closing the ticket');
      return;
    }
    try {
      setUpdatingStatus(true);
      await ticketService.updateTicketStatus(
        id,
        pendingStatusChange.id,
        pendingStatusChange.name.toLowerCase() === 'closed' ? closingReason : null
      );
      if (pendingStatusChange.name.toLowerCase() === 'closed') await fetchThreads();
      toast.success(`Status changed to ${pendingStatusChange.description || pendingStatusChange.name}`);
      const updated = await ticketService.getTicketById(id);
      setTicket(updated);
    } catch {
      setStatusError('Failed to update ticket status');
      toast.error('Failed to update status');
    } finally {
      setUpdatingStatus(false);
      setShowStatusConfirm(false);
      setPendingStatusChange(null);
      setClosingReason('');
    }
  };

  const handlePriorityUpdate = async (priority) => {
    if (updatingPriority || ticket?.priority === priority) return;
    try {
      setUpdatingPriority(true);
      await ticketService.updateTicketPriority(id, priority);
      const updated = await ticketService.getTicketById(id);
      setTicket(updated);
      toast.success(`Priority updated to ${priority}`);
    } catch {
      toast.error('Failed to update priority');
    } finally {
      setUpdatingPriority(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 sm:p-8 max-w-6xl mx-auto animate-pulse space-y-6">
        <div className="h-5 w-32 rounded bg-gray-200 dark:bg-gray-800" />
        <div className="h-8 w-2/3 rounded bg-gray-200 dark:bg-gray-800" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-64 rounded-2xl bg-gray-100 dark:bg-gray-800/70" />
          <div className="h-64 rounded-2xl bg-gray-100 dark:bg-gray-800/70" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 sm:p-8 max-w-3xl mx-auto">
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  const requesterName = ticket?.sender_name || ticket?.created_by?.name || ticket?.sender_email || 'Email Sender';
  const requesterEmail = ticket?.sender_email || ticket?.created_by?.email || '';
  const statusKey = (ticket?.status?.name || 'open').toLowerCase();
  const statusBadge = STATUS_BADGE[statusKey] || STATUS_BADGE.open;

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="px-4 py-5 sm:px-7 sm:py-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800">
        <button
          type="button"
          onClick={() => navigate(`/tickets${location.search}`)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Tickets
        </button>

        <div className="flex items-center gap-2">
          {canUpdateStatus && (isTicketClosed || ticket?.is_archived) && (
            <button
              type="button"
              onClick={handleReopenTicket}
              disabled={reopeningTicket}
              className="btn-black"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {reopeningTicket ? 'Reopening...' : 'Reopen'}
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Conversation Stream */}
        <div className="lg:col-span-2 space-y-5">
          {/* Subject & Badges */}
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="font-mono text-xs font-semibold text-gray-400">#{ticket?.id}</span>
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadge}`}>
                {ticket?.status?.description || ticket?.status?.name}
              </span>
              <span className="inline-flex items-center rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-300">
                {ticket?.routing_stage === 'initial_triage' ? 'Stage 1: Initial Triage' : ticket?.department?.name || 'Routed'}
              </span>
              {ticket?.team_name && (
                <span className="inline-flex items-center rounded-full bg-violet-50 dark:bg-violet-950/60 px-2.5 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                  {ticket.team_name}
                </span>
              )}
              {ticket?.is_delayed && (
                <span className="inline-flex items-center rounded-full bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                  Delayed
                </span>
              )}
              {ticket?.is_archived && (
                <span className="inline-flex items-center rounded-full bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Archived
                </span>
              )}
            </div>

            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-gray-900 dark:text-white">
              {ticket?.title}
            </h1>
          </div>

          {/* Initial Description Message */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-gradient-to-br from-slate-50/85 via-white to-slate-50/40 dark:from-zinc-900/90 dark:to-zinc-900 p-5 sm:p-6 shadow-card">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={requesterName} email={requesterEmail} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {requesterName}
                  </div>
                  {requesterEmail && (
                    <div className="text-[11px] text-gray-400 truncate">{requesterEmail}</div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(ticket?.sender_email || ticket?.email_message_id) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/80 dark:border-sky-800/70 bg-sky-50/90 dark:bg-sky-950/50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    <Mail className="h-2.5 w-2.5" />
                    Raised via Email
                  </span>
                )}
                <span className="text-[11px] text-gray-400 tabular-nums">
                  {ticket?.created_at &&
                    new Date(ticket.created_at).toLocaleString('en-IN', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    })}
                </span>
              </div>
            </div>
            <p className="text-[13px] leading-relaxed text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
              {ticket?.description}
            </p>
            <AttachmentList attachments={ticket?.attachments} />
          </div>

          {/* Threaded Conversation & Composer (thread-ui.jpg routing structure) */}
          <TicketThreadSection
            threads={threads}
            ticket={ticket}
            canReply={!watcherUser && !(isTicketClosed && !canUpdateStatus)}
            isWatcher={watcherUser}
            isClosedLocked={isTicketClosed && !canUpdateStatus}
            onCreateReply={handleCreateReply}
          />

          {/* Collapsible Audit & Activity History */}
          {isResolverRole && activityLogs.length > 0 && (
            <div className="surface-card">
              <button
                type="button"
                onClick={() => setActivityOpen((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50/70 dark:hover:bg-gray-800/40 rounded-2xl transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-gray-400" />
                  Audit &amp; Activity History ({activityLogs.length})
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${
                    activityOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <div className={`accordion-grid ${activityOpen ? 'is-open' : ''}`}>
                <div className="px-4 pb-3 space-y-2 border-t border-gray-100 dark:border-gray-800 pt-3">
                  {activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start justify-between gap-4 text-xs pb-2 border-b border-gray-100 dark:border-gray-800 last:border-b-0 last:pb-0"
                    >
                      <div className="text-gray-700 dark:text-gray-300">
                        <span className="font-semibold text-gray-900 dark:text-white">{log.action}</span>
                        <span className="text-gray-500 ml-1.5">by {log.user_name || 'System'}</span>
                        {(log.old_value || log.new_value) && (
                          <span className="text-gray-400 ml-1.5">
                            ({log.old_value || '—'} → {log.new_value || '—'})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-gray-400 whitespace-nowrap tabular-nums">
                        {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Minimalist Inspector Panel */}
        <div className="lg:col-span-1 space-y-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-gradient-to-b from-slate-50/80 to-white dark:from-zinc-900/90 dark:to-zinc-900 p-5 sm:p-6 shadow-card space-y-5">
            {/* Status */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Status
              </label>
              {!canUpdateStatus ? (
                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusBadge}`}>
                  {ticket?.status?.description || ticket?.status?.name}
                </span>
              ) : (
                <select
                  value={ticket?.status?.id || ''}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  disabled={updatingStatus}
                  className="input-field !px-3 !py-2 !text-xs font-medium"
                >
                  {visibleStatuses.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.description || s.name}
                    </option>
                  ))}
                </select>
              )}
              {statusError && <p className="mt-1 text-xs text-rose-600">{statusError}</p>}
            </div>

            {/* Priority Pills */}
            {canUpdateStatus && (
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                  Priority
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { key: 'low', label: 'Low', icon: ArrowDown, active: 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
                    { key: 'medium', label: 'Medium', icon: null, active: 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
                    { key: 'high', label: 'High', icon: ArrowUp, active: 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
                  ].map((p) => {
                    const selected = ticket?.priority === p.key;
                    const PIcon = p.icon;
                    return (
                      <button
                        key={p.key}
                        type="button"
                        disabled={updatingPriority}
                        onClick={() => handlePriorityUpdate(p.key)}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition-all ${
                          selected
                            ? p.active
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {PIcon && <PIcon className="h-3 w-3" />}
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Self-Claim Unassigned Ticket (Agent) */}
            {canClaimTicket && (
              <button
                type="button"
                onClick={handleClaimTicket}
                disabled={claimingTicket}
                className="btn-black w-full"
              >
                {claimingTicket ? 'Claiming...' : 'Claim Ticket'}
              </button>
            )}

            {/* Stage 1 Quick Direct Resolve */}
            {ticket?.routing_stage === 'initial_triage' && !isTicketClosed && canUpdateStatus && (
              <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-zinc-900 p-4 space-y-2.5 shadow-subtle">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Resolve Directly (Stage 1)</span>
                </div>
                <input
                  type="text"
                  value={resolveNote}
                  onChange={(e) => setResolveNote(e.target.value)}
                  placeholder="Optional resolution note..."
                  className="input-field !px-3 !py-1.5 !text-xs !rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleResolveDirectly}
                  disabled={resolvingDirectly}
                  className="btn-black w-full"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {resolvingDirectly ? 'Resolving...' : 'Resolve Ticket'}
                </button>
              </div>
            )}

            {/* Collapsible Route / Reassign Panel */}
            {canReassignTickets && (
              <div className="border-t border-gray-200/80 dark:border-gray-800 pt-4">
                <button
                  type="button"
                  onClick={() => setRoutingOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-2"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <GitBranch className="h-3.5 w-3.5 text-gray-400" />
                    Route / Reassign
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-gray-400 transition-transform duration-200 ${
                      routingOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div className={`accordion-grid ${routingOpen ? 'is-open' : ''}`}>
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-200/60 dark:bg-gray-800 p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setRoutingMode('agent')}
                        className={`rounded-md py-1 transition-colors ${
                          routingMode === 'agent'
                            ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-subtle'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        Specific Agent
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRoutingMode('queue');
                          handleAgentSelect('');
                        }}
                        className={`rounded-md py-1 transition-colors ${
                          routingMode === 'queue'
                            ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-subtle'
                            : 'text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        Dept Queue
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gray-500 mb-1">
                        Target Department
                      </label>
                      <select
                        value={reassignState.departmentId || ''}
                        onChange={(e) => handleDepartmentSelect(e.target.value)}
                        disabled={reassigning || !canReassignCrossDeptFlag}
                        className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                      >
                        <option value="">Select department</option>
                        {visibleDepartments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    {filteredCategories.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-medium text-gray-500 mb-1">Category</label>
                        <select
                          value={reassignState.categoryId || ''}
                          onChange={(e) => handleCategorySelect(e.target.value)}
                          disabled={reassigning}
                          className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                        >
                          <option value="">Unspecified Category</option>
                          {filteredCategories.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {teams.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-medium text-gray-500 mb-1">Course / Team</label>
                        <select
                          value={reassignState.teamId || ''}
                          onChange={(e) => handleReassignmentChange('teamId', e.target.value)}
                          disabled={reassigning}
                          className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                        >
                          <option value="">Unspecified Course</option>
                          {teams.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {routingMode === 'agent' && (
                      <div>
                        <label className="block text-[11px] font-medium text-gray-500 mb-1">Target Agent</label>
                        <select
                          value={reassignState.agentId || ''}
                          onChange={(e) => handleAgentSelect(e.target.value)}
                          disabled={reassigning || !reassignState.departmentId}
                          className="input-field !px-2.5 !py-1.5 !text-xs !rounded-lg"
                        >
                          <option value="">
                            {reassignState.departmentId ? 'Select agent' : 'Select department first'}
                          </option>
                          {visibleAgents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.name}{ag.team?.name ? ` (${ag.team.name})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowReassignConfirm(true)}
                      disabled={!isReassignButtonEnabled}
                      className="btn-black w-full"
                    >
                      {routingMode === 'agent' ? 'Assign to Agent' : 'Route to Dept Queue'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Details Summary */}
            <div className="border-t border-gray-200/80 dark:border-gray-800 pt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-400">Department</span>
                <span className="font-medium text-gray-800 dark:text-gray-200 text-right">
                  {ticket?.department?.name || (ticket?.routing_stage === 'initial_triage' ? 'Initial Support Group' : 'Unassigned')}
                </span>
              </div>
              {ticket?.category?.name && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-400">Category</span>
                  <span className="font-medium text-gray-800 dark:text-gray-200 text-right">{ticket.category.name}</span>
                </div>
              )}
              {isResolverRole && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-400">Assignee</span>
                  {ticket?.assigned_to ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-gray-800 dark:text-gray-200">
                      <Avatar name={ticket.assigned_to.name} email={ticket.assigned_to.email} size="xs" />
                      {ticket.assigned_to.name}
                    </span>
                  ) : (
                    <span className="text-gray-400">Unassigned</span>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-400">Created</span>
                <span className="text-gray-600 dark:text-gray-300 tabular-nums">
                  {ticket?.created_at && new Date(ticket.created_at).toLocaleString('en-IN', {
                    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
                  })}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Animated Status Change Confirmation Modal */}
      <Modal
        isOpen={Boolean(showStatusConfirm && pendingStatusChange)}
        onClose={() => {
          if (!updatingStatus) {
            setShowStatusConfirm(false);
            setPendingStatusChange(null);
            setClosingReason('');
          }
        }}
        title="Confirm Status Change"
      >
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Change ticket status to <strong>{pendingStatusChange?.description || pendingStatusChange?.name}</strong>?
        </p>
        {pendingStatusChange?.name?.toLowerCase() === 'closed' && (
          <div className="mt-4">
            <label htmlFor="closingReason" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              Reason for closing <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="closingReason"
              value={closingReason}
              onChange={(e) => setClosingReason(e.target.value)}
              rows={3}
              placeholder="Summarize resolution or closing reason..."
              className="input-field !text-xs"
            />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={updatingStatus}
            onClick={() => {
              setShowStatusConfirm(false);
              setPendingStatusChange(null);
              setClosingReason('');
            }}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={updatingStatus}
            onClick={confirmStatusChange}
            className="btn-black"
          >
            {updatingStatus ? 'Updating...' : 'Confirm'}
          </button>
        </div>
      </Modal>

      {/* Animated Routing Confirmation Modal */}
      <Modal
        isOpen={showReassignConfirm}
        onClose={() => {
          if (!reassigning) {
            setShowReassignConfirm(false);
            setReassignmentComment('');
            setReassignmentError('');
          }
        }}
        title="Confirm Ticket Routing"
      >
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {routingMode === 'agent' ? (
            <>
              Route ticket to{' '}
              <strong>{departments.find((d) => String(d.id) === String(reassignState.departmentId))?.name}</strong> and
              assign to <strong>{selectedAgent?.name}</strong>?
            </>
          ) : (
            <>
              Route ticket to{' '}
              <strong>{departments.find((d) => String(d.id) === String(reassignState.departmentId))?.name}</strong>{' '}
              unassigned queue?
            </>
          )}
        </p>

        <div className="mt-4">
          <label htmlFor="reassignmentComment" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            Routing Note (Optional)
          </label>
          <textarea
            id="reassignmentComment"
            value={reassignmentComment}
            onChange={(e) => {
              setReassignmentComment(e.target.value);
              if (reassignmentError) setReassignmentError('');
            }}
            rows={3}
            disabled={reassigning}
            placeholder="Optional handoff instructions..."
            className="input-field !text-xs"
          />
          {reassignmentError && <p className="mt-1 text-xs text-rose-600">{reassignmentError}</p>}
        </div>

        {(isTicketClosed || ticket?.is_archived) && (
          <label className="mt-3 flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={reopenOnReassign}
              onChange={(e) => setReopenOnReassign(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-gray-300"
            />
            <span>Reopen &amp; restore ticket to active queue</span>
          </label>
        )}

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={reassigning}
            onClick={() => {
              setShowReassignConfirm(false);
              setReassignmentComment('');
              setReassignmentError('');
            }}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={reassigning}
            onClick={handleReassignConfirm}
            className="btn-black"
          >
            {reassigning ? 'Routing...' : 'Confirm'}
          </button>
        </div>
      </Modal>
    </m.div>
  );
};

export default TicketView;
