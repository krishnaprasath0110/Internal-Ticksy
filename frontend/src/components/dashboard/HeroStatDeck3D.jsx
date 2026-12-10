import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';

const CARD_EASE = [0.16, 1, 0.3, 1];

const HeroCardShell = ({
  title,
  count,
  countSuffix = null,
  subtitle,
  gradientClass,
  borderClass,
  shadowClass,
  onClick,
  delay = 0,
  children,
}) => {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    }
  };

  return (
    <div className="card-3d-stage h-full">
      <m.div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        whileHover={{ y: -6, rotateX: 2.5, rotateY: -1.5, scale: 1.012 }}
        whileTap={{ y: -1, scale: 0.99 }}
        transition={{ duration: 0.24, delay, ease: CARD_EASE }}
        className={`group relative flex h-full cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] ${gradientClass} ${borderClass} ${shadowClass} p-5 sm:p-6 text-white select-none transition-shadow duration-200`}
      >
        {/* Top subtle gloss */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -left-10 h-32 w-48 rounded-full bg-white/15 blur-2xl"
        />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-white/80 leading-snug">
              {subtitle}
            </p>
          </div>

          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-white border border-white/25 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-white/30">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>

        {/* Hero Metric + Interactive Status Pills */}
        <div className="relative z-10 mt-5">
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl font-extrabold tracking-tight text-white tabular-nums drop-shadow-sm">
              {count}
            </span>
            {countSuffix}
          </div>
          <div className="mt-3.5 flex flex-wrap gap-2">{children}</div>
        </div>
      </m.div>
    </div>
  );
};

const HeroStatDeck3D = ({ ticketCounts = {} }) => {
  const navigate = useNavigate();

  const openCount = ticketCounts.open || 0;
  const inProgressCount = ticketCounts.in_progress || 0;
  const totalActive = openCount + inProgressCount;

  const resolvedCount = ticketCounts.resolved || 0;
  const closedCount = ticketCounts.closed || 0;
  const totalCompleted = resolvedCount + closedCount;

  const delayedOpen = ticketCounts.delayed_open || 0;
  const delayedInProgress = ticketCounts.delayed_in_progress || 0;
  const totalDelayed = delayedOpen + delayedInProgress;

  const grandTotal = ticketCounts.total || totalActive + totalCompleted;
  const completionRate = grandTotal > 0 ? Math.round((totalCompleted / grandTotal) * 100) : 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
      {/* Card 1: Active Queue (Violet 3D Card) */}
      <HeroCardShell
        title="Active Queue"
        count={totalActive}
        subtitle="Open & in-progress workload"
        gradientClass="bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#5B21B6] dark:from-[#6D28D9] dark:via-[#5B21B6] dark:to-[#4C1D95]"
        borderClass="border border-violet-300/40 border-b-[5px] border-b-[#3B0764]/65"
        shadowClass="shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_18px_36px_-14px_rgba(109,40,217,0.5)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_24px_44px_-12px_rgba(109,40,217,0.65)]"
        onClick={() => navigate('/tickets?status=open,in-progress')}
        delay={0}
      >
        <Link
          to="/tickets?status=open"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-300" />
          <span>{openCount} Open</span>
        </Link>
        <Link
          to="/tickets?status=in-progress"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          <span className="h-2 w-2 rounded-full bg-amber-300" />
          <span>{inProgressCount} In Progress</span>
        </Link>
      </HeroCardShell>

      {/* Card 2: Resolved & Closed (Electric Blue 3D Card) */}
      <HeroCardShell
        title="Resolved & Closed"
        count={totalCompleted}
        countSuffix={
          <span className="rounded-lg bg-white/18 border border-white/20 px-2 py-0.5 text-xs font-semibold text-white/95 tabular-nums">
            {completionRate}%
          </span>
        }
        subtitle="Solved & completed tickets"
        gradientClass="bg-gradient-to-br from-[#2563EB] via-[#3B82F6] to-[#1D4ED8] dark:from-[#1D4ED8] dark:via-[#1E40AF] dark:to-[#1E3A8A]"
        borderClass="border border-sky-200/40 border-b-[5px] border-b-[#172554]/65"
        shadowClass="shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_18px_36px_-14px_rgba(37,99,235,0.48)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_24px_44px_-12px_rgba(37,99,235,0.62)]"
        onClick={() => navigate('/tickets?status=closed')}
        delay={0.05}
      >
        <Link
          to="/tickets?status=resolved"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          <span className="h-2 w-2 rounded-full bg-sky-200" />
          <span>{resolvedCount} Resolved</span>
        </Link>
        <Link
          to="/tickets?status=closed"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          <span className="h-2 w-2 rounded-full bg-indigo-200" />
          <span>{closedCount} Closed</span>
        </Link>
      </HeroCardShell>

      {/* Card 3: Delayed SLA (Vibrant Pink / Rose 3D Card) */}
      <HeroCardShell
        title="Delayed SLA"
        count={totalDelayed}
        subtitle="Active tickets past SLA target"
        gradientClass="bg-gradient-to-br from-[#EC4899] via-[#F43F5E] to-[#E11D48] dark:from-[#DB2777] dark:via-[#BE185D] dark:to-[#881337]"
        borderClass="border border-pink-200/40 border-b-[5px] border-b-[#881337]/65"
        shadowClass="shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_18px_36px_-14px_rgba(236,72,153,0.48)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_24px_44px_-12px_rgba(236,72,153,0.62)]"
        onClick={() => navigate('/tickets?delayed=true&status=open,in-progress')}
        delay={0.1}
      >
        <Link
          to="/tickets?delayed=true&status=open"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          {delayedOpen > 0 && <span className="h-2 w-2 rounded-full bg-yellow-300 animate-pulse" />}
          <span>{delayedOpen} Open</span>
        </Link>
        <Link
          to="/tickets?delayed=true&status=in-progress"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm transition-colors tabular-nums"
        >
          <span>{delayedInProgress} In Progress</span>
        </Link>
      </HeroCardShell>
    </div>
  );
};

export default HeroStatDeck3D;
