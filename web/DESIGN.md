# web/ 设计口径

> 唯一权威的设计约定。改 UI 前先读这里；与 `styles.css` 冲突时以本文件为准，并同步修代码。
> 自动化守卫：`src/app/design.test.ts`（色值、最小字号、工程语言）。

## 1. 视觉语言（与 hanphone 系列客户端对齐）

- **白画布 + 发丝边分卡**：页面 `/app` 与侧栏为纯白 `#FFFFFF`；卡片白底 + 1px `#E5E7EB` 描边，**不用投影分卡**（浮层/输入条允许一处轻投影）。
- **品牌主色**：浅色 `#0066FF`、深色 `#3B82F6`。用途：主按钮、链接、聚焦环、选中态（导航/页签）。
- **文字**：正文 `#0F172A`，二级 `#64748B`，禁用 `#A3ADBB`；深色对应 `#F1F5F9` / `#94A3B8` / `#64748B`。
- **语义色**：成功 `#16A34A`、警告 `#D97706`、错误 `#DC2626`（深色各自提亮），只用于状态，不拿来做装饰。
- **圆角**：控件 8–10px（`rounded-lg/xl`）、卡片 16px（`rounded-2xl`）、登录卡与输入条 24px（`rounded-3xl`）。
- **字号**：最小 12px（`text-2xs`）；正文 14px；元信息 12–13px；页标题 24px。不再出现 10px / 11px。
- **图标**：`lucide-react` 线性图标；图标按钮 32–36px，移动端主要导航项 ≥ 44px。

## 2. 颜色契约

具体色值只允许出现在 `src/styles.css` 的 `:root` / `.dark` 两段；组件层一律用语义 utility
（`bg-bg-component` / `text-text-secondary` / `border-border-button` / `text-accent-primary`）。
`design.test.ts` 会扫描 `src/**/*.tsx` 禁止硬编码 `#hex` / `rgb()`。

## 3. 主题

- 三态：跟随系统 / 浅色 / 深色，唯一入口是**设置 → 外观**。
- 生效开关是 `<html class="dark">`：`index.html` 首绘前内联脚本 + `app/theme.ts` 运行时写入。
- 首绘不闪与单一入口由 `src/app/theme.test.ts` 守住。

## 4. 交互与动效

- **行为原语走 Radix**：Dialog / Sheet / Tooltip / Label / Slot / DropdownMenu（菜单）/ Select（下拉）。
  不再手写键盘导航与浮层定位。对外 API 保持兼容（`ui/menu.tsx`、`ui/select.tsx`）。
- **动效走 `motion`**（`motion/react`）：用于消息进入、空态建议卡、引用抽屉等需要布局/退出动画的位置；
  所有新增动效必须结合 `useReducedMotion()`，CSS 侧保留 `prefers-reduced-motion` 兜底。
- **加载态**：首次加载用同构骨架（`SkeletonRows` / `SkeletonTable`）；已有数据刷新用 `RefreshingContent`
  （保留旧内容 + 半透明 + `aria-busy`），不闪骨架。
- **反馈四态**：hover / focus-visible / active / disabled 齐全；触屏不依赖 hover（hover-only 操作在移动端常显）。
- **危险操作**：`useConfirm()`，初始焦点在“取消”；非决策错误用 `useToast()`。
- **文案**：界面只出现用户语言；不出现 D 编号、契约字段、内部表名、照搬来源等工程说明（守卫会扫）。

## 5. 响应式

- 断点 `768px`：桌面 = 68px 图标栏 + 288px 二级面板 + 内容区；移动 = 内容区 + 底部导航（对话 / 知识库 / 设置 / 面板），
  二级面板进左侧 Sheet。桌面/移动**二选一渲染**，避免重复进 DOM。
- 移动端：使用 `h-dvh` 与 `env(safe-area-inset-bottom)`；文档表在 `<768px` 下改为卡片列表；
  输入条贴底并留安全区；引文抽屉全宽。
- 触控目标：主要按钮 ≥ 36px；底部导航项 56px（`min-h-14`）。

## 6. 验收

```bash
npm run typecheck && npm run build
npm test                 # 含 design.test.ts（色值 / 最小字号 / 文案守卫）
node scripts/smoke.mjs --login
node scripts/screenshot.mjs /chat /kb '/kb/6133?tab=docs'
node scripts/screenshot.mjs --mobile /chat
```

视觉与交互改动必须跑上面的截图脚本目测浅/深与移动视口；不要用真实数据截图。
