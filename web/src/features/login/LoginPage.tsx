/**
 * 登录 / 注册：优先使用 hanphone-blog（OIDC 授权码 + PKCE），保留知识库本地账号兜底。
 *
 * 本地登录纪律：只在用户主动提交时调 login（每次会新铸一把 API Key）；
 * 失败文案原样显示；429 带 Retry-After。
 */
import { useMutation, useQuery } from "@tanstack/react-query";
import { LogIn, UserPlus } from "lucide-react";
import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Alert } from "../../components/ui/alert";
import { Button, buttonVariants } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Segmented } from "../../components/ui/segmented";
import { Spinner } from "../../components/ui/spinner";
import { api, ApiError, errText } from "../../lib/api";
import { useAuth } from "../../app/auth";

/** 429 的 `Retry-After` 是秒数；没有头就给一句通用的。 */
function rateHint(e: unknown): string | null {
  if (e instanceof ApiError && e.status === 429) {
    const raw = (e.detail as { retry_after?: number } | undefined)?.retry_after;
    return raw ? `请求太频繁，请等 ${raw} 秒再试。` : "请求太频繁，请稍后再试。";
  }
  return null;
}

const OIDC_ERRORS: Record<string, string> = {
  disabled: "当前未启用 hanphone 登录。",
  denied: "已取消 hanphone 授权。",
  invalid: "hanphone 登录回调无效，请重试。",
  state: "登录会话已失效，请重新点击登录。",
  expired: "登录等待超时，请重试。",
  exchange: "无法完成 hanphone 登录，请稍后重试。",
  email: "hanphone 账号没有可用邮箱，无法登录。",
  inactive: "账号已停用。",
};

function oidcErrorText(code: string): string {
  return OIDC_ERRORS[code] ?? "hanphone 登录失败，请重试。";
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  const from = (location.state as { from?: string } | null)?.from || "/chat";
  const [mode, setMode] = React.useState<"login" | "register">("login");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [nickname, setNickname] = React.useState("");
  const [err, setErr] = React.useState<string | null>(null);
  const [oidcErr, setOidcErr] = React.useState<string | null>(null);
  const [oidcBusy, setOidcBusy] = React.useState(false);

  const oidcQ = useQuery({
    queryKey: ["auth", "oidc-status"],
    queryFn: () => api.oidcStatus(),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const applyLogin = React.useCallback(
    (r: { api_key: string; user: { id: number; email: string; display_name: string; role?: string | null; nickname?: string | null } }) => {
      signIn(r.api_key, {
        id: r.user.id,
        email: r.user.email,
        display_name: r.user.display_name,
        role: r.user.role ?? null,
        nickname: r.user.nickname ?? null,
      });
    },
    [signIn],
  );

  // OIDC 回调把一次性 code 放在 URL；StrictMode 会跑两次 effect ⇒ 用 ref 防重复兑换。
  const handlingOidc = React.useRef(false);
  React.useEffect(() => {
    if (handlingOidc.current) return;
    handlingOidc.current = true;
    const sp = new URLSearchParams(window.location.search);
    const code = sp.get("oidc_code");
    const errCode = sp.get("oidc_error");
    if (!code && !errCode) return;

    const url = new URL(window.location.href);
    url.searchParams.delete("oidc_code");
    url.searchParams.delete("oidc_error");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);

    if (errCode) {
      setOidcErr(oidcErrorText(errCode));
      return;
    }
    setOidcBusy(true);
    void api
      .oidcExchange(code as string)
      .then((r) => {
        applyLogin(r);
        let next = from;
        try {
          next = sessionStorage.getItem("pkh.oidc.next") || from;
          sessionStorage.removeItem("pkh.oidc.next");
        } catch {
          /* ignore */
        }
        navigate(next.startsWith("/") ? next : "/chat", { replace: true });
      })
      .catch((e) => {
        setOidcBusy(false);
        setOidcErr(errText(e));
      });
  }, [applyLogin, from, navigate]);

  const loginM = useMutation({
    mutationFn: () => api.login(email.trim(), password),
    onSuccess: (r) => {
      applyLogin(r);
      navigate(from, { replace: true });
    },
    onError: (e) => setErr(rateHint(e) ?? errText(e)),
  });

  const registerM = useMutation({
    mutationFn: () => api.register(email.trim(), password, displayName.trim(), nickname.trim() || undefined),
    onSuccess: (r) => {
      applyLogin(r);
      navigate(from, { replace: true });
    },
    onError: (e) => setErr(rateHint(e) ?? errText(e)),
  });

  const busy = loginM.isPending || registerM.isPending;
  const canSubmit =
    email.trim().length > 0 &&
    password.length > 0 &&
    (mode === "login" || displayName.trim().length > 0) &&
    !busy;

  const submit = React.useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      setErr(null);
      if (!canSubmit) return;
      if (mode === "login") loginM.mutate();
      else registerM.mutate();
    },
    [canSubmit, mode, loginM, registerM],
  );

  const oidcEnabled = oidcQ.data?.enabled ?? false;
  const oidcLoginUrl = oidcQ.data?.login_url ?? "/api/v1/auth/oidc/login";

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg-canvas px-4 py-10">
      <div className="flex w-full max-w-[26rem] flex-col gap-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-accent-primary text-white shadow-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 1 4 16z" />
              <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 16z" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Knowledge Hub</h1>
          <p className="text-sm text-text-secondary">你的私人知识库，每一句回答都能回到原文</p>
        </div>

        <Card className="flex flex-col gap-5 rounded-3xl p-6 shadow-xs sm:p-7">
          {oidcErr && <Alert tone="danger">{oidcErr}</Alert>}

          {oidcBusy ? (
            <div className="flex flex-col items-center gap-3 py-10">
              <Spinner label="正在完成 hanphone 登录…" />
            </div>
          ) : (
            <>
              {oidcEnabled && (
                <>
                  <a
                    href={oidcLoginUrl}
                    onClick={() => {
                      try {
                        sessionStorage.setItem("pkh.oidc.next", from);
                      } catch {
                        /* ignore */
                      }
                    }}
                    className={buttonVariants({ size: "lg", className: "w-full" })}
                  >
                    <LogIn aria-hidden="true" className="size-4" />
                    使用 hanphone 账号登录
                  </a>
                  <div className="flex items-center gap-3 text-2xs text-text-secondary">
                    <span className="h-px flex-1 bg-border-button" />
                    或使用知识库账号
                    <span className="h-px flex-1 bg-border-button" />
                  </div>
                </>
              )}

              <Segmented
                className="self-center"
                ariaLabel="登录或注册"
                value={mode}
                onChange={(v) => {
                  setMode(v);
                  setErr(null);
                }}
                options={[
                  { value: "login", label: "登录", icon: LogIn },
                  { value: "register", label: "注册", icon: UserPlus },
                ]}
              />

              <form className="flex flex-col gap-4" onSubmit={submit}>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-email">邮箱或昵称</Label>
                  <Input
                    id="login-email"
                    name="username"
                    value={email}
                    autoComplete="username"
                    aria-invalid={err ? true : undefined}
                    aria-describedby={err ? "login-err" : undefined}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={mode === "login" ? "you@example.com 或昵称" : "you@example.com"}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="login-pw">密码</Label>
                  <Input
                    id="login-pw"
                    name="password"
                    type="password"
                    value={password}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    aria-invalid={err ? true : undefined}
                    aria-describedby={err ? "login-err" : undefined}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                {mode === "register" && (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="reg-name">显示名</Label>
                      <Input
                        id="reg-name"
                        name="name"
                        value={displayName}
                        autoComplete="name"
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="别人看到的名字"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="reg-nick">昵称（可选，唯一，之后可用它登录）</Label>
                      <Input
                        id="reg-nick"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        placeholder="例如 zhangsan"
                      />
                    </div>
                  </>
                )}

                {err && (
                  <Alert id="login-err" tone="danger">
                    {err}
                  </Alert>
                )}

                <Button type="submit" block disabled={!canSubmit} loading={busy}>
                  {mode === "login" ? "登录" : "注册并登录"}
                </Button>
              </form>

              <div className="text-center text-2xs leading-relaxed text-text-secondary">
                {mode === "login" ? (
                  <>
                    登录凭证只保存在当前浏览器中，<strong className="font-semibold text-text-primary">请勿在共享设备上登录</strong>。
                  </>
                ) : (
                  <>注册是否开放由管理员决定。</>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
