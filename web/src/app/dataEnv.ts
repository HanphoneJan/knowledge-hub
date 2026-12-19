/**
 * 数据环境（production / test）状态。
 *
 * - 默认 production：每次新开页面都从生产环境开始；仅当前 SPA 会话内切换。
 * - `X-PKH-Env` 请求头由 `lib/api.ts` 与 `lib/sse.ts` 统一附加。
 * - UI 切换入口只对超管显示（调用方用 `useAuth().isSuperadmin` 判断）。
 */
import * as React from "react";

export type DataEnv = "production" | "test";

export const DATA_ENV_HEADER = "X-PKH-Env";

let current: DataEnv = "production";
const listeners = new Set<() => void>();

export function getDataEnv(): DataEnv {
  return current;
}

export function setDataEnv(next: DataEnv): void {
  if (next === current) return;
  current = next;
  for (const cb of listeners) cb();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function snapshot(): DataEnv {
  return current;
}

function serverSnapshot(): DataEnv {
  return "production";
}

export function useDataEnv(): DataEnv {
  return React.useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** 所有 fetch（含 SSE）都要带的请求头。 */
export function dataEnvHeaders(): Record<string, string> {
  return { [DATA_ENV_HEADER]: current };
}

export const ENV_LABEL: Record<DataEnv, string> = {
  production: "生产环境",
  test: "测试环境",
};
