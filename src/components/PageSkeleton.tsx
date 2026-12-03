import React from "react";

export const PageSkeleton: React.FC = () => (
  <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading view">
    <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-700" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-700" />
      <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-700" />
      <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-700" />
      <div className="h-24 rounded-xl bg-slate-200 dark:bg-slate-700" />
    </div>
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-3">
      <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-700/60" />
      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-700/60" />
      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-700/60" />
      <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-700/60" />
    </div>
  </div>
);

export default PageSkeleton;
