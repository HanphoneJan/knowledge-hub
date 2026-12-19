# 第三方代码与设计来源（web/）

> D188 明确允许**逐字照搬**同栈参考项目的代码；这份文件就是那条"保留版权 / NOTICE"的落地。
> 只列**真的拷了代码或色值**的来源；只借"设计"（布局/间距/交互）的不列代码版权，但要写明来源。

## RAGFlow（Apache License 2.0）

- 上游：<https://github.com/infiniflow/ragflow> · 本地只读参考：`.research/ragflow/`
- 许可：Apache-2.0（允许复制、修改、再分发，需保留版权与许可声明）
- 我们的技术栈与它同栈（React + TypeScript + Tailwind + shadcn/ui 模式）⇒ **可以逐字照搬**。
- 🔑 **许可证全文随附在本仓库**：[`THIRD-PARTY-LICENSES/Apache-2.0.txt`](./THIRD-PARTY-LICENSES/Apache-2.0.txt)
  （Apache-2.0 §4(a) 要求把许可证副本交给接收方）。
- ⚠️ 上游这 6 个文件**没有逐文件版权头**（`web/src/components/ui/*.tsx` 直接从 `import` 开始），
  RAGFlow 仓库里也**没有 NOTICE 文件** ⇒ 我们能遵行的就是：① 随附许可证全文；② 在**我们这边**
  的每个拷贝文件头部写明"照搬自谁 + 改了什么"（§4(b) 的 modified-files 声明）；
  ③ 这份清单写明出处与改动（§4(c) 的归属声明）。**不要**在文件头编造上游版权行。

### 源自上游的文件（已在本项目重做外观与交互）

| 我们的文件 | 上游文件 | 实际改动 |
|---|---|---|
| `src/components/ui/button.tsx` | `web/src/components/ui/button.tsx` | `cn` import；去 `asLink`；2026-12 改为品牌蓝主色、统一聚焦环与四态 |
| `src/components/ui/badge.tsx` | `web/src/components/ui/badge.tsx` | `cn` import；补 `dot`、`accent` 变体；品牌色板 |
| `src/components/ui/card.tsx` | `web/src/components/ui/card.tsx` | `cn` import；`CardHeader` 紧凑内边距；改为白底 + 1px 发丝边、零投影 |
| `src/components/ui/table.tsx` | `web/src/components/ui/table.tsx` | `cn` import；补 `TableEmptyRow`；白底卡片 + 表头浅底 + 行 hover |
| `src/components/ui/input.tsx` | `web/src/components/ui/input.tsx` | `cn` import；去掉 react-i18next 包装；保留 prefix/suffix/密码眼睛逻辑；圆角与聚焦环重做 |
| `src/components/ui/textarea.tsx` | `web/src/components/ui/textarea.tsx` | `cn` import；保留 `autoSize` 自增高；圆角与聚焦环重做 |
| `src/shell/SidePanel.tsx` 的行/分组写法 | `web/src/components/ui/*` 的组合方式 | 结构参考，非逐字 |

### 语义 token 名（`src/styles.css`）

组件里沿用的语义 token 名（`--bg-base` / `--bg-card` / `--bg-input` / `--bg-title` /
`--text-primary` / `--text-secondary` / `--text-disabled` / `--border-default` /
`--border-button` / `--accent-primary` / `--state-success|warning|error` …）来自 RAGFlow，
用作兼容别名；**具体色值与字号已全部换成本项目的设计口径**（白画布 + 发丝边 + 品牌蓝，见
`web/DESIGN.md`），不再是上游色值。

### 没有照搬的部分（有意）

- **它的 `hooks/` 与 `services/`**（打它自己的后端）⇒ 一律换成我们的 `src/lib/api.ts`。
- **它的 i18n**（`react-i18next`）⇒ 用 `src/app/i18n.ts` 的极简 `t()`（直接返回中文）。
- **它的 zustand store** ⇒ 用 React state / context。
- **它的类型**（`IDataset` / `ITenant` …）⇒ 一律用我们的 `src/types/api.ts`。
- **它的 Tailwind v3 配置**（`tailwind.config.js` 里的 `borderRadius` 覆盖等）⇒ 我们用 Tailwind v4 默认刻度。

## Open WebUI（BSD-3-Clause + 品牌条款）

- 上游：<https://github.com/open-webui/open-webui> · 本地只读参考：`.research/open-webui/`
- 它是 **SvelteKit**：`.svelte` 源码拷进 React 编不过 ⇒ **只 1:1 还原设计，不拷代码**。

参考了设计的部分（**无代码复制**）：
对话页的顶部细栏、居中阅读列、用户右对齐气泡、助手「头像 + 无气泡正文 + 可点 `[n]` 角标」、
底部悬浮圆角输入条、空态「品牌标 + 大标题 + 建议卡网格」、二级面板「新对话 + 最近」。
外观已按 `web/DESIGN.md` 统一为品牌蓝 / 白画布口径，动作显隐也改为触屏常显。

⚠️ 上游另有一份品牌使用条款（logo / 名称）⇒ 我们不使用它的任何商标或美术资源，
品牌标是我们自己画的一个占位 glyph。
