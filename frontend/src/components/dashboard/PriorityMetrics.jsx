import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { Flag } from 'lucide-react';
import { dashboardService } from '../../services/dashboard';
import Avatar from '../common/Avatar';

const PriorityMetrics = ({ startDate, endDate, programId = '', batchId = '' }) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [agentMetrics, setAgentMetrics] = useState([]);

  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const agentData = await dashboardService.getAgentPriorityMetrics(startDate, endDate, {
        programId,
        batchId,
      });
      setAgentMetrics(Array.isArray(agentData) ? agentData : []);
    } catch (err) {
      setError(err?.detail || 'Failed to load priority metrics');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, programId, batchId]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const handleAgentPriorityClick = (agentId, priority) => {
    navigate(`/tickets?agent_id=${agentId}&priority=${priority}&status=open,in-progress`);
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 animate-pulse">
        <div className="h-4 w-40 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
        <div className="h-48 rounded-xl bg-gray-100 dark:bg-gray-800/70" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-6 text-xs text-rose-700 dark:text-rose-300">
        {error}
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
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 shadow-subtle">
            <Flag className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            Priority Distribution by Agent
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          Active tickets grouped by urgency level
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto">
        <table className="min-w-full border-collapse">
          <thead className="sticky top-0 z-10 bg-white dark:!bg-zinc-900">
            <tr className="border-b border-gray-100 dark:border-gray-800">
              <th className="py-2 text-left text-[11px] font-medium text-gray-400">Agent</th>
              <th className="py-2 text-center text-[11px] font-medium text-rose-500">High</th>
              <th className="py-2 text-center text-[11px] font-medium text-amber-500">Medium</th>
              <th className="py-2 text-center text-[11px] font-medium text-emerald-600">Low</th>
              <th className="py-2 text-right text-[11px] font-medium text-gray-400">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {agentMetrics.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs text-gray-400">
                  No priority data available
                </td>
              </tr>
            ) : (
              agentMetrics.map((agent) => (
                <tr
                  key={agent.agent_id}
                  onClick={() =>
                    agent.total > 0 &&
                    navigate(`/tickets?agent_id=${agent.agent_id}&status=open,in-progress`)
                  }
                  className={`dialer-row hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 ${
                    agent.total > 0 ? 'cursor-pointer' : 'cursor-default'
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
                      disabled={agent.high <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.high > 0) handleAgentPriorityClick(agent.agent_id, 'high');
                      }}
                      className={`text-xs font-semibold tabular-nums ${
                        agent.high > 0
                          ? 'text-rose-600 dark:text-rose-400 hover:underline cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.high}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <button
                      type="button"
                      disabled={agent.medium <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.medium > 0) handleAgentPriorityClick(agent.agent_id, 'medium');
                      }}
                      className={`text-xs font-semibold tabular-nums ${
                        agent.medium > 0
                          ? 'text-amber-600 dark:text-amber-400 hover:underline cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.medium}
                    </button>
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <button
                      type="button"
                      disabled={agent.low <= 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (agent.low > 0) handleAgentPriorityClick(agent.agent_id, 'low');
                      }}
                      className={`text-xs font-semibold tabular-nums ${
                        agent.low > 0
                          ? 'text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer'
                          : 'text-gray-400 cursor-default'
                      }`}
                    >
                      {agent.low}
                    </button>
                  </td>
                  <td className="py-2.5 pl-2 text-right">
                    <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-xs font-semibold text-gray-900 dark:text-white tabular-nums">
                      {agent.total}
                    </span>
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

export default PriorityMetrics;
