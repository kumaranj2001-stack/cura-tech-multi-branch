import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { StoreProvider, useStore } from "./store/store";
import { ThemeProvider } from "./store/theme";
import { isOverseer, planAllowsMultiBranch } from "./store/types";
import Login from "./pages/Login";
import Layout, { type PageId } from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";
import PageSkeleton from "./components/PageSkeleton";
import NotFound from "./pages/NotFound";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Billing = lazy(() => import("./pages/Billing"));
const Invoices = lazy(() => import("./pages/Invoices"));
const Patients = lazy(() => import("./pages/Patients"));
const Doctors = lazy(() => import("./pages/Doctors"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Purchases = lazy(() => import("./pages/Purchases"));
const GRN = lazy(() => import("./pages/GRN"));
const ApprovedGrn = lazy(() => import("./pages/ApprovedGrn").then((m) => ({ default: m.ApprovedGrn })));
const SalesReturn = lazy(() => import("./pages/SalesReturn"));
const Returns = lazy(() => import("./pages/Returns"));
const Suppliers = lazy(() => import("./pages/Suppliers"));
const Reports = lazy(() => import("./pages/Reports"));
const Audit = lazy(() => import("./pages/Audit"));
const Users = lazy(() => import("./pages/Users"));
const Settings = lazy(() => import("./pages/Settings"));
const Branches = lazy(() => import("./pages/Branches"));
const Privacy = lazy(() => import("./pages/Privacy"));

const PATH_TO_PAGE: Record<string, PageId> = {
  "/": "dashboard",
  "/dashboard": "dashboard",
  "/billing": "billing",
  "/invoices": "invoices",
  "/patients": "patients",
  "/doctors": "doctors",
  "/inventory": "inventory",
  "/purchases": "purchases",
  "/grn": "grn",
  "/approved-grn": "approvedGrn",
  "/sales-return": "salesReturn",
  "/returns": "returns",
  "/suppliers": "suppliers",
  "/reports": "reports",
  "/audit": "audit",
  "/users": "users",
  "/settings": "settings",
  "/branches": "branches",
  "/privacy": "privacy",
};

const PAGE_TO_PATH: Record<PageId, string> = {
  dashboard: "/dashboard",
  billing: "/billing",
  invoices: "/invoices",
  patients: "/patients",
  doctors: "/doctors",
  inventory: "/inventory",
  purchases: "/purchases",
  grn: "/grn",
  approvedGrn: "/approved-grn",
  salesReturn: "/sales-return",
  returns: "/returns",
  suppliers: "/suppliers",
  reports: "/reports",
  audit: "/audit",
  users: "/users",
  settings: "/settings",
  branches: "/branches",
  privacy: "/privacy",
};

function resolveInitialRoute(): { page: PageId; notFoundPath: string | null } {
  if (typeof window === "undefined") return { page: "dashboard", notFoundPath: null };
  const clean = window.location.pathname.replace(/\/+$/, "") || "/";
  if (clean in PATH_TO_PAGE) {
    return { page: PATH_TO_PAGE[clean], notFoundPath: null };
  }
  return { page: "dashboard", notFoundPath: clean };
}

const Inner: React.FC = () => {
  const { currentUser, flags, staffPlan, customStaffPlanLimits } = useStore();
  const initial = resolveInitialRoute();
  const [page, setPageState] = useState<PageId>(initial.page);
  const [notFoundPath, setNotFoundPath] = useState<string | null>(initial.notFoundPath);
  const [invoiceFocus, setInvoiceFocus] = useState<string | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<string | null>(null);

  const setPage = useCallback((nextPage: PageId) => {
    setNotFoundPath(null);
    setPageState(nextPage);
    if (typeof window !== "undefined") {
      const targetPath = PAGE_TO_PATH[nextPage] || "/dashboard";
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page: nextPage }, "", targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveInitialRoute();
      setNotFoundPath(resolved.notFoundPath);
      setPageState(resolved.page);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const openInvoice = (id: string) => {
    setInvoiceFocus(id);
    setPage("invoices");
  };

  const openInventory = (filter?: string) => {
    setInventoryFilter(filter || null);
    setPage("inventory");
  };

  if (!currentUser) {
    if (notFoundPath) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col justify-center">
          <NotFound
            requestedPath={notFoundPath}
            onNavigate={() => {
              setNotFoundPath(null);
              window.history.pushState({}, "", "/");
            }}
          />
        </div>
      );
    }
    return <Login />;
  }

  // Role & feature guardrails
  const staffAllowed: PageId[] = ["dashboard", "billing", "invoices", "purchases", "salesReturn", "patients", "inventory", "doctors", "settings"];
  if (!notFoundPath) {
    if (currentUser.role === "staff" && !staffAllowed.includes(page)) {
      setPage("dashboard");
      return null;
    }
    if ((page === "audit" || page === "branches") && !isOverseer(currentUser.role)) {
      setPage("dashboard");
      return null;
    }
    if (page === "privacy" && currentUser.role !== "developer") {
      setPage("settings");
      return null;
    }
    if (page === "branches" && (flags.multiBranch === false || (currentUser.role !== "developer" && !planAllowsMultiBranch(staffPlan, customStaffPlanLimits)))) {
      setPage("dashboard");
      return null;
    }
    if (page === "users" && currentUser.role !== "admin" && !isOverseer(currentUser.role)) {
      setPage("dashboard");
      return null;
    }
    if (!flags.grnModule && (page === "purchases" || page === "grn" || page === "approvedGrn")) {
      setPage("dashboard");
      return null;
    }
    if (!flags.auditEnabled && page === "audit") {
      setPage("dashboard");
      return null;
    }
  }

  let content: React.ReactNode;
  if (notFoundPath) {
    content = <NotFound requestedPath={notFoundPath} onNavigate={setPage} />;
  } else {
    switch (page) {
      case "dashboard": content = <Dashboard setPage={setPage} onOpenInvoice={openInvoice} onOpenInventory={openInventory} />; break;
      case "billing": content = <Billing />; break;
      case "invoices": content = <Invoices focusId={invoiceFocus} onConsumeFocus={() => setInvoiceFocus(null)} />; break;
      case "patients": content = <Patients />; break;
      case "doctors": content = <Doctors />; break;
      case "inventory": content = <Inventory initialFilter={inventoryFilter as any} onConsumeFilter={() => setInventoryFilter(null)} />; break;
      case "purchases": content = <Purchases />; break;
      case "grn": content = <GRN />; break;
      case "approvedGrn": content = <ApprovedGrn />; break;
      case "salesReturn": content = <SalesReturn />; break;
      case "returns": content = <Returns />; break;
      case "suppliers": content = <Suppliers />; break;
      case "reports": content = <Reports />; break;
      case "audit": content = <Audit />; break;
      case "users": content = <Users />; break;
      case "branches": content = <Branches />; break;
      case "settings": content = <Settings />; break;
      case "privacy": content = <Privacy />; break;
      default: content = <NotFound onNavigate={setPage} />;
    }
  }

  return (
    <Layout page={page} setPage={setPage}>
      <Suspense fallback={<PageSkeleton />}>{content}</Suspense>
    </Layout>
  );
};

const App: React.FC = () => (
  <ErrorBoundary>
    <ThemeProvider>
      <StoreProvider>
        <Inner />
      </StoreProvider>
    </ThemeProvider>
  </ErrorBoundary>
);

export default App;
