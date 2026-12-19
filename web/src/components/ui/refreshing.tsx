/**
 * RefreshingContent —— 已有数据时刷新/翻页不闪骨架：保留旧内容、轻微 dim + aria-busy。
 * 首次无数据仍走同构骨架（见 skeleton.tsx）。
 */
import * as React from "react";

import { cn } from "../../lib/cn";

export function RefreshingContent({
  active,
  children,
  className,
}: {
  active: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      aria-busy={active || undefined}
      className={cn("transition-opacity duration-200", active && "pointer-events-none opacity-60", className)}
    >
      {children}
    </div>
  );
}
