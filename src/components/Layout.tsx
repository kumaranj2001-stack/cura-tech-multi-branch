import React, { useState } from "react";
import { useStore } from "../store/store";
import { useTheme } from "../store/theme";
import { cn } from "../utils/cn";
import { isOverseer, planAllowsMultiBranch } from "../store/types";
import {
  Network,
  LayoutDashboard,
  Receipt,
  FileText,
  Users,
  Stethoscope,
  Pill,
  ShoppingCart,
  CheckCircle2,
  PackageCheck,
  RotateCcw,
  Undo2,
  Building2,
  TrendingUp,
  SearchCheck,
  KeyRound,
  GitBranch,
  Settings,
  ShieldCheck,
  LogOut,
  Moon,
  Sun,
  Menu,
} from "lucide-react";
import logoUrl from "../assets/logo.png";

export type PageId =
  | "dashboard"
  | "billing"
  | "invoices"
  | "patients"
  | "doctors"
  | "inventory"
  | "purchases"
  | "grn"
  | "approvedGrn"
  | "salesReturn"
  | "returns"
  | "suppliers"
  | "reports"
  | "audit"
  | "users"
  | "settings"
  | "branches"
  | "privacy";

interface NavItem {
  id: PageId;
  label: string;
  Icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
  developerOnly?: boolean;
  staffAllowed?: boolean;
}

const NAV: NavItem[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, staffAllowed: true },
  { id: "billing", label: "New Billing", Icon: Receipt, staffAllowed: true },
  { id: "invoices", label: "Invoices", Icon: FileText, staffAllowed: true },
  { id: "patients", label: "Patients", Icon: Users, staffAllowed: true },
  { id: "doctors", label: "Doctors", Icon: Stethoscope, staffAllowed: true },
  { id: "inventory", label: "Inventory", Icon: Pill, staffAllowed: true },
  { id: "purchases", label: "GRN Entry", Icon: ShoppingCart, staffAllowed: true },
  { id: "grn", label: "GRN Approvals", Icon: CheckCircle2, staffAllowed: false },
  { id: "approvedGrn", label: "Approved GRNs", Icon: PackageCheck, developerOnly: true },
  { id: "salesReturn", label: "Sales Return", Icon: RotateCcw, staffAllowed: true },
  { id: "returns", label: "All Returns", Icon: Undo2, staffAllowed: false },
  { id: "suppliers", label: "Suppliers", Icon: Building2, staffAllowed: false },
  { id: "reports", label: "Reports", Icon: TrendingUp, staffAllowed: false },
  { id: "audit", label: "Audit Log", Icon: SearchCheck, developerOnly: true },
  { id: "users", label: "Users", Icon: KeyRound, adminOnly: true },
  { id: "branches", label: "Branches", Icon: GitBranch, developerOnly: true },
  { id: "settings", label: "Settings", Icon: Settings, staffAllowed: true },
  { id: "privacy", label: "Privacy Policy", Icon: ShieldCheck, developerOnly: true },
];

const Layout: React.FC<{ page: PageId; setPage: (p: PageId) => void; children: React.ReactNode }> = ({ page, setPage, children }) => {
  const { currentUser, data, logout, cloudSyncing, cloudError, cloudReady, viewBranchId, setViewBranchId, flags, staffPlan, customStaffPlanLimits } = useStore();
  const multiBranch = flags.multiBranch !== false && planAllowsMultiBranch(staffPlan, customStaffPlanLimits);
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const rail = !hoverOpen;

  const items = NAV.filter((n) => {
    if (!flags.grnModule && (n.id === "purchases" || n.id === "grn" || n.id === "approvedGrn")) return false;
    if (!flags.auditEnabled && n.id === "audit") return false;
    if (n.id === "branches" && (!flags.multiBranch || (!multiBranch && currentUser?.role !== "developer"))) return false;
    if (n.id === "privacy" && currentUser?.role !== "developer") return false;
    if (currentUser?.role === "developer") return true;
    if (isOverseer(currentUser?.role)) {
      if (n.developerOnly) return false;
      return true;
    }
    if (currentUser?.role === "admin") {
      if (n.developerOnly) return false;
      return true;
    }
    if (n.adminOnly || n.developerOnly) return false;
    return n.staffAllowed !== false;
  });

  return (
    <div className="h-screen [height:100dvh] flex overflow-hidden bg-slate-50 dark:bg-slate-900 transition-colors">
      {/* Sidebar: hover-expanding rail on desktop, slide-out drawer on mobile */}
      <aside
        aria-label="Primary Navigation"
        onMouseEnter={() => setHoverOpen(true)}
        onMouseLeave={() => setHoverOpen(false)}
        className={cn(
          "fixed lg:static inset-y-0 left-0 z-40 bg-slate-50 dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex flex-col overflow-y-auto",
          "transition-all duration-200 ease-in-out",
          "w-64",
          rail && "lg:w-[4.6rem]",
          open ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <button
          type="button"
          onClick={() => {
            setPage("dashboard");
            setOpen(false);
          }}
          aria-label="CuraTech Pharmacy Suite Dashboard"
          className={cn(
            "w-full text-left px-4 lg:px-3 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3 transition-colors hover:bg-slate-100/80 dark:hover:bg-slate-700/40",
            rail && "lg:justify-center lg:px-0"
          )}
        >
          <div className="w-11 h-11 shrink-0 rounded-lg bg-slate-100 ring-1 ring-slate-200 dark:bg-slate-700 dark:ring-slate-600 flex items-center justify-center overflow-hidden">
            <img src={logoUrl} alt="CuraTech Pharmacy Suite logo" width={36} height={20} decoding="async" className="w-9 h-9 object-contain" />
          </div>
          <div className={cn("min-w-0 transition-all duration-200", rail && "lg:w-0 lg:opacity-0 lg:overflow-hidden")}>
            <div className="font-extrabold tracking-tight text-slate-800 dark:text-slate-100 leading-tight whitespace-nowrap">
              CURA<span className="text-sky-700 dark:text-sky-400">TECH</span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">Pharmacy Suite</div>
          </div>
        </button>

        <nav className="overflow-x-hidden py-3 px-2">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              title={n.label}
              onClick={() => {
                setPage(n.id);
                setOpen(false);
              }}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium mb-0.5 transition-colors",
                rail && "lg:justify-center lg:px-0",
                page === n.id
                  ? "bg-sky-100/80 dark:bg-sky-900/40 text-sky-800 dark:text-sky-300"
                  : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
              )}
            >
              <n.Icon className="w-4 h-4 shrink-0" />
              <span className={cn("whitespace-nowrap transition-all duration-200", rail && "lg:w-0 lg:opacity-0 lg:overflow-hidden")}>{n.label}</span>
            </button>
          ))}
        </nav>

        <div className={cn("border-t border-slate-200 dark:border-slate-700 p-3", rail && "lg:px-2")}>
          <div className={cn("flex items-center gap-3 px-2 py-2", rail && "lg:justify-center lg:px-0")}>
            <div className="w-9 h-9 shrink-0 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 flex items-center justify-center font-semibold">
              {currentUser?.name.charAt(0).toUpperCase()}
            </div>
            <div className={cn("flex-1 min-w-0 transition-all duration-200", rail && "lg:w-0 lg:opacity-0 lg:overflow-hidden")}>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate whitespace-nowrap">{currentUser?.name}</div>
              <div className="text-xs text-slate-600 dark:text-slate-300 capitalize whitespace-nowrap">{currentUser?.role}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
            className={cn(
              "mt-2 w-full px-3 py-2 rounded-lg text-sm font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-900/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors flex items-center justify-center gap-2",
              rail && "lg:px-0"
            )}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={cn(rail && "lg:hidden")}>Logout</span>
          </button>
        </div>
        <div className="flex-1 min-h-3" />
      </aside>

      {/* Backdrop on mobile */}
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 dark:bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="bg-slate-50/95 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 lg:px-6 py-3 z-20 transition-colors shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={open}
                className="lg:hidden p-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              >
                <Menu className="w-6 h-6" />
              </button>
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-800 dark:text-slate-100 capitalize">
                  {NAV.find((n) => n.id === page)?.label}
                </h2>
                {isOverseer(currentUser?.role) && (
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-900/30 px-2.5 py-1 text-sky-800 dark:text-sky-200 font-semibold">
                      <Network className="w-3.5 h-3.5" />
                      {currentUser?.role === "developer" ? "Developer" : "Super Admin"}
                    </span>
                    {multiBranch && (
                      <label className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-900/30 pl-2.5 pr-1 py-0.5 text-sky-800 dark:text-sky-200 font-medium">
                        <span className="whitespace-nowrap">{viewBranchId ? "Viewing" : "All Branches"}</span>
                        <select
                          aria-label="Switch branch context"
                          value={viewBranchId || "all"}
                          onChange={(e) => setViewBranchId(e.target.value === "all" ? null : e.target.value)}
                          className="bg-transparent text-xs font-semibold text-sky-800 dark:text-sky-200 focus:outline-none cursor-pointer max-w-[140px]"
                        >
                          <option value="all">All Branches</option>
                          {data.branches.map((b) => (
                            <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium border transition-colors ${cloudError ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-900/30 dark:text-rose-200" : cloudSyncing ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200" : cloudReady ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200" : "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-700/30 dark:text-slate-200"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${cloudError ? "bg-rose-600" : cloudSyncing ? "bg-amber-600 animate-pulse" : cloudReady ? "bg-emerald-600" : "bg-slate-500 animate-pulse"}`} />
                      {cloudError ? "Cloud error" : cloudSyncing ? "Syncing..." : cloudReady ? "Cloud connected" : "Connecting..."}
                    </span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={toggle}
                aria-label={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
                className="w-9 h-9 rounded-lg flex items-center justify-center bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
                title={theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
              >
                {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <div className="text-xs text-slate-600 dark:text-slate-300 hidden sm:block text-right">
                {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              </div>
            </div>
          </div>
          {cloudError && (
            <div className="mt-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              Firebase sync error: {cloudError}
            </div>
          )}
        </header>
        <main className="flex-1 min-h-0 p-4 lg:p-6 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-[1500px]">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default Layout;
