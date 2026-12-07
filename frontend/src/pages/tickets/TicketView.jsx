import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { ticketService } from '../../services/ticket';
import { createThread, getThreadsByTicket } from '../../services/thread';
import { MenuItem, Select, FormControl, InputLabel } from '@mui/material';
import { getStatus } from '../../services/status';
import { toast } from 'react-toastify';
import api from '../../services/api';
import { getCategories } from '../../services/category';
import { getDepartments } from '../../services/department';
import { getTeams } from '../../services/team';
import { userService } from '../../services/user';
import { ROLES, isAdmin, isWatcher, isGeneralManager, isDepartmentManager, canReassignCrossDept, isGlobalViewer, isInitialAgent } from '../../utils/roles';

const AttachmentList = ({ attachments, isDark }) => {
  // Handle both string and array inputs, ensure we have a clean array of URLs
  const normalizeAttachments = (attachs) => {
    if (!attachs) return [];
    
    // If it's already an array, filter out any non-string values
    if (Array.isArray(attachs)) {
      return attachs.filter(url => typeof url === 'string' && url.trim());
    }
    
    // If it's a string, try to parse it as JSON
    if (typeof attachs === 'string') {
      try {
        const parsed = JSON.parse(attachs);
        return Array.isArray(parsed) ? parsed.filter(url => typeof url === 'string' && url.trim()) : [];
      } catch {
        // If parsing fails, check if it's a single URL
        return attachs.trim() ? [attachs] : [];
      }
    }
    
    return [];
  };

  const urls = normalizeAttachments(attachments);
  if (!urls.length) return null;

  const handleOpenAttachment = async (e, url) => {
    if (url.includes('/tickets/') && url.includes('/attachments/')) {
      e.preventDefault();
      try {
        const idx = url.indexOf('/tickets/');
        const relPath = url.slice(idx);
        const res = await api.get(relPath, { responseType: 'blob' });
        const blobUrl = window.URL.createObjectURL(res.data);
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      } catch (err) {
        toast.error(err.response?.data?.detail || 'Failed to download attachment');
      }
    }
  };
  
  return (
    <div className="mt-2">
      <p className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-2`}>Attachments:</p>
      <div className="flex flex-wrap gap-2">
        {urls.map((url, index) => (
          <a
            key={`${url}-${index}`}
            href={url}
            onClick={(e) => handleOpenAttachment(e, url)}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center px-3 py-1 rounded-full text-sm ${
              isDark 
                ? 'bg-gray-700 text-gray-300 hover:bg-gray-600' 
                : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
            {url.split('/').pop()}
          </a>
        ))}
      </div>
    </div>
  );
};


const formatThreadAuthor = (thread) => {
  if (thread.is_system) return 'System';
  if (thread.user?.name) return thread.user.name;
  const match = typeof thread.message === 'string' && thread.message.match(/^\[Email reply from ([^\]]+)\]/);
  return match ? match[1] : 'External Email';
};

const ThreadItem = ({ thread, isDark }) => (
  <div className={`bg-gray-50 ${isDark ? 'bg-gray-800' : 'bg-white'} p-4 rounded-lg mb-4`}>
    <div className="flex justify-between items-start mb-2">
      <div>
        <span className={`font-medium ${isDark ? 'text-gray-100' : 'text-gray-900'}`}>
          {formatThreadAuthor(thread)}
        </span>
        <span className={`text-gray-500 ${isDark ? 'text-gray-400' : 'text-gray-500'} text-sm ml-2`}>
          {thread.created_at ? new Date(thread.created_at).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true
          }) : 'N/A'}
        </span>
      </div>
    </div>
    <p className={`text-gray-700 ${isDark ? 'text-gray-300' : 'text-gray-700'} whitespace-pre-wrap`}>{thread.message}</p>
    <AttachmentList attachments={thread.attachments} isDark={isDark} />
  </div>
);

const TicketView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { theme, isDark } = useTheme();
  const [ticket, setTicket] = useState(null);
  const [threads, setThreads] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [threadAttachments, setThreadAttachments] = useState([]);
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
  const [showCloseConfirmation, setShowCloseConfirmation] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [showStatusConfirm, setShowStatusConfirm] = useState(false);
  const [closingReason, setClosingReason] = useState('');
  const [replyLoading, setReplyLoading] = useState(false);
  const [availableAgents, setAvailableAgents] = useState([]);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [showAgentAssignConfirm, setShowAgentAssignConfirm] = useState(false);
  const [assigningAgent, setAssigningAgent] = useState(false);

  // Enterprise Routing & Escalation state (Two-mode: Agent vs Department Queue)
  const [teams, setTeams] = useState([]);
  const [routingMode, setRoutingMode] = useState('agent'); // 'agent' | 'queue'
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
  const [reopeningTicket, setReopeningTicket] = useState(false);

  const [updatingPriority, setUpdatingPriority] = useState(false);
  const [issueTypes, setIssueTypes] = useState([]);
  const [dispositions, setDispositions] = useState([]);
  const [selectedIssueTypeId, setSelectedIssueTypeId] = useState('');
  const [selectedDispositionId, setSelectedDispositionId] = useState('');
  const [updatingIssueClassification, setUpdatingIssueClassification] = useState(false);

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
  const canUpdateStatus = isDeptResolverOrAdmin;

  const visibleDepartments = canReassignCrossDeptFlag
    ? departments
    : departments.filter((d) => d.id === user?.department_id);

  const visibleAgents = availableAgents.filter((agent) => {
    if (!agent?.is_active) return false;
    if (agent?.role?.name !== ROLES.AGENT) return false;
    if (reassignState.departmentId && String(agent.department_id) !== String(reassignState.departmentId)) {
      return false;
    }
    return true;
  });
  const canClassifyTicket = canUpdateStatus;

  // Constants for file limits
  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB in bytes
  const MAX_FILES = 3;

  const statusColors = {
    'Open': 'bg-green-100 text-green-800',
    'In Progress': 'bg-blue-100 text-blue-800',
    'Resolved': 'bg-teal-100 text-teal-800',
    'Closed': 'bg-gray-100 text-gray-800',
    'Delayed': 'bg-red-100 text-red-800'
  };
  const allowedStatusNames = ['open', 'in-progress', 'resolved', 'closed'];
  const visibleStatuses = statuses.filter(status => allowedStatusNames.includes(status.name?.toLowerCase()));
  const requiresClassificationBeforeClose = canClassifyTicket;

  const fetchThreads = async () => {
    try {
      const data = await getThreadsByTicket(id);
      setThreads(data);
    } catch (error) {
      console.error('Error fetching threads:', error);
      setError('Failed to load thread history');
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [ticketData, threadsData] = await Promise.all([
          ticketService.getTicketById(id),
          getThreadsByTicket(id)
        ]);
        setTicket(ticketData);
        setThreads(threadsData);
        try {
          const logs = await ticketService.getTicketActivity(id);
          setActivityLogs(Array.isArray(logs) ? logs : []);
        } catch (logErr) {
          console.warn('Activity logs unavailable:', logErr);
        }
      } catch (err) {
        setError('Failed to load ticket data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  // Silently poll for incoming student email replies & ticket updates every 15s (and on tab focus)
  useEffect(() => {
    if (!id) return;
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
          setThreads((prev) => {
            if (
              prev.length === latestThreads.length &&
              prev[prev.length - 1]?.id === latestThreads[latestThreads.length - 1]?.id
            ) {
              return prev;
            }
            return latestThreads;
          });
        }
        if (latestTicket) {
          setTicket((prev) => {
            if (
              prev &&
              prev.updated_at === latestTicket.updated_at &&
              prev.status?.id === latestTicket.status?.id &&
              prev.priority === latestTicket.priority &&
              prev.assigned_to?.id === latestTicket.assigned_to?.id
            ) {
              return prev;
            }
            return latestTicket;
          });
        }
      } catch (_) {
        // Silent background refresh: ignore transient errors
      }
    };

    const intervalId = setInterval(silentRefresh, 15000);
    const onVisibilityChange = () => {
      if (!document.hidden) silentRefresh();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [id]);

  const fetchCategories = async () => {
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (error) {
      console.error('Error fetching categories:', error);
      setError('Failed to load categories');
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchDepartments = async () => {
    try {
      const data = await getDepartments();
      setDepartments(data);
    } catch (error) {
      console.error('Error fetching departments:', error);
      setError('Failed to load departments');
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  const fetchStatuses = async () => {
    try {
      const data = await getStatus();
      setStatuses(data);
    } catch (error) {
      console.error('Error fetching statuses:', error);
      setError('Failed to load statuses');
    }
  };

  useEffect(() => {
    fetchStatuses();
  }, []);

  // Issue types / dispositions disabled in internal helpdesk mode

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
      const departmentCategories = categories.filter(
        category => category.department_id === parseInt(selectedDepartment, 10)
      );
      setFilteredCategories(departmentCategories);
      // Don't reset selected category if it's still valid for the new department
      if (selectedCategory) {
        const categoryStillValid = departmentCategories.some(cat => cat.id === selectedCategory);
        if (!categoryStillValid) {
          setSelectedCategory(null);
        }
      }
    } else {
      setFilteredCategories([]);
      if (selectedCategory) setSelectedCategory(null);
    }
  }, [selectedDepartment, categories]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() && threadAttachments.length === 0) return;

    setReplyLoading(true);
    try {
      const formData = new FormData();
      formData.append('message', newMessage.trim() || '(Attachment)');
      
      // Check total file size and count
      if (threadAttachments.length > MAX_FILES) {
        toast.error(`You can only upload up to ${MAX_FILES} files at a time`);
        return;
      }

      let totalSize = 0;
      for (const file of threadAttachments) {
        if (file.size > MAX_FILE_SIZE) {
          toast.error(`File ${file.name} is too large. Maximum size is 5MB`);
          return;
        }
        totalSize += file.size;
        formData.append('attachments', file);
      }

      await createThread(ticket.id, formData);
      setNewMessage('');
      setThreadAttachments([]);
      await fetchThreads();
    } catch (error) {
      console.error('Error creating thread:', error);
      toast.error(error.response?.data?.detail || 'Failed to send reply');
    } finally {
      setReplyLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
  
    // Check if adding these files would exceed the maximum number
    if (files.length + threadAttachments.length > MAX_FILES) {
      toast.error(`Maximum ${MAX_FILES} files allowed. You can upload ${MAX_FILES - threadAttachments.length} more files.`);
      return;
    }
  
    const validFiles = [];
    let hasError = false;
  
    files.forEach((file) => {
      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} is too large. Maximum file size is 5MB.`);
        hasError = true;
      } else {
        validFiles.push(file);
      }
    });
  
    if (validFiles.length === 0 && hasError) {
      return;
    }
  
    // Update the attachments with valid files only
    setThreadAttachments(prev => [...prev, ...validFiles]);
  };

  const removeAttachment = (index) => {
    const updatedAttachments = [...threadAttachments];
    updatedAttachments.splice(index, 1);
    setThreadAttachments(updatedAttachments);
  };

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
    } catch (error) {
      console.error('Error fetching routing options:', error);
    }
  };

  const handleDepartmentSelect = (departmentId) => {
    setSelectedDepartment(departmentId);
    handleReassignmentChange('departmentId', departmentId);
  };

  const handleTeamSelect = (teamId) => {
    handleReassignmentChange('teamId', teamId);
  };

  const handleCategorySelect = (categoryId) => {
    setSelectedCategory(categoryId ? parseInt(categoryId, 10) : null);
    handleReassignmentChange('categoryId', categoryId);
  };

  const handleAgentSelect = (agentId) => {
    const agent = availableAgents.find(a => String(a.id) === String(agentId));
    setSelectedAgent(agent || null);
    handleReassignmentChange('agentId', agentId);
  };

  const handleReassignmentChange = (field, value) => {
    const newState = { ...reassignState, [field]: value };
    if (field === 'departmentId') {
      newState.teamId = '';
      newState.categoryId = '';
      newState.agentId = '';
      setSelectedCategory(null);
      setSelectedAgent(null);
      if (value) {
        fetchDepartmentRoutingOptions(value);
      } else {
        setAvailableAgents([]);
        setTeams([]);
      }
    }
    setReassignState(newState);
  };

  const isReassignButtonEnabled = Boolean(
    reassignState.departmentId &&
      (routingMode === 'queue' || (routingMode === 'agent' && reassignState.agentId))
  );

  const handleResolveDirectly = async () => {
    try {
      setResolvingDirectly(true);
      const updatedTicket = await ticketService.resolveTicket(id, resolveNote);
      setTicket(updatedTicket);
      await fetchThreads();
      try {
        const logs = await ticketService.getTicketActivity(id);
        setActivityLogs(Array.isArray(logs) ? logs : []);
      } catch (_) {}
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
      toast.error('Please select a target department');
      return;
    }
    if (routingMode === 'agent' && !reassignState.agentId) {
      setReassignmentError('Please select a target agent or switch to Department Queue mode.');
      toast.error('Please select a target agent');
      return;
    }

    try {
      setReassignmentError('');
      setReassigning(true);
      const shouldReopen = Boolean(reopenOnReassign && (isTicketClosed || ticket?.is_archived));
      const updatedTicket = await ticketService.routeTicket(id, {
        department_id: parseInt(reassignState.departmentId, 10),
        agent_id: routingMode === 'agent' && reassignState.agentId ? parseInt(reassignState.agentId, 10) : null,
        team_id: reassignState.teamId ? parseInt(reassignState.teamId, 10) : null,
        category_id: reassignState.categoryId ? parseInt(reassignState.categoryId, 10) : null,
        reason: reassignmentComment.trim() || null,
        reopen: shouldReopen,
      });

      setTicket(updatedTicket);
      await fetchThreads();
      try {
        const logs = await ticketService.getTicketActivity(id);
        setActivityLogs(Array.isArray(logs) ? logs : []);
      } catch (_) {}

      toast.success(
        routingMode === 'agent'
          ? 'Ticket routed and assigned to agent!'
          : 'Ticket routed to Department Queue!'
      );
      setReassignmentComment('');
      setShowReassignConfirm(false);
    } catch (error) {
      console.error('Error routing ticket:', error);
      const errMsg = error?.detail || error?.message || 'Failed to route ticket.';
      setReassignmentError(errMsg);
      toast.error(errMsg);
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
      try {
        const logs = await ticketService.getTicketActivity(id);
        setActivityLogs(Array.isArray(logs) ? logs : []);
      } catch (_) {}
      toast.success('Ticket reopened and restored to active queue');
    } catch (error) {
      console.error('Error reopening ticket:', error);
      toast.error(error?.detail || 'Failed to reopen ticket');
    } finally {
      setReopeningTicket(false);
    }
  };

  const handleStatusChange = (statusId) => {
    const status = statuses.find(s => s.id === statusId);
    if (!status) return;

    setStatusError(null);
    
    setPendingStatusChange(status);
    setShowStatusConfirm(true);
    
    // Reset closing reason when opening the dialog
    if (status.name.toLowerCase() === 'closed') {
      setClosingReason('');
    }
  };

  const confirmStatusChange = async () => {
    if (!pendingStatusChange) return;

    if (pendingStatusChange.name.toLowerCase() === 'closed' && !closingReason.trim()) {
      toast.error('Please provide a reason for closing the ticket');
      return;
    }
    
    try {
      setUpdatingStatus(true);
      setStatusError(null);
      
      // Call the API to update the ticket status with closing reason if applicable
      await ticketService.updateTicketStatus(
        id, 
        pendingStatusChange.id, 
        pendingStatusChange.name.toLowerCase() === 'closed' ? closingReason : null
      );
      
      // If we're closing the ticket, fetch the updated threads to show the closing reason
      if (pendingStatusChange.name.toLowerCase() === 'closed') {
        await fetchThreads();
      }
      
      // Show success message
      toast.success(`Status changed to ${pendingStatusChange.description}`);
      
      // Update the ticket data without refreshing the page
      const updatedTicket = await ticketService.getTicketById(id);
      setTicket(updatedTicket);
    } catch (error) {
      console.error('Error updating status:', error);
      setStatusError('Failed to update ticket status');
      toast.error('Failed to update status');
    } finally {
      setUpdatingStatus(false);
      setShowStatusConfirm(false);
      setPendingStatusChange(null);
      setClosingReason('');
    }
  };

  const handleCloseTicket = async () => {
    // Check if closing reason is provided
    if (!closingReason.trim()) {
      toast.error('Please provide a reason for closing the ticket');
      return;
    }
    
    try {
      const closedStatus = statuses.find(s => s.name.toLowerCase() === 'closed');
      if (!closedStatus) {
        throw new Error('Closed status not found');
      }
      await ticketService.updateTicketStatus(id, closedStatus.id, closingReason);
      
      // Fetch the updated threads to show the closing reason
      await fetchThreads();
      
      toast.success('Ticket has been closed');
      setShowCloseConfirmation(false);
      setClosingReason('');
      
      // Refresh the ticket data
      const updatedTicket = await ticketService.getTicketById(id);
      setTicket(updatedTicket);
    } catch (error) {
      console.error('Error closing ticket:', error);
      toast.error('Failed to close ticket');
    }
  };

  const handlePriorityUpdate = async (priority) => {
    if (updatingPriority) return;
    
    try {
      setUpdatingPriority(true);
      await ticketService.updateTicketPriority(id, priority);
      
      // Refresh the ticket data
      const updatedTicket = await ticketService.getTicketById(id);
      setTicket(updatedTicket);
      
      toast.success(`Priority updated to ${priority}`);
    } catch (error) {
      console.error('Error updating priority:', error);
      toast.error('Failed to update priority');
    } finally {
      setUpdatingPriority(false);
    }
  };

  const handleIssueTypeChange = (issueTypeId) => {
    setSelectedIssueTypeId(issueTypeId);
    setSelectedDispositionId('');
  };

  const handleIssueClassificationUpdate = async (issueTypeId = selectedIssueTypeId, dispositionId = selectedDispositionId) => {
    if (!issueTypeId) {
      toast.error('Please select an issue type');
      return;
    }
    if (!dispositionId) {
      toast.error('Please select a disposition');
      return;
    }

    try {
      setUpdatingIssueClassification(true);
      const updatedTicket = await ticketService.updateTicketIssueClassification(
        id,
        issueTypeId,
        dispositionId
      );
      setTicket(updatedTicket);
      toast.success('Issue type and disposition updated');
    } catch (error) {
      console.error('Error updating issue classification:', error);
      toast.error(error?.detail || 'Failed to update issue type/disposition');
    } finally {
      setUpdatingIssueClassification(false);
    }
  };

  const handleDispositionChange = (dispositionId) => {
    setSelectedDispositionId(dispositionId);
    if (selectedIssueTypeId && dispositionId) {
      handleIssueClassificationUpdate(selectedIssueTypeId, dispositionId);
    }
  };

  // Fetch available agents for the current ticket category
  const fetchAvailableAgents = async (categoryId) => {
    if (!categoryId) return;
    
    try {
      const agents = await ticketService.getAgentsByCategory(categoryId);
      setAvailableAgents(agents);
    } catch (error) {
      console.error('Error fetching agents:', error);
      toast.error('Failed to load available agents');
    }
  };

  // Load agents when ticket is loaded
  useEffect(() => {
    if (ticket?.category?.id && canReassignTickets) {
      fetchAvailableAgents(ticket.category.id);
    }
  }, [ticket?.category?.id, canReassignTickets]);

  const confirmAgentAssignment = async () => {
    if (!selectedAgent) return;

    try {
      setAssigningAgent(true);
      await ticketService.assignTicketToAgent(id, selectedAgent.id);
      toast.success(`Ticket assigned to ${selectedAgent.name}`);
      
      // Reload ticket data
      const updatedTicket = await ticketService.getTicketById(id);
      setTicket(updatedTicket);
      
      setShowAgentAssignConfirm(false);
      setSelectedAgent(null);
    } catch (error) {
      console.error('Error assigning ticket to agent:', error);
      toast.error('Failed to assign ticket to agent');
    } finally {
      setAssigningAgent(false);
    }
  };

  const isTicketClosed = ['closed', 'resolved'].includes(ticket?.status?.name?.toLowerCase() || '');

  if (loading) {
    return (
      <div className={`min-h-screen ${isDark ? 'bg-gray-900' : 'bg-gray-50'} py-6`}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="animate-pulse flex space-x-4">
            <div className="flex-1 space-y-4 py-1">
              <div className={`h-4 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded w-3/4`}></div>
              <div className="space-y-2">
                <div className={`h-4 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded`}></div>
                <div className={`h-4 ${isDark ? 'bg-gray-700' : 'bg-gray-200'} rounded w-5/6`}></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`min-h-screen ${isDark ? 'bg-gray-900' : 'bg-gray-50'} py-6`}>
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className={`bg-red-50 ${isDark ? 'border-gray-700' : 'border-red-400'} p-4`}>
            <div className="flex">
              <div className="flex-shrink-0">
                <svg className={`h-5 w-5 ${isDark ? 'text-red-500' : 'text-red-400'}`} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </div>
              <div className="ml-3">
                <p className={`text-sm ${isDark ? 'text-red-500' : 'text-red-700'}`}>{error}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const renderFileUpload = () => (
    <div className="mt-4">
      <div className="flex items-center space-x-2">
        <label className={`flex items-center px-4 py-2 rounded-md cursor-pointer ${
          isDark 
            ? 'bg-gray-700 hover:bg-gray-600 text-gray-200' 
            : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
        }`}>
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>Add Files</span>
          <input
            type="file"
            multiple
            onChange={handleFileChange}
            className="hidden"
            accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
          />
        </label>
        <span className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
          Up to {MAX_FILES} files, max 5MB each
        </span>
      </div>

      {threadAttachments.length > 0 && (
        <div className="mt-2">
          <div className={`text-sm font-medium ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
            Selected files:
          </div>
          <div className="mt-1 space-y-2">
            {threadAttachments.map((file, index) => (
              <div key={index} className={`flex items-center justify-between p-2 rounded ${
                isDark ? 'bg-gray-700' : 'bg-gray-100'
              }`}>
                <span className={`text-sm ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                  {file.name}
                </span>
                <button
                  onClick={() => removeAttachment(index)}
                  className={`p-1 rounded-full hover:bg-opacity-80 ${
                    isDark ? 'text-gray-400 hover:text-gray-200' : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderReplyForm = () => {
    if (watcherUser) {
      return (
        <div className="mt-6 p-4 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-600">
          Watcher Mode (Read-Only): You can monitor all ticket conversations and routing history, but cannot post replies or modify tickets.
        </div>
      );
    }

    const isTicketClosedForRequester = isTicketClosed && !canUpdateStatus;
    
    if (isTicketClosedForRequester) {
      return (
        <div className={`mt-6 p-4 rounded-lg border-2 border-dashed ${
          isDark 
            ? 'bg-gray-800 border-gray-600' 
            : 'bg-gray-50 border-gray-300'
        }`}>
          <div className="flex items-center justify-center space-x-2">
            <svg className={`h-5 w-5 ${isDark ? 'text-gray-400' : 'text-gray-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <p className={`text-sm font-medium ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
              This ticket is closed. You cannot add replies to a closed ticket.
            </p>
          </div>
          <p className={`text-xs text-center mt-2 ${isDark ? 'text-gray-500' : 'text-gray-500'}`}>
            An agent can reopen this ticket if needed.
          </p>
        </div>
      );
    }
    
    return (
      <form onSubmit={handleSubmit} className="mt-6">
        <div className="space-y-4">
          <textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Write your reply..."
            className={`w-full px-4 py-3 rounded-lg border ${
              isDark 
                ? 'bg-gray-800 border-gray-700 text-gray-100 focus:border-blue-500' 
                : 'border-gray-300 focus:border-indigo-500'
            } focus:ring-2 focus:ring-offset-2 focus:ring-opacity-50 transition-colors duration-200`}
            rows={4}
            required
          />
          {renderFileUpload()}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={replyLoading}
              className={`inline-flex items-center px-6 py-3 rounded-lg text-sm font-medium text-white ${
                isDark 
                  ? 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500' 
                  : 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500'
              } focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {replyLoading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Posting...</span>
                </>
              ) : (
                'Post Reply'
              )}
            </button>
          </div>
        </div>
      </form>
    );
  };

  return (
    <div className={`min-h-screen ${isDark ? 'bg-gray-900' : 'bg-gray-50'} py-6`}>
      <div className="max-w-9xl mx-auto sm:px-6">
        {/* Header */}
        <div className={`${isDark ? 'bg-gray-800' : 'bg-white'} shadow sm:rounded-lg`}>
          <div className="px-4 py-5 sm:px-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className={`text-lg leading-6 font-medium ${isDark ? 'text-gray-100' : 'text-gray-900'} flex items-center gap-2 flex-wrap`}>
                  <span>Ticket #{ticket?.id} - {ticket?.title}</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                    ticket?.routing_stage === 'initial_triage'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-indigo-100 text-indigo-800'
                  }`}>
                    {ticket?.routing_stage === 'initial_triage'
                      ? 'Stage 1: Initial Triage'
                      : ticket?.department?.name || 'Routed'}
                  </span>
                  {ticket?.team_name && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                      Course: {ticket.team_name}
                    </span>
                  )}
                  {ticket?.is_archived && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                      Archived Record
                    </span>
                  )}
                </h3>
                <p className={`mt-1 max-w-2xl text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  From: {ticket?.sender_name || ticket?.created_by?.name || ticket?.sender_email || 'Email Sender'}
                  {(ticket?.sender_email || ticket?.created_by?.email) ? ` <${ticket?.sender_email || ticket?.created_by?.email}>` : ''} on{' '}
                  {new Date(ticket?.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex space-x-2">
                {canUpdateStatus && (isTicketClosed || ticket?.is_archived) && (
                  <button
                    type="button"
                    onClick={handleReopenTicket}
                    disabled={reopeningTicket}
                    className="inline-flex items-center px-3 py-1 border border-indigo-600 shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {reopeningTicket ? 'Reopening...' : 'Reopen'}
                  </button>
                )}
                <button
                  onClick={() => navigate(`/tickets${location.search}`)}
                  className={`inline-flex items-center px-3 py-1 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500`
                }
                >
                  Back to Tickets
                </button>
              </div>
            </div>
          </div>
          <div className={`border-t ${isDark ? 'border-gray-700' : 'border-gray-200'}`}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
              <div className="lg:col-span-2 space-y-6">
                <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
                  <h4 className={`text-lg font-medium ${isDark ? 'text-gray-100' : 'text-gray-900'} mb-4`}>Description</h4>
                  <p className={`${isDark ? 'text-gray-300' : 'text-gray-700'} whitespace-pre-wrap`}>{ticket?.description}</p>
                  <AttachmentList attachments={ticket?.attachments} isDark={isDark} />
                </div>

                {/* Comments Section */}
                <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
                  <h4 className={`text-lg font-medium ${isDark ? 'text-gray-100' : 'text-gray-900'} mb-6`}>Posts</h4>
                  <div className="space-y-6">
                    {/* Posts & Audit Log */}
                    {threads.map(thread => (
                      <ThreadItem key={thread.id} thread={thread} isDark={isDark} />
                    ))}
                    {renderReplyForm()}
                  </div>
                </div>

                {isResolverRole && activityLogs.length > 0 && (
                  <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6`}>
                    <h4 className={`text-sm font-semibold uppercase tracking-wide ${isDark ? 'text-gray-300' : 'text-gray-600'} mb-4`}>
                      Audit &amp; Activity History
                    </h4>
                    <div className="space-y-2.5 text-xs">
                      {activityLogs.map((log) => (
                        <div key={log.id} className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2">
                          <div>
                            <span className="font-semibold text-gray-800">{log.action}</span>
                            <span className="text-gray-500 ml-2">by {log.user_name || 'System'}</span>
                            {(log.old_value || log.new_value) && (
                              <span className="text-gray-500 ml-2">
                                ({log.old_value || '—'} → {log.new_value || '—'})
                              </span>
                            )}
                          </div>
                          <span className="text-gray-400 whitespace-nowrap">
                            {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Sidebar */}
              <div className="lg:col-span-1">
                <div className={`${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg border p-6 space-y-6`}>
                  <div>
                    {/* <label className="text-sm font-medium text-gray-500">Status</label> */}
                    {/* Show read-only status to requesters; only Admin / target dept resolvers can update status */}
                    {!canUpdateStatus ? (
                      <div className="flex items-center">
                        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                          isTicketClosed 
                            ? 'bg-gray-100 text-gray-800' 
                            : statusColors[ticket?.status?.description] || 'bg-gray-100 text-gray-800'
                        }`}>
                          {ticket?.status?.description}
                        </span>
                      </div>
                    ) : (
                      <FormControl fullWidth size="small" className="mt-1">
                        <label className="text-sm font-medium text-gray-500">Status</label>
                          <Select
                            labelId="status-label"
                            value={ticket?.status?.id || ''}
                            onChange={(e) => handleStatusChange(e.target.value)}
                            disabled={updatingStatus}
                            displayEmpty
                            className="mt-1"
                            sx={{ fontSize: '0.75rem' }}
                          >
                            
                            {visibleStatuses.map((status) => (
                              <MenuItem
                                key={status.id}
                                value={status.id}
                                disabled={status.id === ticket?.status?.id}
                                className="flex items-center gap-2"
                                sx={{ fontSize: '0.75rem' }}
                              >
                                <span className={`inline-block w-2 h-2 rounded-full mr-2 ${statusColors[status.description] || 'bg-gray-200'}`}></span>
                                {status.description}
                              </MenuItem>
                            ))}
                          </Select>
                      </FormControl>
                    )}
                    {statusError && <p className="mt-1 text-sm text-red-600">{statusError}</p>}
                    {showStatusConfirm && pendingStatusChange && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
                        <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full">
                          <h3 className="text-lg font-medium text-gray-900 mb-4">
                            Confirm Status Change
                          </h3>
                          <p className="text-gray-600 mb-6">
                            Are you sure you want to change the status to "{pendingStatusChange.description}"?
                          </p>
                          
                          {/* Add closing reason input field when status is "closed" */}
                          {pendingStatusChange.name.toLowerCase() === 'closed' && (
                            <div className="mb-4">
                              <label htmlFor="closingReason" className="block text-sm font-medium text-gray-700 mb-1">
                                Reason for closing ticket <span className="text-red-500">*</span>
                              </label>
                              <textarea
                                id="closingReason"
                                value={closingReason}
                                onChange={(e) => setClosingReason(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                                rows="3"
                                placeholder="Please provide a reason for closing this ticket"
                                required
                              />
                            </div>
                          )}
                          
                          <div className="flex justify-end space-x-3">
                            <button
                              type="button"
                              onClick={() => {
                                setShowStatusConfirm(false);
                                setPendingStatusChange(null);
                                setClosingReason('');
                              }}
                              className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                              disabled={updatingStatus}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={confirmStatusChange}
                              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                              disabled={updatingStatus}
                            >
                              {updatingStatus ? 'Updating...' : 'Confirm'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Priority Selector - Target Department Resolvers & Admin */}
                  
                  {canUpdateStatus && (
                    <div>
                      <label className={`text-xs font-medium ${isDark ? 'text-gray-400' : 'text-gray-500'} mb-2 block uppercase`}>
                        Priority
                      </label>
                      <div className="flex gap-2">
                        {['high', 'medium', 'low'].map((priority) => {
                          const isSelected = ticket?.priority === priority;
                          const colors = {
                            high: { text: '#dc2626', border: '#ef4444' },
                            medium: { text: '#d97706', border: '#f59e0b' },
                            low: { text: '#059669', border: '#10b981' }
                          };
                          const color = colors[priority];
                          
                          return (
                            <button
                              key={priority}
                              type="button"
                              onClick={() => handlePriorityUpdate(priority)}
                              disabled={updatingPriority}
                              className={`flex-1 px-2 py-1 rounded border-2 text-xs font-medium uppercase transition-all duration-200 ${
                                isSelected
                                  ? `${isDark ? 'bg-opacity-10' : 'bg-opacity-5'}`
                                  : ''
                              } disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-80`}
                              style={{
                                borderColor: color.border,
                                backgroundColor: isSelected ? color.text : 'transparent',
                                color: isSelected ? 'white' : color.text,
                                opacity: isSelected ? 1 : 0.7
                              }}
                            >
                              {priority}
                            </button>
                          );
                        })}
                      </div>
                      {!ticket?.priority && (
                        <p className={`text-xs mt-1 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                          No priority set
                        </p>
                      )}
                    </div>
                  )}

                  {/* Stage 1 Option A: Resolve Directly & Stage 1/2/3 Two-Mode Routing Panel */}
                  {ticket?.routing_stage === 'initial_triage' && !isTicketClosed && canUpdateStatus && (
                    <div className="border-t border-gray-200 pt-3 space-y-2 bg-emerald-50 p-3 rounded-lg border">
                      <label className="text-xs font-semibold text-emerald-800 uppercase block">
                        Option A: Resolve Directly (Stage 1)
                      </label>
                      <input
                        type="text"
                        value={resolveNote}
                        onChange={(e) => setResolveNote(e.target.value)}
                        placeholder="Optional resolution summary..."
                        className="w-full px-2.5 py-1.5 border border-emerald-200 rounded text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleResolveDirectly}
                        disabled={resolvingDirectly}
                        className="w-full px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {resolvingDirectly ? 'Resolving...' : 'Resolve Ticket Directly'}
                      </button>
                    </div>
                  )}

                  {canReassignTickets ? (
                    <div className="flex flex-col gap-3 border-t border-gray-300 pt-3">
                      <label className="text-xs font-semibold text-[#4f46e5] block uppercase">
                        Reassign
                      </label>

                      {/* Mode Selector: Option 1 (Agent) vs Option 2 (Department Unassigned Queue) */}
                      <div className="flex flex-col gap-1.5 text-xs bg-gray-50 p-2.5 rounded border border-gray-200">
                        <label className="inline-flex items-center cursor-pointer font-medium text-gray-800">
                          <input
                            type="radio"
                            name="routingMode"
                            checked={routingMode === 'agent'}
                            onChange={() => setRoutingMode('agent')}
                            className="mr-2"
                          />
                          Option 1: Assign to Specific Agent
                        </label>
                        <label className="inline-flex items-center cursor-pointer font-medium text-gray-800">
                          <input
                            type="radio"
                            name="routingMode"
                            checked={routingMode === 'queue'}
                            onChange={() => {
                              setRoutingMode('queue');
                              handleAgentSelect('');
                            }}
                            className="mr-2"
                          />
                          Option 2: Assign to Department Queue (Unassigned)
                        </label>
                      </div>

                      <FormControl fullWidth size="small" className="mt-1">
                        <label id="department-label" className="text-xs font-medium text-gray-500">
                          Target Department <span className="text-red-500">*</span>
                          {!canReassignCrossDeptFlag && <span className="text-[10px] text-gray-400"> (Locked to your dept)</span>}
                        </label>
                        <Select
                          labelId="department-label"
                          value={reassignState.departmentId || ''}
                          onChange={(e) => handleDepartmentSelect(e.target.value)}
                          disabled={reassigning || !canReassignCrossDeptFlag}
                          className="mt-1"
                          sx={{ fontSize: '0.75rem' }}
                        >
                          <MenuItem value="" sx={{ fontSize: '0.75rem' }}>
                            <em>Select target department</em>
                          </MenuItem>
                          {visibleDepartments.map((department) => (
                            <MenuItem
                              key={department.id}
                              value={department.id}
                              sx={{ fontSize: '0.75rem' }}
                            >
                              {department.name}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>

                      {filteredCategories.length > 0 && (
                        <FormControl fullWidth size="small" className="mt-1">
                          <label id="reassign-category-label" className="text-xs font-medium text-gray-500">
                            Category (Optional)
                          </label>
                          <Select
                            labelId="reassign-category-label"
                            value={reassignState.categoryId || ''}
                            onChange={(e) => handleCategorySelect(e.target.value)}
                            disabled={reassigning}
                            displayEmpty
                            className="mt-1"
                            sx={{ fontSize: '0.75rem' }}
                          >
                            <MenuItem value="" sx={{ fontSize: '0.75rem' }}>
                              <em>All / Unspecified Category</em>
                            </MenuItem>
                            {filteredCategories.map((cat) => (
                              <MenuItem key={cat.id} value={cat.id} sx={{ fontSize: '0.75rem' }}>
                                {cat.name}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      )}

                      {teams.length > 0 && (
                        <FormControl fullWidth size="small" className="mt-1">
                          <label className="text-xs font-medium text-gray-500">Course / Program (Optional)</label>
                          <Select
                            value={reassignState.teamId || ''}
                            onChange={(e) => handleTeamSelect(e.target.value)}
                            disabled={reassigning}
                            className="mt-1"
                            sx={{ fontSize: '0.75rem' }}
                          >
                            <MenuItem value="" sx={{ fontSize: '0.75rem' }}>
                              <em>All / Unspecified Course</em>
                            </MenuItem>
                            {teams.map((t) => (
                              <MenuItem key={t.id} value={t.id} sx={{ fontSize: '0.75rem' }}>
                                {t.name}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      )}

                      {routingMode === 'agent' && (
                        <FormControl fullWidth size="small" className="mt-1">
                          <label id="agent-label" className="text-xs font-medium text-gray-500">
                            Target Agent <span className="text-red-500">*</span>
                          </label>
                          <Select
                            labelId="agent-label"
                            value={reassignState.agentId || ''}
                            onChange={(e) => handleAgentSelect(e.target.value)}
                            disabled={reassigning || !reassignState.departmentId}
                            className="mt-1"
                            sx={{ fontSize: '0.75rem' }}
                          >
                            <MenuItem value="" sx={{ fontSize: '0.75rem' }}>
                              <em>{reassignState.departmentId ? 'Select an agent in department' : 'Select department first'}</em>
                            </MenuItem>
                            {visibleAgents.map((agent) => (
                              <MenuItem
                                key={agent.id}
                                value={agent.id}
                                sx={{ fontSize: '0.75rem' }}
                              >
                                {agent.name}{agent.team?.name ? ` (${agent.team.name})` : ''}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowReassignConfirm(true)}
                        disabled={!isReassignButtonEnabled}
                        className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {routingMode === 'agent' ? 'Assign to Agent' : 'Route to Dept Queue'}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-2 block uppercase">Department</label>
                      <p className="mt-1 text-sm text-gray-900">
                        {ticket?.department?.name || (ticket?.routing_stage === 'initial_triage' ? 'Initial Support Group' : 'Unassigned')}
                      </p>
                    </div>
                  )}

                  {showReassignConfirm && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
                      <div className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full">
                        <h3 className="text-lg font-medium text-gray-900 mb-4">
                          Confirm Ticket Routing
                        </h3>
                        <p className="text-gray-600 mb-4 text-sm">
                          {routingMode === 'agent'
                            ? <>Route ticket to <strong>{departments.find(d => String(d.id) === String(reassignState.departmentId))?.name}</strong>{reassignState.categoryId ? <> (<strong>{filteredCategories.find(c => String(c.id) === String(reassignState.categoryId))?.name}</strong>)</> : null} and assign to <strong>{selectedAgent?.name}</strong>?</>
                            : <>Route ticket to <strong>{departments.find(d => String(d.id) === String(reassignState.departmentId))?.name}</strong>{reassignState.categoryId ? <> (<strong>{filteredCategories.find(c => String(c.id) === String(reassignState.categoryId))?.name}</strong>)</> : null} Department Unassigned Queue?</>
                          }
                        </p>
                        <div className="mb-4">
                          <label htmlFor="reassignmentComment" className="block text-sm font-medium text-gray-700 mb-1">
                            Routing Note (Optional)
                          </label>
                          <textarea
                            id="reassignmentComment"
                            value={reassignmentComment}
                            onChange={(e) => {
                              setReassignmentComment(e.target.value);
                              if (reassignmentError) setReassignmentError('');
                            }}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-indigo-500"
                            rows="3"
                            placeholder="Optional context or handoff instructions..."
                            disabled={reassigning}
                          />
                          {reassignmentError && (
                            <p className="mt-1 text-xs font-medium text-red-600">{reassignmentError}</p>
                          )}
                        </div>
                        {(isTicketClosed || ticket?.is_archived) && (
                          <label className="flex items-center gap-2 mb-4 text-sm text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={reopenOnReassign}
                              onChange={(e) => setReopenOnReassign(e.target.checked)}
                              className="h-4 w-4 text-indigo-600 rounded border-gray-300"
                            />
                            <span>Reopen &amp; restore ticket to active queue</span>
                          </label>
                        )}
                        <div className="flex justify-end space-x-3">
                          <button
                            type="button"
                            onClick={() => {
                              setShowReassignConfirm(false);
                              setReassignmentComment('');
                              setReassignmentError('');
                            }}
                            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
                            disabled={reassigning}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleReassignConfirm}
                            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                            disabled={reassigning}
                          >
                            {reassigning ? 'Routing...' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {ticket?.category?.name && (
                    <div>
                      <label className="text-xs font-medium text-gray-500 mb-1 block uppercase">Category</label>
                      <p className="text-sm text-gray-900">{ticket.category.name}</p>
                    </div>
                  )}

                  {isResolverRole && (
                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-2 block uppercase">Assigned Agents</label>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {/* Show manually assigned agent if assigned_to is set */}
                      {ticket?.assigned_to ? (
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800"
                          title={ticket.assigned_to.email}
                        >
                          {ticket.assigned_to.name} (Manually Assigned)
                        </span>
                      ) : (
                        /* Otherwise show auto-assigned agents (batch-based) */
                        ticket?.category_agents && ticket.category_agents.length > 0 ? (
                          ticket.category_agents.map((agent) => (
                            <span
                              key={agent.id}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800"
                              title={agent.email}
                            >
                              {agent.name}
                            </span>
                          ))
                        ) : (
                          <span className="text-sm text-gray-500">No agents assigned</span>
                        )
                      )}
                    </div>
                  </div>
                  )}

                  {isResolverRole && (
                  <div>
                    <label className="text-xs font-medium text-gray-500 mb-2 block uppercase">Created By</label>
                    <p className="mt-1 text-sm text-gray-900">
                      {ticket?.created_by?.name} ({ticket?.created_by?.email})
                    </p>
                  </div>
                  )}

                  <div>
                    <label className="text-sm font-medium text-gray-500">Created At</label>
                    <p className="mt-1 text-sm text-gray-900">
                    {ticket?.created_at && new Date(ticket.created_at).toLocaleString('en-IN', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true
                    })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TicketView;