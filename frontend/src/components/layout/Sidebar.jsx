import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

const sidebarStyles = {
  section: 'px-1 py-1',
  sectionTitle: 'text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 px-2',
  navItem: 'flex items-center px-2 py-2 text-sm font-medium rounded-md transition-colors duration-200',
  navItemActive: 'bg-blue-50 text-blue-700',
  navItemInactive: 'text-gray-700 hover:bg-gray-100',
  chevron: 'ml-auto h-4 w-4 transform transition-transform duration-200',
  chevronOpen: 'rotate-180',
  subItem: 'ml-6 text-sm',
};

const Sidebar = () => {
  const [openSections, setOpenSections] = useState({
    dashboard: true,
    ticketManagement: true,
    organization: true,
  });

  const toggleSection = (section) => {
    setOpenSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  return (
    <div className="flex flex-col flex-grow bg-white border-r border-gray-200 pt-5 pb-4 overflow-y-auto">
      <nav className="mt-5 flex-1 px-2 space-y-1">
        {/* Dashboard */}
        <div className={sidebarStyles.section}>
          <div
            className={sidebarStyles.sectionTitle}
            onClick={() => toggleSection('dashboard')}
          >
            <div className="flex items-center cursor-pointer">
              <span>Dashboard</span>
              <svg
                className={`${sidebarStyles.chevron} ${openSections.dashboard ? sidebarStyles.chevronOpen : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {openSections.dashboard && (
            <div className="mt-1 space-y-1">
              <NavItem to="/dashboard" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
                Dashboard
              </NavItem>
            </div>
          )}
        </div>

        {/* Tickets Section */}
        <div className={sidebarStyles.section}>
          <div
            className={sidebarStyles.sectionTitle}
            onClick={() => toggleSection('ticketManagement')}
          >
            <div className="flex items-center cursor-pointer">
              <span>Ticket Management</span>
              <svg
                className={`${sidebarStyles.chevron} ${openSections.ticketManagement ? sidebarStyles.chevronOpen : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {openSections.ticketManagement && (
            <div className="mt-1 space-y-1">
              <NavItem to="/tickets" className={sidebarStyles.subItem}>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5 mr-2"
                >
                  <path d="M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1a2 2 0 0 0 0 4v1a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-1a2 2 0 0 0 0-4V7z" />
                </svg>
                Tickets
              </NavItem>
              <NavItem to="/tickets/new" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                </svg>
                Raise Ticket
              </NavItem>
            </div>
          )}
        </div>

        {/* Organization & Departments Section */}
        <div className={sidebarStyles.section}>
          <div
            className={sidebarStyles.sectionTitle}
            onClick={() => toggleSection('organization')}
          >
            <div className="flex items-center cursor-pointer">
              <span>Organization</span>
              <svg
                className={`${sidebarStyles.chevron} ${openSections.organization ? sidebarStyles.chevronOpen : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {openSections.organization && (
            <div className="mt-1 space-y-1">
              <NavItem to="/agents" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
                Users &amp; Agents
              </NavItem>
              <NavItem to="/departments" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
                Departments
              </NavItem>
              <NavItem to="/teams" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Courses / Programs
              </NavItem>
              <NavItem to="/categories" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
                Categories
              </NavItem>
              <NavItem to="/support-emails" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                Support Emails
              </NavItem>
              <NavItem to="/settings" className={sidebarStyles.subItem}>
                <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                SLA, TAT &amp; FRT
              </NavItem>
            </div>
          )}
        </div>
      </nav>
    </div>
  );
};

const NavItem = ({ to, children, className = '' }) => {
  const location = useLocation();
  const isActive = location.pathname === to;

  return (
    <Link
      to={to}
      className={`${sidebarStyles.navItem} ${
        isActive ? sidebarStyles.navItemActive : sidebarStyles.navItemInactive
      } ${className}`}
    >
      {children}
    </Link>
  );
};

export default Sidebar;
