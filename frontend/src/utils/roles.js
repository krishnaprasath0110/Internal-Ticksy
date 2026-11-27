// Role definitions for Enterprise Ticksy
export const ROLES = {
  ADMIN: 'admin',
  GENERAL_MANAGER: 'general-manager',
  DEPARTMENT_MANAGER: 'department-manager',
  WATCHER: 'watcher',
  AGENT: 'agent',
};

export const isAdmin = (user) => user?.role?.name === ROLES.ADMIN;
export const isPrimaryAdmin = isAdmin;
export const isEffectiveAdmin = isAdmin;

export const isGeneralManager = (user) => user?.role?.name === ROLES.GENERAL_MANAGER;
export const isDepartmentManager = (user) => user?.role?.name === ROLES.DEPARTMENT_MANAGER;
export const isWatcher = (user) => user?.role?.name === ROLES.WATCHER;
export const isAgent = (user) => user?.role?.name === ROLES.AGENT;
export const isInitialAgent = (user) => Boolean(user?.is_initial_agent);

export const isGlobalViewer = (user) =>
  [ROLES.ADMIN, ROLES.GENERAL_MANAGER, ROLES.WATCHER].includes(user?.role?.name);

export const canReassignCrossDept = (user) =>
  [ROLES.ADMIN, ROLES.GENERAL_MANAGER].includes(user?.role?.name);

export const canMutate = (user) => Boolean(user) && !isWatcher(user);

export const formatRoleLabel = (roleName) => {
  switch (roleName) {
    case ROLES.ADMIN:
      return 'Admin';
    case ROLES.GENERAL_MANAGER:
      return 'General Manager';
    case ROLES.DEPARTMENT_MANAGER:
      return 'Department Manager';
    case ROLES.WATCHER:
      return 'Watcher (Read-Only)';
    case ROLES.AGENT:
      return 'Support Agent';
    default:
      return roleName || 'Agent';
  }
};

export const getTicketAccess = (role, userData) => {
  switch (role) {
    case ROLES.ADMIN:
    case ROLES.GENERAL_MANAGER:
    case ROLES.WATCHER:
      return { type: 'all' };
    case ROLES.DEPARTMENT_MANAGER:
      return { type: 'department', id: userData?.department_id };
    case ROLES.AGENT:
      return { type: 'agent', id: userData?.id, isInitial: Boolean(userData?.is_initial_agent) };
    default:
      return { type: 'own', id: userData?.id };
  }
};

export const getDashboardWidgets = (role) => {
  const common = ['recentTickets'];

  switch (role) {
    case ROLES.ADMIN:
    case ROLES.GENERAL_MANAGER:
    case ROLES.WATCHER:
      return [...common, 'allStats', 'departmentStats', 'agentStats'];
    case ROLES.DEPARTMENT_MANAGER:
      return [...common, 'departmentStats', 'agentStats'];
    default:
      return [...common, 'assignedStats'];
  }
};
