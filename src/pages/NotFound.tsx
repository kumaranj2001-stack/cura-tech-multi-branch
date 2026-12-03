import React from "react";
import { FileQuestion, ArrowLeft, LayoutDashboard, Receipt, Package, Settings as SettingsIcon } from "lucide-react";
import { Card, CardBody, Button } from "../components/ui";
import type { PageId } from "../components/Layout";

interface NotFoundProps {
  requestedPath?: string;
  onNavigate: (page: PageId) => void;
}

export const NotFound: React.FC<NotFoundProps> = ({ requestedPath, onNavigate }) => (
  <div className="min-h-[65vh] flex items-center justify-center px-4 py-10">
    <Card className="max-w-lg w-full">
      <CardBody className="p-6 sm:p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 flex items-center justify-center mx-auto border border-sky-200 dark:border-sky-800">
          <FileQuestion className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-400">
            Error 404
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Page Not Found
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            The route {requestedPath ? <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-xs">{requestedPath}</code> : "you requested"} does not exist or is unavailable for your role.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 text-left">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-800/60 transition text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            <LayoutDashboard className="w-4 h-4 text-sky-600 shrink-0" />
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => onNavigate("billing")}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-800/60 transition text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            <Receipt className="w-4 h-4 text-sky-600 shrink-0" />
            New Billing
          </button>
          <button
            type="button"
            onClick={() => onNavigate("inventory")}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-800/60 transition text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            <Package className="w-4 h-4 text-sky-600 shrink-0" />
            Inventory
          </button>
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-800/60 transition text-sm font-medium text-slate-800 dark:text-slate-100"
          >
            <SettingsIcon className="w-4 h-4 text-sky-600 shrink-0" />
            Settings
          </button>
        </div>

        <div className="pt-1">
          <Button onClick={() => onNavigate("dashboard")} className="w-full sm:w-auto">
            <ArrowLeft className="w-4 h-4" />
            Return to Dashboard
          </Button>
        </div>
      </CardBody>
    </Card>
  </div>
);

export default NotFound;
