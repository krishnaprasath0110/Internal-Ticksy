import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import {
  Inbox,
  BarChart3,
  Users,
  Building2,
  SlidersHorizontal,
  UserCircle,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isAdmin as checkAdmin } from '../../utils/roles';

const IconRail = ({ sidebarCollapsed, onToggleSidebar }) => {
  const { user } = useAuth();
  const location = useLocation();
  const isAdmin = checkAdmin(user);

  const items = [
    {
      key: 'tickets',
      label: 'Inbox',
      to: '/tickets',
      icon: Inbox,
      match: (p) => p.startsWith('/tickets'),
    },
    {
      key: 'dashboard',
      label: 'Analytics',
      to: '/dashboard',
      icon: BarChart3,
      match: (p) => p.startsWith('/dashboard'),
    },
    ...(isAdmin
      ? [
          {
            key: 'agents',
            label: 'Users & Agents',
            to: '/agents',
            icon: Users,
            match: (p) => p.startsWith('/agents') || p.startsWith('/employees'),
          },
          {
            key: 'org',
            label: 'Organization',
            to: '/departments',
            icon: Building2,
            match: (p) =>
              p.startsWith('/departments') ||
              p.startsWith('/teams') ||
              p.startsWith('/categories'),
          },
          {
            key: 'settings',
            label: 'Settings & SLA',
            to: '/settings',
            icon: SlidersHorizontal,
            match: (p) => p.startsWith('/settings') || p.startsWith('/support-emails'),
          },
        ]
      : []),
  ];

  return (
    <aside className="hidden lg:flex flex-col items-center justify-between w-[58px] shrink-0 py-3 bg-[#F4F6FA] dark:bg-[#090B10] select-none">
      <div className="flex flex-col items-center gap-4 w-full">
        {/* Brand Mark */}
        <Link
          to="/tickets"
          title="Int-Ticksy By Futurense"
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 shadow-card hover:shadow-card-hover active:scale-95 transition-all duration-150"
        >
          <img
            src="/img/fut-favicon.png"
            alt="Int-Ticksy"
            className="h-5 w-5 object-contain"
          />
        </Link>

        {/* Primary Navigation Icons */}
        <nav className="flex flex-col items-center gap-1.5 w-full px-2">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.key}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={`group relative flex h-9 w-9 items-center justify-center rounded-xl active:scale-95 transition-all duration-150 ${
                  active
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-zinc-800/70'
                }`}
              >
                {active && (
                  <m.span
                    layoutId="rail-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-white dark:bg-zinc-800 shadow-card border border-slate-200/80 dark:border-zinc-700"
                  />
                )}
                <Icon className="relative z-10 h-[18px] w-[18px]" strokeWidth={1.75} />
                <span className="pointer-events-none absolute left-full ml-2.5 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-[11px] font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 dark:bg-gray-700 z-40">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Collapse Sidebar + Profile */}
      <div className="flex flex-col items-center gap-1.5 px-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex h-9 w-9 items-center justify-center rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-200/60 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-800/70 transition-colors"
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>
        <Link
          to="/profile"
          title="Profile"
          aria-label="Profile"
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
            location.pathname === '/profile'
              ? 'bg-[#E6E7EB] dark:bg-gray-800 text-gray-900 dark:text-white'
              : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/60 dark:text-gray-400 dark:hover:text-white dark:hover:bg-gray-800/70'
          }`}
        >
          <UserCircle className="h-[18px] w-[18px]" strokeWidth={1.75} />
        </Link>
      </div>
    </aside>
  );
};

export default IconRail;
