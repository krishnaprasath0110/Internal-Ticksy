import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'framer-motion';
import { X, Search, Check } from 'lucide-react';
import Avatar from '../common/Avatar';

/**
 * Spacious modern row of 5–6 person chips for people currently handling open tickets.
 * Clicking a person chip toggles filtering by that person.
 * Clicking the "+N more" pill opens a searchable popover showing 5 people initially.
 */
const OpenTicketPeopleStack = ({
  people = [],
  activePersonId = '',
  onSelectPerson,
  maxVisible = 6,
  label = 'Open with',
}) => {
  const [popupOpen, setPopupOpen] = useState(false);
  const [popupPos, setPopupPos] = useState({ top: 0, bottom: 0, left: 12, width: 288, openUpward: false });
  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const searchInputRef = useRef(null);

  const orderedPeople = useMemo(
    () => [...people.slice(maxVisible), ...people.slice(0, maxVisible)],
    [people, maxVisible]
  );

  const filteredPeople = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!trimmed) return orderedPeople;
    return orderedPeople.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(trimmed) ||
        (p.email || '').toLowerCase().includes(trimmed)
    );
  }, [orderedPeople, searchQuery]);

  const trimmedQuery = searchQuery.trim();
  const displayedPeople = !trimmedQuery && !showAll ? filteredPeople.slice(0, 5) : filteredPeople;
  const hasMoreToShow = !trimmedQuery && !showAll && filteredPeople.length > 5;

  useEffect(() => {
    if (!popupOpen) return undefined;

    const timer = setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 30);

    const handleMouseDown = (e) => {
      if (popupRef.current && popupRef.current.contains(e.target)) return;
      if (triggerRef.current && triggerRef.current.contains(e.target)) return;
      setPopupOpen(false);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setPopupOpen(false);
    };
    const handleResize = () => setPopupOpen(false);
    const handleScroll = (e) => {
      if (popupRef.current && popupRef.current.contains(e.target)) return;
      setPopupOpen(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [popupOpen]);

  if (!people || people.length === 0) return null;

  const visible = people.slice(0, maxVisible);
  const overflowPeople = people.slice(maxVisible);
  const overflow = overflowPeople.length;
  const isOverflowSelected = Boolean(
    activePersonId && overflowPeople.some((p) => String(p.id) === String(activePersonId))
  );

  const handleTogglePopup = (e) => {
    e?.stopPropagation();
    if (popupOpen) {
      setPopupOpen(false);
      return;
    }
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = Math.min(300, window.innerWidth - 24);
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
      const openUpward = window.innerHeight - rect.bottom < 320 && rect.top > 320;
      setPopupPos({
        top: rect.bottom + 8,
        bottom: window.innerHeight - rect.top + 8,
        left,
        width,
        openUpward,
      });
    }
    setSearchQuery('');
    setShowAll(false);
    setPopupOpen(true);
  };

  return (
    <>
      <AnimatePresence>
        <m.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-center gap-2.5"
        >
        <span className="text-xs font-medium text-gray-400 dark:text-gray-500 mr-0.5">
          {label}
        </span>

        {visible.map((person) => {
          const isSelected = activePersonId && String(activePersonId) === String(person.id);
          const firstName = (person.name || '').trim().split(/\s+/)[0] || person.name;
          const count = typeof person.openCount === 'number' ? person.openCount : 0;

          return (
            <m.button
              key={person.id}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => onSelectPerson && onSelectPerson(isSelected ? '' : String(person.id))}
              title={`${person.name}${count > 0 ? ` — ${count} open` : ''}`}
              className={`inline-flex cursor-pointer items-center gap-2.5 rounded-full border pl-1.5 pr-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900 shadow-subtle'
                  : 'border-gray-200/90 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 shadow-subtle'
              }`}
            >
              <Avatar name={person.name} email={person.email} size="base" />
              <span className="truncate max-w-[90px]">{firstName}</span>
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none ${
                    isSelected
                      ? 'bg-white/20 text-white dark:bg-gray-900/15 dark:text-gray-900'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {count}
                </span>
              )}
            </m.button>
          );
        })}

        {overflow > 0 && (
          <button
            ref={triggerRef}
            type="button"
            onClick={handleTogglePopup}
            aria-haspopup="dialog"
            aria-expanded={popupOpen}
            title={`View ${overflow} more team members with open tickets`}
            className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
              popupOpen || isOverflowSelected
                ? 'border-gray-900 bg-gray-900 text-white dark:border-white dark:bg-white dark:text-gray-900 shadow-subtle'
                : 'border-gray-200/80 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 shadow-subtle'
            }`}
          >
            +{overflow} more
          </button>
        )}

        {activePersonId && (
          <button
            type="button"
            onClick={() => onSelectPerson && onSelectPerson('')}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            <X className="h-3 w-3" />
            <span>Reset</span>
          </button>
        )}
        </m.div>
      </AnimatePresence>

      {popupOpen &&
        createPortal(
          <div
            ref={popupRef}
            role="dialog"
            aria-label="More team members with open tickets"
            style={{
              position: 'fixed',
              left: `${popupPos.left}px`,
              width: `${popupPos.width}px`,
              ...(popupPos.openUpward
                ? { bottom: `${popupPos.bottom}px` }
                : { top: `${popupPos.top}px` }),
            }}
            className="z-[60] overflow-hidden rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-popover"
          >
            <div className="border-b border-slate-100 dark:border-zinc-800 p-3">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search team member..."
                  className="input-field !pl-8 !pr-8 !py-1.5 !text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto p-2 space-y-1">
              {displayedPeople.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-400">
                  No matching team members
                </div>
              ) : (
                displayedPeople.map((person) => {
                  const isSelected = activePersonId && String(activePersonId) === String(person.id);
                  const count = typeof person.openCount === 'number' ? person.openCount : 0;

                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        setPopupOpen(false);
                        onSelectPerson && onSelectPerson(isSelected ? '' : String(person.id));
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-slate-100 dark:bg-zinc-800 font-semibold text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={person.name} email={person.email} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900 dark:text-zinc-100">
                            {person.name}
                          </div>
                          {person.email && (
                            <div className="truncate text-[11px] text-slate-400">
                              {person.email}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {count > 0 && (
                          <span className="rounded-full bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                            {count}
                          </span>
                        )}
                        {isSelected && <Check className="h-3.5 w-3.5 text-slate-900 dark:text-white" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {hasMoreToShow && (
              <div className="border-t border-slate-100 dark:border-zinc-800 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="w-full rounded-lg py-1 text-center text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  Show all ({filteredPeople.length})
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

export default OpenTicketPeopleStack;
