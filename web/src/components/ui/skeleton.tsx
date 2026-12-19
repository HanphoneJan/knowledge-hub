/** Skeleton —— 加载态骨架：形状与真实内容同构，不裸写“加载中…”。 */
import * as React from "react";

import { cn } from "../../lib/cn";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-lg bg-bg-card", className)}
      aria-hidden="true"
      {...props}
    />
  );
}

/** n 行占位（侧栏列表用）。 */
export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2 p-2", className)} role="status" aria-busy="true" aria-label="加载中">
      <span className="sr-only">加载中</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-2 px-1 py-1">
          <Skeleton className="size-5 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-2.5 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 表格骨架：**表格外面**的一块，不产生 `<tr>`。 */
export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border-button">
      <div className="h-11 border-b border-border-button bg-bg-list" />
      <SkeletonRows rows={rows} className="p-4" />
    </div>
  );
}
