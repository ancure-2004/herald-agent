import React from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils/cn";

export interface OverviewChartStateProps {
  isLoading?: boolean;
  isEmpty?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Renders loading skeleton, error state, empty state, or ready-state children
 * for the Management > Overview chart panel.
 */
export function OverviewChartState({
  isLoading = false,
  isEmpty = false,
  error = null,
  onRetry,
  emptyTitle = "No chart data yet",
  emptyDescription = "Activity will appear here once discovery runs or outreach messages are recorded.",
  className,
  children,
}: OverviewChartStateProps) {
  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading overview chart"
        className={cn(
          "rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#18181B] p-4 space-y-4 h-[226px] sm:h-[242px] flex flex-col justify-between",
          className
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-36 rounded-md" />
            <Skeleton className="h-3 w-52 rounded-md" />
          </div>
          <Skeleton className="h-7 w-24 rounded-xl" />
        </div>
        <div className="flex items-end gap-2 flex-1 pt-2">
          {["h-2/5", "h-3/5", "h-1/2", "h-4/5", "h-3/5", "h-full", "h-2/3"].map(
            (heightClass, index) => (
              <Skeleton
                key={`chart-bar-${index}`}
                className={cn("flex-1 rounded-t-lg rounded-b-sm", heightClass)}
              />
            )
          )}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className={cn(
          "rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/20 p-5 h-[226px] sm:h-[242px] flex flex-col items-center justify-center text-center gap-2.5",
          className
        )}
      >
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
          Unable to load overview chart
        </p>
        <p className="text-xs text-rose-600/90 dark:text-rose-300/80 max-w-md">
          {error}
        </p>
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 inline-flex items-center justify-center rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 transition-colors"
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div
        className={cn(
          "rounded-2xl border border-dashed border-slate-200 dark:border-white/[0.12] bg-slate-50/60 dark:bg-white/[0.02] p-5 h-[226px] sm:h-[242px] flex flex-col items-center justify-center text-center gap-1.5",
          className
        )}
      >
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {emptyTitle}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
