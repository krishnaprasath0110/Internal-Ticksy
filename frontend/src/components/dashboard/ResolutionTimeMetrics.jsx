import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { Clock } from 'lucide-react';
import { dashboardService } from '../../services/dashboard';

const ResolutionTimeMetrics = ({ programId = '', batchId = '' }) => {
  const navigate = useNavigate();
  const [openMetrics, setOpenMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOpenMetrics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await dashboardService.getOpenTicketAgeingMetrics(null, null, { programId, batchId });
      setOpenMetrics(data);
    } catch {
      setError('Failed to load open ticket analysis');
    } finally {
      setLoading(false);
    }
  }, [programId, batchId]);

  useEffect(() => {
    fetchOpenMetrics();
  }, [fetchOpenMetrics]);

  const handleStatusClick = (status) => {
    const params = new URLSearchParams();
    if (status === 'open') params.set('status', 'open');
    else if (status === 'in-progress') params.set('status', 'in-progress');
    else params.set('status', 'open,in-progress');
    if (programId) params.set('program_id', programId);
    if (batchId) params.set('batch_id', batchId);
    navigate(`/tickets?${params.toString()}`);
  };

  const handleFrtBucketClick = (bucketKey) => {
    const count = openMetrics?.[bucketKey] || 0;
    if (count <= 0) return;
    const bucket = bucketKey.replace('frt_', '');
    const params = new URLSearchParams({ status: 'open,in-progress', frt_bucket: bucket });
    if (programId) params.set('program_id', programId);
    if (batchId) params.set('batch_id', batchId);
    navigate(`/tickets?${params.toString()}`);
  };

  if (loading && !openMetrics) {
    return (
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 animate-pulse">
        <div className="h-4 w-40 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
        <div className="grid grid-cols-2 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-gray-100 dark:bg-gray-800/70" />
          ))}
        </div>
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

  if (!openMetrics) return null;

  const totalActive = openMetrics.total_active || 0;
  const thresholds = openMetrics.thresholds || {};
  const lowMax = thresholds.low_max ?? 12;
  const medMax = thresholds.medium_max ?? 20;
  const highMax = thresholds.high_max ?? 24;

  const buckets = [
    {
      key: 'frt_low',
      label: 'Low',
      hint: `0–${lowMax}h without reply`,
      dot: 'bg-emerald-500',
      bar: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      key: 'frt_medium',
      label: 'Medium',
      hint: `${lowMax}–${medMax}h without reply`,
      dot: 'bg-amber-500',
      bar: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
    },
    {
      key: 'frt_high',
      label: 'High',
      hint: `${medMax}–${highMax}h without reply`,
      dot: 'bg-orange-500',
      bar: 'bg-orange-500',
      text: 'text-orange-700 dark:text-orange-300',
    },
    {
      key: 'frt_breached',
      label: 'Breached',
      hint: `Over ${highMax}h without reply`,
      dot: 'bg-rose-500',
      bar: 'bg-rose-500',
      text: 'text-rose-700 dark:text-rose-300',
    },
  ];

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-card-3d flex flex-col h-full p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 shadow-subtle">
              <Clock className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
              Open Ticket FRT Ageing
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Active tickets awaiting first response
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openMetrics.open > 0 && handleStatusClick('open')}
            className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors tabular-nums"
          >
            {openMetrics.open} Open
          </button>
          <button
            type="button"
            onClick={() => openMetrics.in_progress > 0 && handleStatusClick('in-progress')}
            className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors tabular-nums"
          >
            {openMetrics.in_progress} In Progress
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
        {buckets.map((b) => {
          const count = openMetrics[b.key] || 0;
          const pct = totalActive > 0 ? Math.round((count / totalActive) * 100) : 0;
          return (
            <button
              key={b.key}
              type="button"
              disabled={count <= 0}
              onClick={() => handleFrtBucketClick(b.key)}
              className={`text-left rounded-2xl border border-slate-200/90 border-b-[3px] border-b-slate-300/80 dark:border-zinc-800 dark:border-b-zinc-950 bg-gradient-to-br from-slate-50/70 to-white dark:from-zinc-950/60 dark:to-zinc-900 p-4 sm:p-5 shadow-subtle transition-all duration-150 ${
                count > 0
                  ? 'hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-zinc-700 hover:shadow-card active:translate-y-0 cursor-pointer'
                  : 'opacity-75 cursor-default'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${b.text}`}>
                  <span className={`h-2 w-2 rounded-full ${b.dot}`} />
                  {b.label}
                </span>
                <span className="text-[11px] font-medium text-slate-400 tabular-nums">{pct}%</span>
              </div>
              <div className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {count}
              </div>
              <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">{b.hint}</div>
              <div className="mt-3 h-1 w-full rounded-full bg-gray-200/80 dark:bg-gray-800 overflow-hidden">
                <div className={`h-full rounded-full ${b.bar} transition-all duration-300`} style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>
    </m.div>
  );
};

export default ResolutionTimeMetrics;
