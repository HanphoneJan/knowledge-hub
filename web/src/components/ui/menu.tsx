/**
 * Menu —— 行内操作菜单（Radix DropdownMenu）。
 *
 * 键盘行为（方向键 / Home / End / 焦点循环 / Esc 返回触发钮 / 触屏长按无关）
 * 全部交给 Radix；这里只负责样式与对外 API 兼容（`items` / `trigger` / `align`）。
 */
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as React from "react";

import { cn } from "../../lib/cn";

export interface MenuItem {
  key: string;
  label: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function Menu({
  items,
  trigger,
  align = "end",
  label = "更多操作",
}: {
  items: MenuItem[];
  trigger?: React.ReactNode;
  align?: "start" | "end";
  label?: string;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="flex size-8 items-center justify-center rounded-lg text-text-secondary outline-none transition-colors hover:bg-bg-card hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-primary/25 data-[state=open]:bg-bg-card data-[state=open]:text-text-primary"
        >
          {trigger ?? <span aria-hidden="true">⋯</span>}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={4}
          collisionPadding={8}
          className={cn(
            "z-[70] min-w-[176px] rounded-xl border border-border-button bg-bg-component p-1 shadow-lg outline-none",
            "data-[state=open]:animate-overlay-in",
          )}
        >
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <DropdownMenu.Item
                key={it.key}
                disabled={it.disabled}
                onSelect={it.onSelect}
                className={cn(
                  "flex cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-13 outline-none transition-colors",
                  "focus:bg-bg-card data-[highlighted]:bg-bg-card",
                  it.danger
                    ? "text-state-error data-[highlighted]:bg-state-error-5 focus:bg-state-error-5"
                    : "text-text-primary",
                  it.disabled && "pointer-events-none opacity-50",
                )}
              >
                {Icon && <Icon className="size-4 shrink-0" />}
                {it.label}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
