import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from odt_engine import OdtDocument

DOCS_DIR = os.path.abspath("d:/Tixxy/Internal-Ticksy/docs")
OUT_DIR = os.path.join(DOCS_DIR, "05_FRONTEND")
os.makedirs(OUT_DIR, exist_ok=True)

# 1. FRONTEND_ARCHITECTURE.odt
doc1 = OdtDocument("Frontend SPA Architecture")
doc1.add_title_page(
    title="Ticksy React 18 Single Page Application Architecture",
    subtitle="Component Hierarchy, Context State Management, Design System, and Routing",
    doc_info={"Document ID": "FRONT-DOC-01", "Revision": "v1.0.0"}
)
doc1.add_toc([
    "Technology Stack & Core Libraries",
    "Application Bootstrapping & Context Tree",
    "Design System & UI Component Library",
    "State Management Paradigm",
    "Build & Distribution Pipeline"
])
doc1.add_heading("1. Technology Stack & Core Libraries", 1)
doc1.add_paragraph("The frontend is a single page application built on Create React App (CRA):")
doc1.add_table(["Package", "Version", "Role in Architecture"], [
    ["react / react-dom", "^18.2.0", "Core declarative UI rendering engine"],
    ["react-router-dom", "^6.14.2", "Declarative client-side routing & navigation guards"],
    ["@mui/material & icons", "^5.17.1", "Enterprise UI components (Dialogs, Menus, Tables)"],
    ["tailwindcss", "^3.3.0", "Utility-first CSS styling and layout system"],
    ["axios", "^1.4.0", "HTTP client with request/response interceptors"],
    ["recharts", "^2.15.3", "Analytical charts for SLA, FRT, and ticket breakdowns"],
    ["react-hook-form", "^7.60.0", "Controlled form management and client-side validation"],
    ["react-toastify", "^11.0.5", "Global non-intrusive feedback toasts"]
])
doc1.save(os.path.join(OUT_DIR, "FRONTEND_ARCHITECTURE.odt"))

# 2. COMPONENT_HIERARCHY.odt
doc2 = OdtDocument("Component Hierarchy Specification")
doc2.add_title_page(
    title="Ticksy Frontend Component Hierarchy & View Decomposition",
    subtitle="Structural Tree of Layouts, Views, Dashboards, and UI Building Blocks",
    doc_info={"Document ID": "FRONT-DOC-02", "Revision": "v1.0.0"}
)
doc2.add_heading("1. Root Component Layout Tree", 1)
doc2.add_diagram("Component Hierarchy Tree", """
App.js
├── AuthProvider (AuthContext)
└── ThemeProvider (ThemeContext)
    └── BrowserRouter (React Router v6)
        ├── Route: /login -> LoginPage
        ├── Route: /forgot-password -> ForgotPasswordPage
        ├── Route: /reset-password -> ResetPasswordPage
        └── PrivateRoute (Guard: authenticated?)
            └── MainLayout
                ├── Header / Navbar (User Avatar, Notifications, Logout)
                ├── Sidebar (Role-based Navigation Links)
                └── Main Content Area:
                    ├── DashboardPage / ManagerDashboard (Metrics, Recharts)
                    ├── TicketsPage (FilterBar, TicketList, Pagination)
                    ├── TicketView (ThreadHistory, ReplyForm, Priority, S3 Preview)
                    ├── NewTicketPage (NewTicketForm, FileDropzone)
                    ├── ProfilePage (Personal Info, Password Update)
                    └── Admin Management Pages:
                        ├── CandidatesPage (CandidateForm, ImportCandidatesDialog)
                        ├── AgentsPage (AgentForm: Categories + Batches)
                        ├── DepartmentsPage / CategoriesPage
                        ├── UniversitiesPage / ProgramsPage / BatchesPage
                        └── TemplatesPage (TemplateForm)
""")
doc2.save(os.path.join(OUT_DIR, "COMPONENT_HIERARCHY.odt"))

# 3. ROUTING_AND_AUTHENTICATION.odt
doc3 = OdtDocument("Routing & Authentication Specification")
doc3.add_title_page(
    title="Ticksy Client-Side Routing & Authentication Guards",
    subtitle="ProtectedRoute Logic, Default Route Redirection, and Token Synchronization",
    doc_info={"Document ID": "FRONT-DOC-03", "Revision": "v1.0.0"}
)
doc3.add_heading("1. Route Protection Architecture", 1)
doc3.add_paragraph("`App.js` enforces route security using two primary higher-order components:")
doc3.add_bullet("**`PrivateRoute`:** Checks `isAuthenticated` and loading state from `AuthContext`. If unauthenticated, redirects to `/login`. If `requireAdmin` is enabled, checks `user.role.name === 'admin'`; non-admins are redirected to `/dashboard`.")
doc3.add_bullet("**`DefaultRoute`:** Evaluates user role after successful authentication: candidates are routed to `/tickets`, whereas all internal roles (agents, supervisors, managers, admins) land on `/dashboard`.")
doc3.save(os.path.join(OUT_DIR, "ROUTING_AND_AUTHENTICATION.odt"))

# 4. API_INTEGRATION.odt
doc4 = OdtDocument("Frontend-to-Backend API Mapping")
doc4.add_title_page(
    title="Ticksy Frontend-to-Backend API Integration Mapping",
    subtitle="Axios Interceptors, Service Abstractions, and Error Handling Strategy",
    doc_info={"Document ID": "FRONT-DOC-04", "Revision": "v1.0.0"}
)
doc4.add_heading("1. Axios Interceptor Implementation", 1)
doc4.add_paragraph("Located in `frontend/src/services/api.js`:")
doc4.add_code_block("""// Request Interceptor: Injects Bearer Token
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: Handles 401 Session Expiration
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
""", "Axios Client Configuration")

doc4.add_heading("2. Service Layer Mapping", 1)
doc4.add_table(["Frontend Service", "File Path", "Backend Router", "Key Operations"], [
    ["authService", "services/auth.js", "/api/auth", "login(), getCurrentUser(), requestPasswordReset()"],
    ["ticketService", "services/ticket.js", "/api/tickets", "getTickets(), createTicket(), updatePriority(), addThread()"],
    ["dashboardService", "services/dashboard.js", "/api/dashboard", "getTicketCounts(), getClosureSlaMetrics(), getAgeing()"],
    ["userService", "services/user.js", "/api/users", "getAgents(), getCandidates(), bulkImportCandidates()"],
    ["batchService", "services/batch.js", "/api/batches", "getBatches(), uploadFaq(), getFaqStatus()"]
])
doc4.save(os.path.join(OUT_DIR, "API_INTEGRATION.odt"))

print("05_FRONTEND successfully created.")
