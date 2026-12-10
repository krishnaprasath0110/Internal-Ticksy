import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban } from 'lucide-react';

const AgentMetrics = ({ agent, tickets = [], categoryBreakdown = [] }) => {
  const navigate = useNavigate();

  if (!agent) return null;

  const calculatePercentage = (value, total) => {
    if (!total) return 0;
    return Math.round((value / total) * 100);
  };

  const getStatusValue = (status) => {
    if (!status) return '';
    if (typeof status === 'string') return status.toLowerCase();
    if (typeof status === 'object' && status.name) return status.name.toLowerCase();
    return '';
  };

  const ticketCounts = {
    open: tickets.filter((t) => getStatusValue(t.status) === 'open').length,
    in_progress: tickets.filter((t) => getStatusValue(t.status) === 'in-progress').length,
    closed: tickets.filter((t) => ['closed', 'resolved'].includes(getStatusValue(t.status))).length,
    not_applicable: tickets.filter((t) => getStatusValue(t.status) === 'not-applicable').length,
    delayed: tickets.filter((t) => t.is_delayed === true).length,
  };

  const totalTickets = tickets.length;

  const summaryStats = [
    { label: 'Total', value: totalTickets, bar: 'bg-gray-900 dark:bg-white', status: null, isDelayed: false },
    { label: 'Open', value: ticketCounts.open, bar: 'bg-emerald-500', status: 'open', isDelayed: false },
    { label: 'In Progress', value: ticketCounts.in_progress, bar: 'bg-amber-500', status: 'in-progress', isDelayed: false },
    { label: 'Closed', value: ticketCounts.closed, bar: 'bg-blue-500', status: 'closed', isDelayed: false },
    { label: 'Delayed', value: ticketCounts.delayed, bar: 'bg-rose-500', status: null, isDelayed: true },
  ];

  const statusRows = [
    { key: 'open', label: 'Open', dot: 'bg-emerald-500' },
    { key: 'in_progress', label: 'In Progress', dot: 'bg-amber-500' },
    { key: 'closed', label: 'Closed', dot: 'bg-blue-500' },
    { key: 'not_applicable', label: 'N/A', dot: 'bg-gray-400' },
    { key: 'delayed', label: 'Delayed', dot: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {summaryStats.map((stat) => {
          const pct = calculatePercentage(stat.value, totalTickets);
          const clickable = (stat.status !== null || stat.isDelayed) && stat.value > 0;
          const handleClick = () => {
            if (stat.isDelayed) {
              navigate(`/tickets?delayed=true&agent_id=${agent.id}`);
            } else if (stat.status) {
              navigate(`/tickets?status=${stat.status}&agent_id=${agent.id}`);
            }
          };

          return (
            <button
              key={stat.label}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && handleClick()}
              className={`text-left rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-950/50 p-4 shadow-subtle transition-all ${
                clickable
                  ? 'hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-card active:scale-[0.99] cursor-pointer'
                  : 'cursor-default'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">{stat.label}</div>
              <div className="mt-1 text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {stat.value}
              </div>
              <div className="mt-2 h-1 w-full rounded-full bg-gray-200/70 dark:bg-gray-800 overflow-hidden">
                <div className={`h-full rounded-full ${stat.bar}`} style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      <div>
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
          <FolderKanban className="h-3.5 w-3.5" />
          <span>Category Breakdown</span>
        </div>

        {!categoryBreakdown || categoryBreakdown.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 dark:border-gray-800 py-8 text-center text-xs text-gray-400">
            No category breakdown available for this agent.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {categoryBreakdown.map((category, idx) => {
              const catTotal =
                (category.open || 0) +
                (category.in_progress || 0) +
                (category.closed || 0) +
                (category.not_applicable || 0);

              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/40 p-4 sm:p-5 shadow-subtle"
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                        {category.name || category.category || 'Uncategorized'}
                      </div>
                      <div className="text-[11px] text-gray-400 truncate">
                        {category.department_name || category.department || 'General'}
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-gray-900 dark:text-white tabular-nums">
                      {catTotal}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {statusRows.map((st) => {
                      const val = category[st.key] || 0;
                      const pct = calculatePercentage(val, catTotal);
                      return (
                        <div key={st.key} className="flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                          <span className="font-medium text-gray-700 dark:text-gray-300 tabular-nums">
                            {val} <span className="text-gray-400">({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentMetrics;
