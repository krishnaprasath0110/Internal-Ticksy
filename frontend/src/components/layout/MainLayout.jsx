import React, { useState, useEffect } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { dashboardService } from '../../services/dashboard';
import IconRail from './IconRail';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import CommandPalette from './CommandPalette';

const MainLayout = ({ children }) => {
  const { loading, isAuthenticated } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [ticketCounts, setTicketCounts] = useState({});

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    const fetchCounts = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const counts = await dashboardService.getDashboardTicketCounts();
        if (!cancelled && counts) {
          setTicketCounts((prev) => {
            const keys = Object.keys(counts);
            if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === counts[k])) {
              return prev;
            }
            return counts;
          });
        }
      } catch {
        // Non-blocking background count sync
      }
    };
    fetchCounts();
    const timer = setInterval(fetchCounts, 45000);
    const onVisibilityChange = () => {
      if (!document.hidden) fetchCounts();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAuthenticated]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6FA] dark:bg-[#090B10]">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-white" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F4F6FA] dark:bg-[#090B10] text-slate-900 dark:text-zinc-100">
      {/* Far-left Icon Rail (Desktop) */}
      <IconRail
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((prev) => !prev)}
      />

      {/* Secondary Context Sidebar (Desktop) */}
      <aside
        className={`hidden lg:block shrink-0 overflow-hidden border-r border-gray-200/70 dark:border-gray-800/80 transition-[width,opacity] duration-200 ease-out ${
          sidebarCollapsed ? 'w-0 opacity-0 border-r-0' : 'w-[228px] opacity-100'
        }`}
      >
        <div className="w-[228px] h-full">
          <Sidebar ticketCounts={ticketCounts} />
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-gray-900/35 backdrop-blur-[2px]"
            />
            <m.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex w-64 max-w-[82vw] flex-col bg-[#F4F6FA] dark:bg-[#090B10] shadow-xl border-r border-slate-200/80 dark:border-zinc-800"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200/80 dark:border-gray-800">
                <span className="text-sm font-semibold text-gray-900 dark:text-white">
                  Int-Ticksy
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1 text-gray-500 hover:bg-gray-200/60 dark:hover:bg-gray-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <Sidebar
                  ticketCounts={ticketCounts}
                  onNavigateMobile={() => setMobileMenuOpen(false)}
                />
              </div>
            </m.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Right Main Column: Top Utility Bar + Elevated Workspace Card */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <Navbar
          ticketCounts={ticketCounts}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 overflow-y-auto px-2 pb-2 sm:px-3 sm:pb-3">
          <div className="min-h-full rounded-2xl border border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-card">
            {children}
          </div>
        </main>
      </div>

      {/* Global Cmd+K Command Palette */}
      <CommandPalette isOpen={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
};

export default MainLayout;
