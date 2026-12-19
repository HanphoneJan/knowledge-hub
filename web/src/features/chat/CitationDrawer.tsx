/**
 * 引用抽屉 —— **非模态**（CONVENTIONS §10.5：`fixed` 的 `aside`，不加遮罩、
 * 不加焦点陷阱）⇒ 打开时后面仍要能操作（继续追问、翻检索结果）。
 *
 * 内容：证据列表 → 选中一条 → 页图 + 框（`PageOverlay`）+ 原文 + 元信息。
 *
 * ⚠️ 历史消息没有来源内容（`chat_messages` 只存角标编号）⇒ 抽屉里如实说明，
 * 不给一个"看起来能点但点不开"的空壳。
 */
import { BookOpen, ExternalLink, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import * as React from "react";

import { api, errText } from "../../lib/api";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";
import { useToast } from "../../components/ui/toast";
import type { SourceItem } from "../../types/api";
import { PageOverlay } from "./PageOverlay";
import { sourceDate, toRefs } from "./citations";

export function CitationDrawer({
  open,
  onClose,
  sources,
  focusIdx,
  history,
}: {
  open: boolean;
  onClose: () => void;
  sources?: SourceItem[];
  /** 点角标时高亮/滚动到的那一条。 */
  focusIdx: number | null;
  /** 历史消息：没有来源（只能说明）。 */
  history?: boolean;
}) {
  const refs = React.useMemo(() => toRefs(sources), [sources]);
  const toast = useToast();
  const reduce = useReducedMotion();
  const [active, setActive] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setActive(focusIdx ?? refs[0]?.idx ?? null);
  }, [open, focusIdx, refs]);

  const current = refs.find((r) => r.idx === active)?.source ?? null;

  return (
    <AnimatePresence>
      {open && (
    <motion.aside
      aria-label="引用来源"
      initial={reduce ? false : { x: 28, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { x: 28, opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      className="fixed inset-y-0 end-0 z-40 flex w-full max-w-[440px] flex-col border-s border-border-button bg-bg-component shadow-xl sm:w-[min(440px,92vw)]"
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border-button px-4">
        <div className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
          <BookOpen aria-hidden="true" className="size-4 text-text-secondary" />
          引用来源
          {refs.length > 0 && <span className="text-text-secondary">（{refs.length}）</span>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="关闭引用" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {history && (
          <Alert tone="info" className="mb-3">
            历史消息只保留了引用编号，没有保存原文位置。重新提问一次即可点开核对。
          </Alert>
        )}

        {!history && refs.length === 0 && (
          <EmptyState
            icon={BookOpen}
            title="这一轮没有引用"
            description="这次回答没有标注引用，或者没有检索到相关证据。"
          />
        )}

        {refs.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {refs.map(({ idx, source }) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActive(idx)}
                className={
                  "flex w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-primary/25 " +
                  (active === idx
                    ? "border-accent-primary/40 bg-accent-primary/[0.04]"
                    : "border-transparent hover:bg-bg-card")
                }
              >
                <div className="flex items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-cite/12 text-2xs font-medium text-cite">
                    {idx}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-13 text-text-primary">
                    {source.title || `文档 #${source.doc_id}`}
                  </span>
                  <Badge variant="secondary" size="sm">
                    {source.kind}
                  </Badge>
                </div>
                <div className="line-clamp-2 text-2xs text-text-secondary">
                  {source.text?.slice(0, 160) || "（没有正文）"}
                </div>
              </button>
            ))}
          </div>
        )}

        {current && (
          <div className="mt-3 flex flex-col gap-3 border-t border-border-button pt-3">
            <div className="flex flex-wrap items-center gap-2 text-2xs text-text-secondary">
              <span className="truncate">{current.title || `文档 #${current.doc_id}`}</span>
              {current.kb_name && (
                <span>
                  · 来自「{current.kb_name}」{current.owner_name ? `（${current.owner_name}）` : ""}
                </span>
              )}
              <span>· chunk #{current.chunk_index}</span>
              {sourceDate(current) && <span>· {sourceDate(current)}</span>}
              <span>· score {current.score.toFixed(4)}</span>
            </div>

            <PageOverlay
              docId={current.doc_id}
              kind={current.kind}
              locations={current.locations}
              fileName={current.title || `文档 #${current.doc_id}`}
            />

            <div className="flex flex-col gap-1">
              <div className="text-2xs font-medium text-text-secondary">命中的原文片段</div>
              <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border-button bg-bg-list p-3 text-13 leading-relaxed text-text-primary">
                {current.text || "（暂无原文片段）"}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  // ⚠️ 不能直接 `window.open('/api/v1/documents/…/preview')`：
                  // 新标签页带不了 Bearer 头 ⇒ 只会开到一张 401 页。
                  // 必须先在当前上下文 fetch 成 blob，再把 objectURL 开出去。
                  void api
                    .photoBlob(current.doc_id)
                    .then((blob) => {
                      const url = URL.createObjectURL(blob);
                      window.open(url, "_blank", "noopener");
                      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
                    })
                    .catch((e: unknown) => toast.error(errText(e)));
                }}
              >
                <ExternalLink aria-hidden="true" className="size-3.5" />
                在新标签页打开原件
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.aside>
      )}
    </AnimatePresence>
  );
}
