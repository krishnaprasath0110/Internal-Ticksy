import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import {
  ChevronDown,
  Plus,
  Ticket,
  UserPlus,
  UserCheck,
  Circle,
  CircleDashed,
  Check,
  CheckCircle2,
  Archive,
  AlertOctagon,
  Ban,
  Users,
  Building2,
  Layers,
  Tag,
  Mail,
  Clock,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  isAdmin as checkAdmin,
  isGlobalViewer,
  isDepartmentManager,
  isAgent,
  isInitialAgent,
  isWatcher,
  isGeneralManager,
} from '../../utils/roles';

const Sidebar = ({ ticketCounts = {}, onNavigateMobile }) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = checkAdmin(user);
  const isGlobal = isGlobalViewer(user);
  const isInitial = isInitialAgent(user);
  const canCreate = !isWatcher(user) && !isGeneralManager(user);
  const canViewArchived = Boolean(user && (isGlobal || isDepartmentManager(user)));

  const [openSections, setOpenSections] = useState({
    tickets: true,
    organization: true,
  });
  const [showMoreStatuses, setShowMoreStatuses] = useState(false);

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const searchParams = new URLSearchParams(location.search);
  const currentScope = searchParams.get('scope') || 'all';
  const currentStatus = searchParams.get('status') || '';
  const currentDelayed = searchParams.get('delayed') || '';
  const isTicketsRoute = location.pathname === '/tickets';

  const navigateTickets = (nextParams = {}) => {
    const params = new URLSearchParams();
    Object.entries(nextParams).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const qs = params.toString();
    navigate(qs ? `/tickets?${qs}` : '/tickets');
    onNavigateMobile?.();
  };

  const queueItems = [
    {
      key: 'all',
      label: 'All',
      icon: Ticket,
      count: ticketCounts?.total,
      active: isTicketsRoute && currentScope === 'all' && !currentStatus && !currentDelayed,
      onClick: () => navigateTickets({}),
    },
    ...(isGlobal || isInitial
      ? [
          {
            key: 'initial_triage',
            label: 'Unassigned',
            icon: UserPlus,
            count: undefined,
            active: isTicketsRoute && currentScope === 'initial_triage',
            onClick: () => navigateTickets({ scope: 'initial_triage' }),
          },
        ]
      : isDepartmentManager(user) || (isAgent(user) && user?.department_id)
      ? [
          {
            key: 'department_queue',
            label: 'Dept Queue',
            icon: UserPlus,
            count: undefined,
            active: isTicketsRoute && currentScope === 'department_queue',
            onClick: () => navigateTickets({ scope: 'department_queue' }),
          },
        ]
      : []),
    ...(isAgent(user) || isDepartmentManager(user) || isGlobal
      ? [
          {
            key: 'assigned_to_me',
            label: 'My open',
            icon: UserCheck,
            count: undefined,
            active: isTicketsRoute && currentScope === 'assigned_to_me',
            onClick: () => navigateTickets({ scope: 'assigned_to_me' }),
          },
        ]
      : []),
  ];

  const statusItems = [
    {
      key: 'open',
      label: 'Open',
      icon: Circle,
      count: ticketCounts?.open,
      active: isTicketsRoute && currentStatus === 'open' && !currentDelayed,
      onClick: () => navigateTickets({ status: 'open' }),
    },
    {
      key: 'in-progress',
      label: 'In Progress',
      icon: CircleDashed,
      count: ticketCounts?.in_progress,
      active: isTicketsRoute && currentStatus === 'in-progress',
      onClick: () => navigateTickets({ status: 'in-progress' }),
    },
    {
      key: 'resolved',
      label: 'Resolved',
      icon: Check,
      count: ticketCounts?.resolved,
      active: isTicketsRoute && currentStatus === 'resolved',
      onClick: () => navigateTickets({ status: 'resolved' }),
    },
    {
      key: 'closed',
      label: 'Closed',
      icon: CheckCircle2,
      count: ticketCounts?.closed,
      active: isTicketsRoute && currentStatus === 'closed',
      onClick: () => navigateTickets({ status: 'closed' }),
    },
  ];

  const extraItems = [
    ...(canViewArchived
      ? [
          {
            key: 'archived',
            label: 'Archive',
            icon: Archive,
            count: undefined,
            active: isTicketsRoute && currentScope === 'archived',
            onClick: () => navigateTickets({ scope: 'archived' }),
          },
        ]
      : []),
    {
      key: 'delayed',
      label: 'Delayed',
      icon: AlertOctagon,
      count: ticketCounts?.delayed,
      active: isTicketsRoute && currentDelayed === 'true',
      onClick: () => navigateTickets({ delayed: 'true' }),
    },
    {
      key: 'not-applicable',
      label: 'Not Applicable',
      icon: Ban,
      count: ticketCounts?.not_applicable,
      active: isTicketsRoute && currentStatus === 'not-applicable',
      onClick: () => navigateTickets({ status: 'not-applicable' }),
    },
  ];

  const adminItems = [
    { label: 'Users & Agents', to: '/agents', icon: Users },
    { label: 'Departments', to: '/departments', icon: Building2 },
    { label: 'Courses / Teams', to: '/teams', icon: Layers },
    { label: 'Categories', to: '/categories', icon: Tag },
    { label: 'Support Emails', to: '/support-emails', icon: Mail },
    { label: 'SLA, TAT & FRT', to: '/settings', icon: Clock },
  ];

  return (
    <div className="flex flex-col h-full bg-[#F4F6FA] dark:bg-[#090B10] px-3 py-3.5 overflow-y-auto select-none">
      {/* Header matching inbox layout ("Inbox" + black circular "+") */}
      <div className="flex items-center justify-between px-2 mb-4">
        <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
          Inbox
        </span>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              navigate('/tickets/new');
              onNavigateMobile?.();
            }}
            title="New Ticket"
            aria-label="New Ticket"
            className="btn-black !p-0 flex h-6 w-6 items-center justify-center !rounded-full hover:scale-105"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
          </button>
        )}
      </div>

      {/* Collapsible Tickets Section */}
      <div className="mb-4">
        <button
          type="button"
          onClick={() => toggleSection('tickets')}
          className="flex w-full items-center justify-between px-2 py-1.5 text-xs font-semibold text-gray-800 dark:text-gray-200 hover:text-gray-950 dark:hover:text-white transition-colors"
        >
          <span>Tickets</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-gray-500 transition-transform duration-200 ${
              openSections.tickets ? 'rotate-0' : '-rotate-90'
            }`}
          />
        </button>

        <div className={`accordion-grid ${openSections.tickets ? 'is-open' : ''}`}>
          <div className="pt-1 space-y-0.5">
            {queueItems.map((item) => (
              <QueueButton key={item.key} item={item} />
            ))}

            <div className="my-2 border-t border-gray-200/80 dark:border-gray-800 mx-2" />

            {statusItems.map((item) => (
              <QueueButton key={item.key} item={item} />
            ))}

            <div className="my-2 border-t border-gray-200/80 dark:border-gray-800 mx-2" />

            {/* Smooth More / Less accordion */}
            <div className={`accordion-grid ${showMoreStatuses ? 'is-open' : ''}`}>
              <div className="space-y-0.5 pb-0.5">
                {extraItems.map((item) => (
                  <QueueButton key={item.key} item={item} />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMoreStatuses((prev) => !prev)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-200/50 dark:hover:bg-gray-800/60 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showMoreStatuses ? 'rotate-180' : 'rotate-0'
                }`}
              />
              <span>{showMoreStatuses ? 'Less' : 'More'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Analytics shortcut */}
      <div className="mb-4">
        <Link
          to="/dashboard"
          onClick={() => onNavigateMobile?.()}
          className={`group relative flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-150 active:scale-[0.98] ${
            location.pathname === '/dashboard'
              ? 'text-slate-900 dark:text-white font-semibold'
              : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/55 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100 font-medium'
          }`}
        >
          {location.pathname === '/dashboard' && (
            <m.span
              layoutId="sidebar-active-pill"
              transition={{ type: 'spring', stiffness: 480, damping: 36 }}
              className="absolute inset-0 rounded-xl bg-white dark:bg-zinc-800/90 shadow-subtle border border-slate-200/80 dark:border-zinc-700/70"
            />
          )}
          <BarChart3
            className={`relative z-10 h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 ${
              location.pathname === '/dashboard' ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
            }`}
            strokeWidth={1.75}
          />
          <span className="relative z-10 transition-transform duration-150 group-hover:translate-x-0.5">Analytics</span>
        </Link>
      </div>

      {/* Admin Organization Section */}
      {isAdmin && (
        <div>
          <button
            type="button"
            onClick={() => toggleSection('organization')}
            className="flex w-full items-center justify-between px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white transition-colors"
          >
            <span>Workspace</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                openSections.organization ? 'rotate-0' : '-rotate-90'
              }`}
            />
          </button>

          <div className={`accordion-grid ${openSections.organization ? 'is-open' : ''}`}>
            <div className="pt-1 space-y-0.5">
              {adminItems.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => onNavigateMobile?.()}
                    className={`group relative flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-150 active:scale-[0.98] ${
                      active
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/55 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100 font-medium'
                    }`}
                  >
                    {active && (
                      <m.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                        className="absolute inset-0 rounded-xl bg-white dark:bg-zinc-800/90 shadow-subtle border border-slate-200/80 dark:border-zinc-700/70"
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                        active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="relative z-10 truncate transition-transform duration-150 group-hover:translate-x-0.5">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const QueueButton = ({ item }) => {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={item.onClick}
      className={`group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[13px] transition-all duration-150 active:scale-[0.98] ${
        item.active
          ? 'text-slate-900 dark:text-white font-semibold'
          : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/55 dark:hover:bg-zinc-800/60 hover:text-slate-900 dark:hover:text-zinc-100 font-medium'
      }`}
    >
      {item.active && (
        <m.span
          layoutId="sidebar-active-pill"
          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
          className="absolute inset-0 rounded-xl bg-white dark:bg-zinc-800/90 shadow-subtle border border-slate-200/80 dark:border-zinc-700/70"
        />
      )}
      <span className="relative z-10 flex items-center gap-2.5 min-w-0 transition-transform duration-150 group-hover:translate-x-0.5">
        <Icon
          className={`h-4 w-4 shrink-0 ${
            item.active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-zinc-400'
          }`}
          strokeWidth={1.75}
        />
        <span className="truncate">{item.label}</span>
      </span>
      {typeof item.count === 'number' && (
        <span
          className={`relative z-10 text-xs tabular-nums ${
            item.active ? 'text-slate-700 dark:text-zinc-200 font-semibold' : 'text-slate-400 dark:text-zinc-500'
          }`}
        >
          {item.count}
        </span>
      )}
    </button>
  );
};

export default Sidebar;
