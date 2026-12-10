import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { dashboardService } from '../../services/dashboard';

const ClosureSlaHealth = ({ programId = '', batchId = '' }) => {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await dashboardService.getClosureSlaMetrics({ programId, batchId });
      setMetrics(data);
    } catch (err) {
      setError(err?.detail || 'Failed to load SLA health metrics');
    } finally {
      setLoading(false);
    }
  }, [programId, batchId]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const handleBucketClick = (sectionKey, bucketKey, count) => {
    if (!count || count <= 0) return;
    const params = new URLSearchParams({
      status: 'open,in-progress',
      closure_sla: `${sectionKey}:${bucketKey}`,
    });
    if (programId) params.set('program_id', programId);
    if (batchId) params.set('batch_id', batchId);
    navigate(`/tickets?${params.toString()}`);
  };

  if (loading && !metrics) {
    return (
      <div className="rounded-2xl border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 p-6 animate-pulse">
        <div className="h-4 w-36 rounded bg-gray-200 dark:bg-gray-800 mb-4" />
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

  if (!metrics) return null;

  const thresholds = metrics.thresholds || {};
  const lowMax = thresholds.low_max ?? 20;
  const medMax = thresholds.medium_max ?? 45;
  const highMax = thresholds.high_max ?? 70;
  const sectionData = metrics.resolution_72h || {};
  const total = sectionData.total || 0;
  const approaching = sectionData.high || 0;
  const breached = sectionData.breached || 0;

  const buckets = [
    {
      key: 'low',
      label: 'Low',
      hint: `0–${lowMax}h from creation`,
      dot: 'bg-emerald-500',
      bar: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      key: 'medium',
      label: 'Medium',
      hint: `${lowMax}–${medMax}h from creation`,
      dot: 'bg-amber-500',
      bar: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
    },
    {
      key: 'high',
      label: 'Approaching',
      hint: `${medMax}–${highMax}h from creation`,
      dot: 'bg-orange-500',
      bar: 'bg-orange-500',
      text: 'text-orange-700 dark:text-orange-300',
    },
    {
      key: 'breached',
      label: 'Overdue',
      hint: `Over ${highMax}h limit`,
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
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 shadow-subtle">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
              SLA Health ({highMax}h Limit)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Active tickets tracked against aging thresholds
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-700 dark:text-gray-300 tabular-nums">
            {total} Active
          </span>
          {approaching > 0 && (
            <span className="rounded-full bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 tabular-nums">
              {approaching} Approaching
            </span>
          )}
          {breached > 0 && (
            <span className="rounded-full bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300 tabular-nums">
              {breached} Breached
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
        {buckets.map((b) => {
          const count = sectionData[b.key] || 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <button
              key={b.key}
              type="button"
              disabled={count <= 0}
              onClick={() => handleBucketClick('resolution_72h', b.key, count)}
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

export default ClosureSlaHealth;
