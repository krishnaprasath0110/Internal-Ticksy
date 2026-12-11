import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { Timer, CheckCircle2, Clock } from 'lucide-react';
import { ticketService } from '../../services/ticket';
import Avatar from '../common/Avatar';

const FRTMetrics = ({ programId = '', batchId = '' }) => {
  const navigate = useNavigate();
  const [overallFRT, setOverallFRT] = useState(null);
  const [agentFRT, setAgentFRT] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchFRTMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const [overall, agents] = await Promise.all([
        ticketService.getOverallFRT({ programId, batchId }),
        ticketService.getAgentFRT({ programId, batchId }),
      ]);
      setOverallFRT(overall);
      const activeAgents = (agents || [])
        .filter((a) => a.total_tickets > 0)
        .sort((a, b) => b.average_frt_hours - a.average_frt_hours);
      setAgentFRT(activeAgents);
    } catch (err) {
      console.error('Error fetching FRT metrics:', err);
    } finally {
      setLoading(false);
    }
  }, [programId, batchId]);

  useEffect(() => {
    fetchFRTMetrics();
  }, [fetchFRTMetrics]);

  const formatHours = (hours) => {
    if (!hours || hours <= 0) return '0m';
    if (hours < 1) return `${Math.round(hours * 60)}m`;
    if (hours < 24) return `${hours.toFixed(1)}h`;
    const days = Math.floor(hours / 24);
    const rem = Math.round(hours % 24);
    return `${days}d ${rem}h`;
  };

  const getPerformanceBadge = (hours) => {
    if (hours <= 2) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
    if (hours <= 8) return 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300';
    if (hours <= 24) return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
    return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300';
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 animate-pulse">
        <div className="h-4 w-48 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
        <div className="h-32 rounded-xl bg-gray-100 dark:bg-gray-800/70" />
      </div>
    );
  }

  const respondedPct =
    overallFRT && overallFRT.total_tickets > 0
      ? Math.round((overallFRT.responded_tickets / overallFRT.total_tickets) * 100)
      : 0;

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-card-3d overflow-hidden"
    >
      <div className="border-b border-gray-100 dark:border-gray-800 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 shadow-subtle">
            <Timer className="h-3.5 w-3.5" strokeWidth={2} />
          </span>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
            First Response Time (FRT) Analysis
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
          Average speed to first agent reply across the team
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Overall Summary */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-zinc-800 bg-gradient-to-br from-slate-50/85 via-white to-sky-50/35 dark:from-zinc-900 dark:via-zinc-900 dark:to-sky-950/20 p-5 sm:p-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Overall Performance
          </div>

          {overallFRT && (
            <>
              <div className="flex items-baseline gap-2 mb-5">
                <span className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {formatHours(overallFRT.average_frt_hours)}
                </span>
                <span className="text-xs text-slate-400">avg first reply</span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Responded
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                    {overallFRT.responded_tickets} / {overallFRT.total_tickets}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    Pending reply
                  </span>
                  <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                    {overallFRT.pending_tickets}
                  </span>
                </div>

                <div className="pt-1">
                  <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${respondedPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Agent FRT Table */}
        <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-3">
            Agent Response Breakdown
          </div>

          {agentFRT.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-center text-xs text-gray-400">
              No FRT records available yet
            </div>
          ) : (
            <div className="flex-1 min-h-0 max-h-[380px] overflow-y-auto overflow-x-auto">
              <table className="min-w-full border-collapse">
                <thead className="sticky top-0 z-10 bg-white dark:!bg-zinc-900">
                  <tr className="border-b border-gray-100 dark:border-gray-800">
                    <th className="py-2 text-left text-[11px] font-medium text-gray-400">Agent</th>
                    <th className="py-2 text-center text-[11px] font-medium text-gray-400">Avg FRT</th>
                    <th className="py-2 text-right text-[11px] font-medium text-gray-400">Responded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {agentFRT.map((agent) => (
                    <tr
                      key={agent.agent_id}
                      onClick={() => navigate(`/tickets?agent_id=${agent.agent_id}`)}
                      className="dialer-row cursor-pointer hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={agent.agent_name} email={agent.agent_email || ''} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                              {agent.agent_name}
                            </div>
                            {agent.department_name && (
                              <div className="text-[11px] text-gray-400 truncate">
                                {agent.department_name}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${getPerformanceBadge(
                            agent.average_frt_hours
                          )}`}
                        >
                          {formatHours(agent.average_frt_hours)}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right text-xs font-medium text-gray-700 dark:text-gray-300 tabular-nums">
                        {agent.responded_tickets} / {agent.total_tickets}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </m.div>
  );
};

export default FRTMetrics;
