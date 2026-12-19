/**
 * 应用外壳：桌面 = 图标栏 + 二级面板 + 内容区；移动端 = 内容区 + 底部导航，
 * 二级面板进左侧 Sheet（桌面/移动二选一渲染，避免同一控件重复进 DOM）。
 */
import * as React from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { BookText, MessagesSquare, PanelLeft, Settings } from "lucide-react";

import { PageSpinner } from "../components/ui/spinner";
import { Sheet, SheetContent } from "../components/ui/sheet";
import { TooltipProvider } from "../components/ui/tooltip";
import { useMediaQuery } from "../app/scope";
import { useAuth } from "../app/auth";
import { setDataEnv, useDataEnv } from "../app/dataEnv";
import { cn } from "../lib/cn";
import { ChatSide } from "./ChatSide";
import { IconRail } from "./IconRail";
import { KbSide } from "./KbSide";
import { SettingsSide } from "./SettingsSide";

type Zone = "chat" | "kb" | "settings";

function zoneOf(pathname: string): Zone {
  if (pathname.startsWith("/kb")) return "kb";
  if (pathname.startsWith("/settings")) return "settings";
  return "chat";
}

const MOBILE_ZONES = [
  { to: "/chat", label: "对话", icon: MessagesSquare },
  { to: "/kb", label: "知识库", icon: BookText },
  { to: "/settings", label: "设置", icon: Settings },
] as const;

export function AppShell() {
  const { pathname } = useLocation();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [navOpen, setNavOpen] = React.useState(false);
  const { isSuperadmin } = useAuth();
  const dataEnv = useDataEnv();

  const zone = zoneOf(pathname);

  // 普通用户永远只能处于生产环境（例如角色被降级后）。
  React.useEffect(() => {
    if (!isSuperadmin && dataEnv !== "production") setDataEnv("production");
  }, [isSuperadmin, dataEnv]);

  React.useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  const panel = zone === "kb" ? <KbSide /> : zone === "settings" ? <SettingsSide /> : <ChatSide />;

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={200}>
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-bg-canvas text-text-primary md:flex-row">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-[60] focus:rounded-lg focus:border focus:border-accent-primary focus:bg-bg-component focus:px-3 focus:py-2 focus:text-sm focus:text-text-primary focus:shadow-lg"
        >
          跳到主内容
        </a>

        {isDesktop && <IconRail />}

        {isDesktop ? (
          <aside className="flex w-[288px] shrink-0 flex-col border-e border-border-button bg-bg-component">
            {panel}
          </aside>
        ) : (
          <Sheet open={navOpen} onOpenChange={setNavOpen}>
            <SheetContent title={zone === "kb" ? "知识库" : zone === "settings" ? "设置" : "对话"}>
              {panel}
            </SheetContent>
          </Sheet>
        )}

        <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden outline-none">
          {dataEnv === "test" && (
            <div
              role="status"
              className="flex shrink-0 items-center justify-center gap-2 bg-state-warning-5 px-3 py-1.5 text-2xs font-medium text-state-warning"
            >
              测试环境 · 当前只显示测试数据，不会影响生产内容
            </div>
          )}
          <React.Suspense fallback={<PageSpinner label="正在打开页面…" />}>
            <Outlet />
          </React.Suspense>
        </main>

        {!isDesktop && <MobileTabBar onOpenNav={() => setNavOpen(true)} />}
      </div>
    </TooltipProvider>
  );
}

function MobileTabBar({ onOpenNav }: { onOpenNav: () => void }) {
  return (
    <nav
      aria-label="主导航"
      className="flex shrink-0 items-stretch border-t border-border-button bg-bg-component pb-[env(safe-area-inset-bottom)]"
    >
      <button
        type="button"
        onClick={onOpenNav}
        aria-label="打开面板"
        className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-text-secondary transition-colors active:bg-bg-card"
      >
        <PanelLeft aria-hidden="true" className="size-[18px]" />
        <span className="text-2xs">面板</span>
      </button>
      {MOBILE_ZONES.map((z) => (
        <NavLink
          key={z.to}
          to={z.to}
          className={({ isActive }) =>
            cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 transition-colors active:bg-bg-card",
              isActive ? "text-accent-primary" : "text-text-secondary",
            )
          }
        >
          <z.icon aria-hidden="true" className="size-[18px]" />
          <span className="text-2xs">{z.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
