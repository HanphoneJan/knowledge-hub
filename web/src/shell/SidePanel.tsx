/**
 * 二级面板的外壳（~280px）：顶部槽（库范围）+ 标题 + 可滚内容 + 底部用户信息。
 *
 * ⚠️ **同一次只渲染一个面板**（图标栏三个入口互斥），移动端整块进 `Sheet`。
 * 桌面与移动是**二选一渲染**（靠 `useMediaQuery`），不是"CSS 藏一个"——
 * 否则同一控件在 DOM 里出现两次（重复入口 / 重复 id，都是错的）。
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { Avatar } from "../components/ui/avatar";
import { useAuth } from "../app/auth";
import { ENV_LABEL, setDataEnv, useDataEnv, type DataEnv } from "../app/dataEnv";
import { cn } from "../lib/cn";

export function SidePanel({
  title,
  top,
  actions,
  children,
  footer = true,
}: {
  title: string;
  /** 顶部槽（库范围选择器之类）—— 常驻可见，不随列表滚动。 */
  top?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  footer?: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-bg-component">
      {top}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-4">
        <span className="text-[15px] font-semibold text-text-primary">{title}</span>
        {actions && <div className="flex items-center gap-1">{actions}</div>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">{children}</div>
      {footer && <UserFooter />}
    </div>
  );
}

/** 面板底部：当前账号（头像 + 名字 + 角色）。退出在图标栏（单一入口）。 */
function UserFooter() {
  const { user, isSuperadmin } = useAuth();
  const dataEnv = useDataEnv();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const name = user?.display_name || user?.nickname || user?.email || "未登录";

  const pickEnv = React.useCallback(
    (next: DataEnv) => {
      if (!isSuperadmin || next === dataEnv) return;
      setDataEnv(next);
      // 切环境等于换了一整套数据：重置并重取所有查询（同一 query key 不能留着
      // 上一个环境的数据），再回到对话首页避免停留在另一环境的会话 URL。
      void qc.resetQueries();
      navigate("/chat", { replace: true });
    },
    [dataEnv, isSuperadmin, navigate, qc],
  );

  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-border-button px-4 py-3">
      {isSuperadmin && (
        <div className="flex items-center gap-1.5">
          <span className="me-1 text-2xs text-text-secondary">数据环境</span>
          {(["production", "test"] as const).map((env) => (
            <button
              key={env}
              type="button"
              aria-pressed={dataEnv === env}
              onClick={() => pickEnv(env)}
              className={cn(
                "rounded-md border px-2 py-1 text-2xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/25",
                dataEnv === env
                  ? env === "test"
                    ? "border-state-warning/50 bg-state-warning-5 text-state-warning"
                    : "border-accent-primary/40 bg-accent-primary/10 text-accent-primary"
                  : "border-border-button text-text-secondary hover:bg-bg-card hover:text-text-primary",
              )}
            >
              {ENV_LABEL[env]}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2.5">
        <Avatar name={name} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-text-primary">{name}</div>
          <div className="truncate text-2xs text-text-secondary">{user?.email ?? ""}</div>
        </div>
        {isSuperadmin && (
          <span className="shrink-0 rounded-full bg-accent-primary/10 px-2 py-0.5 text-2xs font-medium text-accent-primary">
            超管
          </span>
        )}
      </div>
    </div>
  );
}

/** 面板里的分组小标题。 */
export function PanelGroup({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="mb-1">
      {title && <div className="px-2.5 pb-1 pt-3 text-2xs font-medium text-text-secondary">{title}</div>}
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

/** 面板里的可点行（会话 / 库 / 设置分区都用它）。
 *
 * ⚠️ 行**不是一个 `<button>`**：它有 hover 才出现的操作按钮（删除…），
 * 而"按钮里嵌按钮"是无效 HTML（点击事件与焦点都会乱）。结构是
 * 「外层 div + 主区域 button + 尾部操作」—— 和 Open WebUI 的侧栏一致。 */
export function PanelRow({
  active,
  onClick,
  icon: Icon,
  title,
  subtitle,
  trailing,
  className,
}: {
  active?: boolean;
  onClick?: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group flex w-full min-w-0 items-center rounded-xl transition-colors",
        active ? "bg-accent-primary/10" : "hover:bg-bg-card",
        className,
      )}
    >
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/25",
          active ? "font-medium text-accent-primary" : "text-text-secondary hover:text-text-primary",
        )}
      >
        {Icon && <Icon className="size-4 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{title}</span>
          {subtitle && <span className="block truncate text-2xs text-text-secondary">{subtitle}</span>}
        </span>
      </button>
      {trailing && <span className="flex shrink-0 items-center gap-0.5 pe-1">{trailing}</span>}
    </div>
  );
}
