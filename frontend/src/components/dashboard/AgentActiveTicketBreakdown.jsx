import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { Users } from 'lucide-react';
import { dashboardService } from '../../services/dashboard';
import Avatar from '../common/Avatar';
import OpenTicketPeopleStack from '../tickets/OpenTicketPeopleStack';

const AgentActiveTicketBreakdown = ({ programId = '', batchId = '' }) => {
  const navigate = useNavigate();
  const [agentMetrics, setAgentMetrics] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAgentMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const data = await dashboardService.getAgentOpenTicketAgeingMetrics(null, null, { programId, batchId });
      setAgentMetrics(data || []);
    } catch (err) {
      console.error('Error fetching agent active ticket metrics:', err);
    } finally {
      setLoading(false);
    }
  }, [programId, batchId]);

  useEffect(() => {
    fetchAgentMetrics();
  }, [fetchAgentMetrics]);

  const handleAgentStatusClick = (agentId, status) => {
    const params = new URLSearchParams({ agent_id: String(agentId) });
    if (status === 'open') params.set('status', 'open');
    else if (status === 'in-progress') params.set('status', 'in-progress');
    else params.set('status', 'open,in-progress');
    navigate(`/tickets?${params.toString()}`);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 animate-pulse">
        <div className="h-4 w-52 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
        <div className="h-48 rounded-xl bg-gray-100 dark:bg-gray-800/70" />
      </div>
    );
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-card-3d flex flex-col h-full xl:max-h-[520px] p-5 sm:p-6"
    >
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 shadow-subtle">
            <Users className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Agent-wise Active Breakdown
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          Open, in progress, and total active workload
        </p>

        <div className="mt-3">
          <OpenTicketPeopleStack
            people={agentMetrics
              .filter((a) => (a.total_active || a.open || 0) > 0)
              .map((a) => ({
                id: a.agent_id,
                name: a.agent_name,
                email: '',
                openCount: a.total_active ?? a.open ?? 0,
              }))}
            onSelectPerson={(id) => id && handleAgentStatusClick(id, 'active')}
            maxVisible={6}
            label="Active"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
        <table className="min-w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-white dark:!bg-zinc-900">
            <tr className="border-b border-gray-100 dark:border-gray-800">
              <th className="py-2 text-left text-[11px] font-medium text-gray-400">Agent</th>
              <th className="py-2 text-center text-[11px] font-medium text-gray-400">Open</th>
              <th className="py-2 text-center text-[11px] font-medium text-gray-400">In Progress</th>
              <th className="py-2 text-right text-[11px] font-medium text-gray-400">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {agentMetrics.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-gray-400">
                  No active tickets assigned
                </td>
              </tr>
            ) : (
              agentMetrics.map((agent) => (
                <tr
                  key={agent.agent_id}
                  onClick={() => agent.total_active > 0 && handleAgentStatusClick(agent.agent_id, 'active')}
                  className={`dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 ${
                    agent.total_active > 0 ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={agent.agent_name} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                          {agent.agent_name}
                        </div>
                        {agent.departments?.length > 0 && (
                          <div className="text-[11px] text-gray-400 truncate">
                            {agent.departments.join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <button
                      type="button"
                      disabled={agent.open <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.open > 0) handleAgentStatusClick(agent.agent_id, 'open');
                      }}
                      className={`text-xs font-semibold tabular-nums ${
                        agent.open > 0
                          ? 'text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.open}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <button
                      type="button"
                      disabled={agent.in_progress <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.in_progress > 0) handleAgentStatusClick(agent.agent_id, 'in-progress');
                      }}
                      className={`text-xs font-semibold tabular-nums ${
                        agent.in_progress > 0
                          ? 'text-amber-600 dark:text-amber-400 hover:underline cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.in_progress}
                    </button>
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <button
                      type="button"
                      disabled={agent.total_active <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.total_active > 0) handleAgentStatusClick(agent.agent_id, 'active');
                      }}
                      className={`rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-xs font-semibold tabular-nums ${
                        agent.total_active > 0
                          ? 'text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-gray-700 cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.total_active}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </m.div>
  );
};

export default AgentActiveTicketBreakdown;
