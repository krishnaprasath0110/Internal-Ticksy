import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import {
  Search,
  Bell,
  Menu,
  Moon,
  Sun,
  LogOut,
  User as UserIcon,
  CheckCheck,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { formatRoleLabel, isInitialAgent } from '../../utils/roles';
import { notificationService } from '../../services/notification';
import Avatar from '../common/Avatar';

const Navbar = ({ ticketCounts = {}, onOpenCommandPalette, onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);

  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const data = await notificationService.getNotifications(false, 12);
        if (!cancelled && Array.isArray(data)) {
          setNotifications((prev) => {
            if (
              prev.length === data.length &&
              prev.every((n, idx) => n.id === data[idx]?.id && n.is_read === data[idx]?.is_read)
            ) {
              return prev;
            }
            return data;
          });
        }
      } catch {
        // Silent fail for non-critical header widget
      }
    };
    load();
    const timer = setInterval(load, 45000);
    const onVisibilityChange = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const activeTicketsCount = (ticketCounts?.open || 0) + (ticketCounts?.in_progress || 0);
  const delayedCount = ticketCounts?.delayed || 0;

  const handleMarkRead = async (notif) => {
    if (!notif.is_read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
      );
      notificationService.markAsRead(notif.id).catch(() => {});
    }
    setNotifOpen(false);
    if (notif.ticket_id) {
      navigate(`/tickets/${notif.ticket_id}`);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await notificationService.markAllAsRead();
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    setUserMenuOpen(false);
    logout();
    navigate('/login');
  };

  return (
    <header className="flex h-[54px] shrink-0 items-center justify-between gap-3 px-3 sm:px-5 bg-[#F4F6FA] dark:bg-[#090B10] select-none">
      {/* Left: Mobile menu toggle + Live Pulse Pill */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 hover:bg-gray-50 transition-colors"
        >
          <Menu className="h-4 w-4" />
        </button>

        <Link
          to={delayedCount > 0 ? '/tickets?delayed=true' : '/tickets?status=open'}
          className="inline-flex items-center gap-2 rounded-full bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 px-3 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 shadow-subtle hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
          title="View active or delayed tickets"
        >
          <Activity className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400" strokeWidth={1.75} />
          <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
            {activeTicketsCount}
          </span>
          <span className="hidden sm:inline text-gray-600 dark:text-gray-400">Active tickets</span>
          {delayedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
              {delayedCount} Delayed
            </span>
          )}
        </Link>
      </div>

      {/* Center/Right: Global Command Search + Notifications + User Menu */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex items-center justify-between gap-4 sm:w-64 md:w-72 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 px-3 py-1.5 text-xs text-slate-500 dark:text-zinc-400 shadow-subtle hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 text-gray-500 shrink-0" />
            <span className="hidden sm:inline truncate">Search Text or go to...</span>
            <span className="sm:hidden">Search</span>
          </span>
          <kbd className="hidden sm:inline-flex items-center rounded bg-white/80 dark:bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 dark:text-gray-400 border border-gray-200/70 dark:border-gray-700">
            ⌘K
          </kbd>
        </button>

        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notifications"
            className="relative flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-gray-800 transition-colors"
          >
            <Bell className="h-4 w-4" strokeWidth={1.75} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <m.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -4 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-gray-200/90 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-popover z-50"
              >
                <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 px-4 py-2.5">
                  <span className="text-xs font-semibold text-gray-900 dark:text-gray-100">
                    Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
                  </span>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all read
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      All read
                    </span>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-gray-400">
                      All caught up
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleMarkRead(n)}
                        className={`flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/70 transition-colors ${
                          !n.is_read ? 'bg-blue-50/40 dark:bg-blue-950/20' : 'opacity-70'
                        }`}
                      >
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            n.is_read ? 'bg-transparent' : 'bg-blue-500'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                            {n.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2">
                            {n.message}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Avatar Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 rounded-full border border-gray-200/80 dark:border-gray-800 bg-white dark:bg-gray-900 py-0.5 pl-1 pr-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors shadow-subtle"
          >
            <Avatar name={user?.name} email={user?.email} size="xs" />
            <span className="hidden md:inline max-w-[110px] truncate text-xs font-medium text-gray-800 dark:text-gray-200">
              {user?.name}
            </span>
          </button>

          <AnimatePresence>
            {userMenuOpen && (
              <m.div
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -4 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-gray-200/90 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-popover z-50"
              >
                <div className="border-b border-gray-100 dark:border-gray-800 px-4 py-3">
                  <div className="text-xs font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {user?.name}
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                    {user?.email}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="inline-flex items-center rounded-md bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-700 dark:text-gray-300">
                      {formatRoleLabel(user?.role?.name)}
                    </span>
                    {isInitialAgent(user) && (
                      <span className="inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                        Stage 1 Triage
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-1.5 space-y-0.5">
                  <Link
                    to="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                  >
                    <UserIcon className="h-3.5 w-3.5 text-gray-400" />
                    Profile
                  </Link>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      {isDark ? (
                        <Sun className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 text-gray-400" />
                      )}
                      {isDark ? 'Light mode' : 'Dark mode'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
