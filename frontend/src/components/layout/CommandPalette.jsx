import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import {
  Search,
  Inbox,
  BarChart3,
  Plus,
  Users,
  Building2,
  Layers,
  Tag,
  Mail,
  SlidersHorizontal,
  ArrowRight,
  Ticket as TicketIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isAdmin as checkAdmin, isWatcher, isGeneralManager } from '../../utils/roles';
import { ticketService } from '../../services/ticket';

const CommandPalette = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [ticketResults, setTicketResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const isAdmin = checkAdmin(user);
  const canCreate = !isWatcher(user) && !isGeneralManager(user);

  const quickLinks = [
    { label: 'All Tickets', path: '/tickets', icon: Inbox, group: 'Navigation' },
    { label: 'Analytics Dashboard', path: '/dashboard', icon: BarChart3, group: 'Navigation' },
    ...(canCreate ? [{ label: 'Create New Ticket', path: '/tickets/new', icon: Plus, group: 'Actions' }] : []),
    ...(isAdmin
      ? [
          { label: 'Users & Agents', path: '/agents', icon: Users, group: 'Admin' },
          { label: 'Departments', path: '/departments', icon: Building2, group: 'Admin' },
          { label: 'Courses / Teams', path: '/teams', icon: Layers, group: 'Admin' },
          { label: 'Categories', path: '/categories', icon: Tag, group: 'Admin' },
          { label: 'Support Emails', path: '/support-emails', icon: Mail, group: 'Admin' },
          { label: 'SLA, TAT & FRT Settings', path: '/settings', icon: SlidersHorizontal, group: 'Admin' },
        ]
      : []),
  ];

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTicketResults([]);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || trimmed.length < 2) {
      setTicketResults([]);
      setSearching(false);
      return undefined;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await ticketService.getTicketsPaginated({
          search: trimmed.replace(/^#/, ''),
          page: 1,
          page_size: 5,
        });
        if (!cancelled) {
          setTicketResults(res?.tickets || []);
        }
      } catch {
        if (!cancelled) setTicketResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  const filteredLinks = quickLinks.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleGo = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4" role="dialog" aria-modal="true">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-gray-900/35 backdrop-blur-[2px]"
          />

          <m.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-popover"
          >
            <div className="flex items-center gap-3.5 border-b border-gray-100 dark:border-gray-800 px-5 py-4">
              <Search className="h-4 w-4 text-gray-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (ticketResults.length > 0) {
                      handleGo(`/tickets/${ticketResults[0].id}`);
                    } else if (filteredLinks.length > 0) {
                      handleGo(filteredLinks[0].path);
                    } else if (query.trim()) {
                      handleGo(`/tickets?search=${encodeURIComponent(query.trim())}`);
                    }
                  }
                }}
                placeholder="Search tickets by subject, ID, or jump to a page..."
                className="w-full border-0 bg-transparent px-0 py-0.5 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-0"
              />
              <kbd className="rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-1.5 py-0.5 text-[10px] font-medium text-gray-500">
                ESC
              </kbd>
            </div>

            <div className="max-h-[26rem] overflow-y-auto px-4 py-3.5 space-y-4">
              {searching && (
                <div className="px-3.5 py-2.5 text-xs text-gray-400">Searching tickets...</div>
              )}

              {ticketResults.length > 0 && (
                <div>
                  <div className="px-3.5 pb-1.5 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    Matching Tickets
                  </div>
                  <div className="space-y-1">
                    {ticketResults.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleGo(`/tickets/${t.id}`)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-[0.99] transition-all duration-150"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <TicketIcon className="h-4 w-4 text-gray-400 shrink-0" />
                          <span className="font-mono text-xs text-gray-400 shrink-0">#{t.id}</span>
                          <span className="truncate font-medium text-gray-800 dark:text-gray-100">{t.title}</span>
                        </div>
                        <span className="shrink-0 rounded-full bg-gray-100 dark:bg-gray-800 px-2.5 py-0.5 text-[11px] font-medium text-gray-600 dark:text-gray-300">
                          {t.status?.name || 'open'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {['Navigation', 'Actions', 'Admin'].map((groupName) => {
                const items = filteredLinks.filter((item) => item.group === groupName);
                if (items.length === 0) return null;
                return (
                  <div key={groupName}>
                    <div className="px-3.5 pb-1.5 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                      {groupName}
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.path}
                            type="button"
                            onClick={() => handleGo(item.path)}
                            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-[0.99] transition-all duration-150"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Icon className="h-4 w-4 text-gray-400 shrink-0" strokeWidth={1.75} />
                              <span className="font-medium truncate">{item.label}</span>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {!searching && ticketResults.length === 0 && filteredLinks.length === 0 && (
                <button
                  type="button"
                  onClick={() => handleGo(`/tickets?search=${encodeURIComponent(query.trim())}`)}
                  className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <Search className="h-4 w-4 text-gray-400 shrink-0" />
                  <span>Search all tickets for &ldquo;{query}&rdquo;</span>
                </button>
              )}
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
