import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { UserCheck, Inbox, ArrowUpRight, UserPlus } from 'lucide-react';
import { ticketService } from '../../services/ticket';
import { isInitialAgent } from '../../utils/roles';

const PRIORITY_DOT = {
  high: 'text-rose-600 dark:text-rose-400',
  medium: 'text-amber-600 dark:text-amber-400',
  low: 'text-emerald-600 dark:text-emerald-400',
};

const formatAge = (iso) => {
  if (!iso) return '—';
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
};

const sortNewestFirst = (list) =>
  [...list].sort((a, b) => {
    const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return (b?.id || 0) - (a?.id || 0);
  });

const mergeQueueSilently = (prev, incoming) => {
  const sorted = sortNewestFirst(incoming);
  const prevById = new Map((prev || []).map((t) => [t.id, t]));
  const next = sorted.map((item) => {
    const old = prevById.get(item.id);
    if (
      old &&
      old.updated_at === item.updated_at &&
      old.status?.id === item.status?.id &&
      old.priority === item.priority &&
      old.assigned_to?.id === item.assigned_to?.id
    ) {
      return old;
    }
    return item;
  });
  if (next.length === prev.length && next.every((item, i) => item === prev[i])) {
    return prev;
  }
  return next;
};

const AgentQueueSection = ({ user, onTicketClaimed }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('assigned');
  const [assignedTickets, setAssignedTickets] = useState([]);
  const [availableTickets, setAvailableTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState(null);

  const initialAgent = isInitialAgent(user);

  const fetchQueues = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) return;
    try {
      if (!silent) setLoading(true);
      const requests = [
        ticketService.getTicketsPaginated({ scope: 'assigned_to_me', page: 1, page_size: 50 }),
        ticketService.getTicketsPaginated({ scope: 'department_queue', page: 1, page_size: 50 }),
      ];
      if (initialAgent) {
        requests.push(ticketService.getTicketsPaginated({ scope: 'initial_triage', page: 1, page_size: 50 }));
      }
      const [assignedRes, deptQueueRes, initialRes] = await Promise.all(requests);
      const nextAssigned = assignedRes?.tickets || [];
      const merged = [...(deptQueueRes?.tickets || []), ...(initialRes?.tickets || [])].filter(
        (t) => !t?.assigned_to
      );
      const nextAvailable = Array.from(new Map(merged.map((t) => [t.id, t])).values());
      setAssignedTickets((prev) => (silent ? mergeQueueSilently(prev, nextAssigned) : sortNewestFirst(nextAssigned)));
      setAvailableTickets((prev) => (silent ? mergeQueueSilently(prev, nextAvailable) : sortNewestFirst(nextAvailable)));
    } catch (err) {
      if (!silent) console.error('Failed to load agent ticket queues:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id, initialAgent]);

  useEffect(() => {
    fetchQueues({ silent: false });
    const runSilent = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchQueues({ silent: true });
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
  }, [fetchQueues]);

  const handleClaimTicket = async (ticket) => {
    try {
      setClaimingId(ticket.id);
      await ticketService.claimTicket(ticket.id);
      toast.success(`Ticket #${ticket.id} assigned to you`);
      await fetchQueues();
      onTicketClaimed?.(ticket.id);
    } catch (err) {
      toast.error(err?.detail || err?.message || 'Failed to self-assign ticket');
    } finally {
      setClaimingId(null);
    }
  };

  const shownTickets = activeTab === 'assigned' ? assignedTickets : availableTickets;

  return (
    <div className="surface-card-3d overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            My Tickets &amp; Available Queue
          </h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Assigned work or unassigned tickets from your {initialAgent ? 'Initial Triage / Department' : 'Department'} queue
          </p>
        </div>

        <Link
          to={activeTab === 'assigned' ? '/tickets?scope=assigned_to_me' : '/tickets?scope=department_queue'}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
        >
          <span>Open Inbox</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="flex items-center gap-1 border-b border-gray-100 dark:border-gray-800 px-5 pt-2">
        <button
          type="button"
          onClick={() => setActiveTab('assigned')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === 'assigned'
              ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
              : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          Assigned to Me ({assignedTickets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('available')}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === 'available'
              ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
              : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400'
          }`}
        >
          <Inbox className="h-3.5 w-3.5" />
          Available ({availableTickets.length})
        </button>
      </div>

      {loading ? (
        <div className="p-6 space-y-3 animate-pulse">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-gray-100 dark:bg-gray-800/70" />
          ))}
        </div>
      ) : shownTickets.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-400">
          {activeTab === 'assigned'
            ? 'No tickets currently assigned to you.'
            : 'No unassigned tickets waiting in your queue.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-800">
                <th className="py-2.5 pl-6 pr-3 text-left text-[11px] font-medium text-gray-400">Ticket</th>
                <th className="py-2.5 px-3 text-left text-[11px] font-medium text-gray-400">Queue</th>
                <th className="py-2.5 px-3 text-left text-[11px] font-medium text-gray-400">Priority</th>
                <th className="py-2.5 px-3 text-left text-[11px] font-medium text-gray-400">Status</th>
                <th className="py-2.5 pl-3 pr-6 text-right text-[11px] font-medium text-gray-400">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {shownTickets.map((ticket) => {
                const prio = (ticket.priority || 'low').toLowerCase();
                return (
                  <tr
                    key={ticket.id}
                    onClick={() => navigate(`/tickets/${ticket.id}`)}
                    className="dialer-row cursor-pointer hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                  >
                    <td className="py-3 pl-6 pr-3 max-w-xs">
                      <Link
                        to={`/tickets/${ticket.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-semibold text-gray-900 dark:text-white hover:underline block truncate"
                      >
                        #{ticket.id} · {ticket.title}
                      </Link>
                      <span className="text-[11px] text-gray-400">
                        {formatAge(ticket.created_at)} ago
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-gray-600 dark:text-gray-300">
                      {ticket.department?.name || (ticket.routing_stage === 'initial_triage' ? 'Initial Triage' : 'Unassigned')}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`text-xs font-semibold capitalize ${PRIORITY_DOT[prio] || PRIORITY_DOT.low}`}>
                        {prio}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-gray-600 dark:text-gray-300">
                      {ticket.status?.description || ticket.status?.name}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {activeTab === 'available' && (
                          <button
                            type="button"
                            disabled={claimingId === ticket.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClaimTicket(ticket);
                            }}
                            className="btn-black !px-2.5 !py-1 text-[11px] cursor-pointer"
                          >
                            <UserPlus className="h-3 w-3" />
                            {claimingId === ticket.id ? 'Claiming...' : 'Claim'}
                          </button>
                        )}
                        <Link
                          to={`/tickets/${ticket.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1 text-[11px] font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                        >
                          View
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AgentQueueSection;
