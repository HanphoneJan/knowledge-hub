# web/ — 前端

React 19 + Vite 7 + TypeScript + **TailwindCSS v4**（`@tailwindcss/vite`，无 PostCSS）单页应用。
设计口径见 [`DESIGN.md`](./DESIGN.md)；第三方代码与许可见 [`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md)。

组件以 shadcn/ui 模式自建（`src/components/ui/*`），行为原语用 **Radix**
（Dialog / Sheet / Tooltip / Label / Slot / DropdownMenu / Select），动效用 **motion**，
图标 `lucide-react`，数据 `@tanstack/react-query`，路由 `react-router-dom` v7。
**运行时零 CDN / 零 Web Font**，内网离线可用。

```bash
cd web
npm install                # ⚠️ 见下方 allowScripts
npm run dev -- --host 127.0.0.1   # :5173，/api 代理到 :8010
npm test                   # vitest：核心纯逻辑 + 主题/设计口径守卫
npm run typecheck          # tsc --noEmit
npm run build              # tsc -b && vite build
```

### 目测与巡检（开发工具，不是 e2e 契约）

前端**不维护 DOM/class 契约**，唯一的自动化验收线是**接口对齐**，另加一层设计口径静态守卫
（`src/app/design.test.ts`：色值只在 `styles.css`、最小字号 12px、用户可见文案不含工程语言）。
留了两个手动工具：

```bash
node scripts/screenshot.mjs /chat /kb '/kb/6133?tab=docs'   # 每条路由出浅/深两张 → web/.shots/
node scripts/screenshot.mjs --mobile /chat                  # 390×844 移动视口
node scripts/screenshot.mjs /chat '--ask=这个库里有什么？'    # 真发一轮问答 + 打开引用抽屉
node scripts/screenshot.mjs --anon /login                   # 不注入登录态（看登录页）
node scripts/smoke.mjs --login                              # 逐路由：空白页 / console error / 4xx-5xx
```

- 用 `/usr/bin/google-chrome`（playwright-core 不自带浏览器）；`PKH_WEB` 换地址，`PKH_TOKEN` 换登录态；
  `PKH_OUT` 换输出目录、`PKH_WS` / `PKH_KBS` 把侧栏与检索范围收敛到演示数据。
- `smoke.mjs` 是**开发期安全网**（抓白屏、未捕获异常、静默 401 那类失败请求），
  **不是** e2e —— 别往里面加选择器断言（选择器不是契约）。
- `demo-data.mjs` 造一套**合成**演示数据（工作区 + 库 + 自造文档），
  根 `README.md` / `README_EN.md` 的截图就是用它 + `screenshot.mjs` 出的
  —— ⚠️ **别拿真数据截图**：那 36 个真实库是个人资料，截图会随仓库一起公开。

## 目录

```
src/
  styles.css        Tailwind 入口 + 语义设计 token（白画布 / 品牌蓝 / 发丝边）+ `.dark` + `@theme inline` + `@utility`
  main.tsx / App.tsx  入口：QueryClient + AuthProvider + BrowserRouter + 路由表
  app/             主题（theme.ts + theme.test.ts）/ 登录态（auth.tsx）/ 库范围与工作区（scope.tsx）
                   / query key 工厂 / 极简 t() / 设计口径守卫（design.test.ts）
  shell/           外壳：IconRail（桌面图标栏）+ MobileTabBar（移动底部导航）+ SidePanel（二级面板）
                   + ChatSide/KbSide/SettingsSide
  features/
    chat/          对话页：useAsk（SSE）/ Composer / MessageList / AnswerText / CitationDrawer / PageOverlay
    knowledge/     知识库：列表（搜索 + 卡片）/ 详情（tabs: DocsTab·SearchTab·TimelineTab·PhotosTab·KbSettingsTab）
                   + strategy.ts（切分策略的前端投影；纯逻辑 + 单测）
    settings/      设置 7 分区：sections.ts 是**唯一**清单 + sections/*
    login/         登录 / 注册
  components/ui/   Button / Badge / Card / Table / Input / Textarea / Select(Radix) / Switch / Segmented /
                   Tabs / Dialog / Sheet / Tooltip / Progress / Skeleton / RefreshingContent / EmptyState /
                   Alert / Menu(Radix) / Avatar / RichText / Spinner / Confirm / Toast / Page(+PageHeader)
  lib/             纯逻辑核心（`src/lib/*`：API 客户端、SSE、坐标、时间线…各自带单测）
  types/api.ts     契约的手抄投影（接口对齐的唯一真相）
```

## 样式系统与主题

规矩集中在 `DESIGN.md` 与 `styles.css`：颜色只出现在 `:root` / `.dark` 两段；组件只用语义 utility；
最小字号 12px；`cn()` 要注册自定义字号；`RichText` 渲染 `**粗体**`；危险动作走 `useConfirm()`、
非决策错误走 `useToast()`。

实现上的三点约定：

- `styles.css` 用 `@custom-variant dark (&:where(.dark, .dark *))`：Tailwind v4 默认把 `dark:` 绑到
  `prefers-color-scheme`，这里改成类驱动，手动选浅色时才不会被系统带暗。
- 圆角：控件 `rounded-lg/xl`、卡片 `rounded-2xl`（16px）、气泡与输入条 `rounded-3xl`（24px）。
- 主题：存储键 `localStorage["pkh.theme"]`（意图 `light`/`dark`/`system`）→ 生效开关
  **`<html class="dark">`**（写入方 `app/theme.ts` + `index.html` 首绘前**普通**内联脚本）→
  `app/theme.test.ts` 6 条守卫扫 `index.html`。**单一入口**（设置 → 外观）与**首绘不闪**别动。

## 必须保住的坑（实现都在 `lib/*` 与功能目录里）

| 坑 | 一句话 | 权威出处 |
|---|---|---|
| **画框坐标** | `locations[].bbox` 是**归一化 0~1**，`toRect` 是唯一换算点；按 `locations` 的**形状**分派（`row`/`col` → 网格、`kind==="page"` → 整页、其余 → 单框），**不按 `kind`** | `lib/boxes.ts`；渲染在 `features/chat/PageOverlay.tsx`（换算成百分比铺回，显示尺寸与坐标解耦） |
| **页图不能用 `<img src>`** | 页图/缩略图/原图三个端点都要 Bearer ⇒ 一律 `fetch` → blob → objectURL | `features/chat/useBlobUrl.ts` |
| **进度** | 百分比**只能**来自 `jobs.progress`；没有 `jobs` 行就什么都不显示；`done`/`failed` 不画条 | `lib/progress.ts`；轮询用 `refetchInterval`（纯函数判定），绕开手写定时器那个坑 |
| **上传** | 单请求 ≤20 份（分批）；上传阶段**不给百分比**；汇总只算这一批、平均**排除失败** | `lib/upload.ts` |
| **SSE** | `/ask` 是 POST ⇒ 不能用 `EventSource`；`fetch` + `ReadableStream` 手解 `\n\n`；帧序 `sources → delta* → done`，**`sources` 先到就先画引用卡** | `lib/sse.ts` |
| **历史消息的角标** | 后端 `chat_messages` 只存编号、不存来源身份 ⇒ 历史 `[n]` **点不出原文**，界面如实说明、不给死链 | `features/chat/types.ts` |
| **回收站 / 覆盖式更新** | 软删 30 天可恢复（三态 restore/expired/blocked）；「清空」是**唯一不可撤销**的端点 ⇒ 先 `dry_run` 预览再确认 | `lib/trash.ts` · `lib/containerTrash.ts` |
| **时间线 / 照片墙** | `days` 是**子集**（"某天不在日历里" ≠ "那天没记录"），对 file 库**不发**注定 400 的请求；照片墙**不丢无日期的照片**（最后一档），`page` 以 **URL** 为唯一真相 | `lib/timeline.ts` · `lib/photos.ts` |
| **结果正文** | 用 `hit.text`，**不用** `snippets`（它是字面子串匹配的产物，自然语言提问常常为空）——`snippets` 只用来打高亮 | `lib/api.ts::searchKbs` |

## 验收

- `npm run typecheck && npm run build` 必须过；`npm test` 必须全绿（当前 **320** 项：纯逻辑单测 + 主题首绘守卫 + 设计口径守卫 + 切分策略 + locale 守卫）。
- 接口对齐：`src/types/api.ts` 与 `docs/DESIGN-API.md` 一致；后端 `uv run python eval/contract_check.py` 守路径/方法/参数面。
- 逐页浅/深 + 移动视口**目测**（`scripts/screenshot.mjs`）+ `scripts/smoke.mjs` 无 console error / 无 4xx-5xx。

## 已知取舍

- **不引入 pdf.js**：底图用后端渲染的页图，与服务端 `render_page_with_boxes` 的框位同源。代价：页面不能选中文字。
- **API Key 存 localStorage**（当前鉴权模型就是「每个客户端一把 key」）。**key 等同密码**，别在共享机器上登录。
- **不自动重登**：每次登录都会新铸一把 key，反复登录会把 `api_keys` 表塞满。只在 401 时清登录态。
- **依赖策略：零无必要依赖，而不是零依赖**。不引 zustand / i18n / 整套 UI 套件；身份/状态用 context，
  文案 `t()` 自写；但**行为原语用 Radix**（DropdownMenu / Select 等，键盘与焦点管理白送），
  **动效用 motion**（配合 `useReducedMotion`），不自己手写菜单/下拉/进出场动画。
- **支持改切分策略与新建工作区**：知识库「设置」页有策略卡（六种策略 + 修改只对新文档生效的提示 +
  `contextual` 没配 LLM 时明说会降级 + `late` 更慢 + `semantic` 对 PDF 不生效 + 「重新解析全部 N 份」的出口），
  设置 →「工作区与成员」可新建工作区。`Kb.chunk_strategy` 是可选的（缺省按默认策略渲染，
  默认值只在 `features/knowledge/strategy.ts::strategyOf()` 落一次）。
- **改切分策略仍然只对"之后摄取的文档"生效**（后端 `PATCH /kb/{id}` 刻意不自动重跑）——
  界面因此必须给出「重新解析全部」这个出口，否则那句提示就是空话。

## npm 的 `allowScripts`

`package.json` 里有 `"allowScripts": {"esbuild@0.28.2": true}`。npm 11 默认**不执行**依赖的 install 脚本，
不显式批准的话 esbuild 的二进制装不上、`vite` 直接起不来。
