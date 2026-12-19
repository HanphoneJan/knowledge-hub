# web/ — 前端

React 19 + Vite 7 + TypeScript + Tailwind CSS v4 单页应用。运行时零 CDN、零 Web Font；构建产物由 API 在 `/` 托管。
组件按 shadcn/ui 模式自建（`src/components/ui`），行为原语用 Radix，动效用 motion，
图标用 lucide-react，数据层用 @tanstack/react-query，路由用 react-router-dom v7。

```bash
cd web
npm install
npm run dev -- --host 127.0.0.1   # :5173，/api 代理到 :8010
npm run typecheck
npm test                          # vitest：320 项
npm run build                     # tsc -b && vite build → dist/
```

## 目录

```text
src/
  main.tsx, App.tsx      入口与路由（QueryClient + AuthProvider + BrowserRouter）
  styles.css             Tailwind 入口与语义色 token（:root / .dark）
  app/                   auth（登录态）、dataEnv（生产/测试环境）、scope（库范围）、theme、queryKeys
  shell/                 AppShell、IconRail、SidePanel、ChatSide / KbSide / SettingsSide、ScopePicker
  features/
    chat/                对话页、SSE 消费、消息列表、引用抽屉、页图叠加
    knowledge/           知识库列表与详情（文档 / 检索 / 时间线 / 照片 / 设置）
    settings/            设置分区（资料、外观、工作区与成员、用户管理、外部 LLM 等）
    login/               登录页（密码 / OIDC）
  components/ui/         通用组件与反馈（Dialog / Sheet / Toast / Confirm 等）
  lib/                   纯逻辑模块（api、sse、kbScope、theme、upload、trash 等）及单测
  types/api.ts           与 docs/DESIGN-API.md 对齐的接口类型
```

## 约定

- **数据环境**：`app/dataEnv.ts` 默认 `production`；`lib/api.ts` 与 `lib/sse.ts` 自动附带 `X-PKH-Env`。
  仅超管在侧栏底部可见「生产环境 / 测试环境」切换；切换会重置查询缓存并回对话首页；
  测试环境顶部显示常驻横幅。普通用户始终为生产环境。
- **范围（scope）**：`app/scope.tsx` + `lib/kbScope.ts`；`null` = 服务端默认范围（自己的私有 + 共享/公共）。
  超管列表里 `default_included=false` 的库需显式勾选；范围存 `localStorage["pkh.kbs"]`，切换环境后重置。
- **认证**：API Key 存 `localStorage`；不自动重登；401 清除登录态并回到登录页。
- **SSE**：`/ask` 是 POST，不能用 EventSource；由 `lib/sse.ts` 解析 `sources → delta* → done`。
  `done.degraded` 有值时在消息里明确展示降级原因（服务端会持久化 `generator`/`degraded`）。
- **引用与页图**：页图/缩略图端点需要 Bearer，统一 fetch 成 blob URL；引用来源显示库名与所有者。
  历史消息只保存引用编号，界面如实说明不可重新点开原文。
- **样式**：颜色只写在 `styles.css` 的 `:root` 与 `.dark` 两个段，组件只用语义 utility；
  最小字号 12px；圆角、间距与状态色遵循语义 token。
- **主题**：三态（跟随系统 / 浅色 / 深色），生效方式是 `<html class="dark">`；
  `index.html` 首屏前内联脚本与 `app/theme.ts` 必须保持一致，`app/theme.test.ts` 守卫。
- **交互**：行为原语用 Radix；危险操作走 `useConfirm()`，非决策错误用 `useToast()`；
  动效尊重 `useReducedMotion()`；加载态用骨架/保留旧内容两种明确形态。

## 验收

- `npm run typecheck && npm test && npm run build` 必须通过。
- 接口字段与 `docs/DESIGN-API.md` 对齐；后端契约覆盖由 `eval/contract_check.py` 校验。
- 手动检查可用 `web/scripts/screenshot.mjs` 与 `web/scripts/smoke.mjs`（不是 e2e 契约）。
