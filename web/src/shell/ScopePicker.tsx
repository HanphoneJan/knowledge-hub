/**
 * 库范围选择器（二级面板顶部的那一行）。
 *
 * 🔑 判定全在 `lib/kbScope.ts`（纯函数 + 20 条单测）；这里只负责渲染与点击。
 * 文案："全部库（4）"是刻意的 —— 只写"全部"时用户不知道搜了几个库
 * （`scopeLabel` 的注释里写了为什么）。
 */
import { Check, ChevronDown, Layers } from "lucide-react";
import * as React from "react";

import { useScope } from "../app/scope";
import { cn } from "../lib/cn";

export function ScopePicker() {
  const { kbs, kbsLoading, scope, setScope, toggle, isSelected, all, label } = useScope();
  const [open, setOpen] = React.useState(false);
  const defaultCount = kbs.filter((k) => k.default_included !== false).length;

  return (
    <div className="border-b border-border-button p-2.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start outline-none transition-colors hover:bg-bg-card focus-visible:ring-2 focus-visible:ring-accent-primary/25"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-bg-card text-text-secondary">
          <Layers aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-2xs text-text-secondary">检索范围</span>
          <span className="block truncate text-sm font-medium text-text-primary">{label}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-3.5 shrink-0 text-text-secondary transition-transform", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="mt-2 flex max-h-[320px] flex-col gap-0.5 overflow-y-auto rounded-xl border border-border-button bg-bg-component p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setScope(null)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-13 transition-colors hover:bg-bg-card",
              all ? "font-medium text-text-primary" : "text-text-secondary",
            )}
          >
            <CheckBox on={all} />
            <span className="min-w-0 flex-1 truncate">全部库（默认范围）</span>
            <span className="text-2xs text-text-secondary">{defaultCount}</span>
          </button>
          {kbsLoading && <div className="px-2 py-1.5 text-2xs text-text-secondary">正在加载…</div>}
          {!kbsLoading && kbs.length === 0 && (
            <div className="px-2 py-1.5 text-2xs text-text-secondary">
              还没有知识库 —— 去「知识库」建一个
            </div>
          )}
          {kbs.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => toggle(k.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-2 text-start text-13 transition-colors hover:bg-bg-card",
                isSelected(k.id) ? "font-medium text-text-primary" : "text-text-secondary",
              )}
            >
              <CheckBox on={isSelected(k.id)} />
              <span className="min-w-0 flex-1 truncate">{k.name}</span>
              {k.default_included === false && (
                <span className="shrink-0 text-2xs text-text-primary" title="他人私有库，默认检索范围不包含">
                  仅手动选
                </span>
              )}
              <span className="shrink-0 text-2xs text-text-secondary">{k.source_kind}</span>
            </button>
          ))}
          {scope !== null && scope.length > 0 && (
            <div className="px-2.5 pb-1 pt-1.5 text-2xs text-text-secondary">
              仅列出你有权限访问的知识库。
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CheckBox({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
        on ? "border-accent-primary bg-accent-primary text-white" : "border-border-default bg-bg-component",
      )}
    >
      {on && <Check className="size-3" />}
    </span>
  );
}
