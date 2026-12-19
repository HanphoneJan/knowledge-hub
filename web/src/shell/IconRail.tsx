/** 桌面左侧图标栏（对话 / 知识库 / 设置 + 退出）。 */
import { BookText, LogOut, MessagesSquare, Settings } from "lucide-react";
import * as React from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { Hint } from "../components/ui/tooltip";
import { useAuth } from "../app/auth";
import { cn } from "../lib/cn";

const ZONES = [
  { to: "/chat", label: "对话", icon: MessagesSquare },
  { to: "/kb", label: "知识库", icon: BookText },
  { to: "/settings", label: "设置", icon: Settings },
] as const;

export function IconRail() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = React.useCallback(() => {
    signOut();
    navigate("/login", { replace: true });
  }, [signOut, navigate]);

  return (
    <nav className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 border-e border-border-button bg-bg-component py-3">
      <div className="mb-3 flex size-10 items-center justify-center rounded-xl bg-accent-primary text-white shadow-sm">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 1 4 16z" />
          <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 16z" />
        </svg>
      </div>

      {ZONES.map((z) => (
        <NavLink key={z.to} to={z.to} className="group flex flex-col items-center" aria-label={z.label}>
          {({ isActive }) => (
            <span
              className={cn(
                "flex size-11 flex-col items-center justify-center gap-1 rounded-xl transition-colors",
                isActive
                  ? "bg-accent-primary/10 text-accent-primary"
                  : "text-text-secondary hover:bg-bg-card hover:text-text-primary",
              )}
            >
              <z.icon aria-hidden="true" className="size-[19px] shrink-0" />
              <span className="text-2xs leading-none">{z.label}</span>
            </span>
          )}
        </NavLink>
      ))}

      <div className="mt-auto flex flex-col items-center gap-1.5">
        <Hint label={`退出（${user?.display_name ?? user?.email ?? "当前账号"}）`} side="right">
          <button
            type="button"
            aria-label="退出登录"
            onClick={handleSignOut}
            className="flex size-11 items-center justify-center rounded-xl text-text-secondary outline-none transition-colors hover:bg-bg-card hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-primary/25"
          >
            <LogOut aria-hidden="true" className="size-[19px]" />
          </button>
        </Hint>
      </div>
    </nav>
  );
}
