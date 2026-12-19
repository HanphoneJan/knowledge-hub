/**
 * 消息列：用户右对齐气泡；助手头像 + 正文 + 编号引用；每条回答可复制。
 * 进入时轻微上浮（motion，尊重 reduced-motion）。
 */
import { AlertTriangle, Check, Copy, Square } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import * as React from "react";

import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Spinner } from "../../components/ui/spinner";
import { useToast } from "../../components/ui/toast";
import { cn } from "../../lib/cn";
import { copyText } from "../../lib/clipboard";
import { AnswerText } from "./AnswerText";
import { toRefs } from "./citations";
import type { Turn } from "./types";

export function MessageList({
  turns,
  onCite,
  onRetry,
}: {
  turns: Turn[];
  onCite: (turnKey: string, idx: number) => void;
  onRetry?: (question: string) => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-7 pb-4">
      {turns.map((t) => (
        <motion.div
          key={t.key}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
        >
          {t.role === "user" ? (
            <UserBubble turn={t} />
          ) : (
            <AssistantBlock turn={t} onCite={onCite} onRetry={onRetry} />
          )}
        </motion.div>
      ))}
    </div>
  );
}

/** 助手头像：品牌蓝底 + 同款书页标。 */
function AssistantAvatar() {
  return (
    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-primary/10 text-accent-primary">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v13a1.5 1.5 0 0 0-1.5-1.5h-5A1.5 1.5 0 0 1 4 16z" />
        <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v13a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 0 20 16z" />
      </svg>
    </span>
  );
}

function UserBubble({ turn }: { turn: Turn }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[90%] whitespace-pre-wrap rounded-3xl bg-bg-card px-4 py-2.5 text-sm leading-6 text-text-primary">
        {turn.content}
      </div>
    </div>
  );
}

function AssistantBlock({
  turn,
  onCite,
  onRetry,
}: {
  turn: Turn;
  onCite: (turnKey: string, idx: number) => void;
  onRetry?: (question: string) => void;
}) {
  const refs = React.useMemo(() => toRefs(turn.sources), [turn.sources]);
  const citations = turn.citations ?? [];

  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        {turn.status === "streaming" && !turn.content && (
          <div className="flex flex-col gap-2 py-1">
            <Spinner label={turn.sources ? "已找到证据，正在生成…" : "正在检索…"} />
            {turn.sources && (
              <div className="text-2xs text-text-secondary">
                检索到 {turn.sources.length} 条证据
                {turn.retrievalMs != null ? `（${Math.round(turn.retrievalMs)}ms）` : ""}
              </div>
            )}
          </div>
        )}

        {turn.content && (
          <AnswerText
            text={turn.content}
            refs={refs}
            dangling={turn.dangling}
            onCite={(idx) => onCite(turn.key, idx)}
          />
        )}

        {turn.status === "error" && (
          <div
            role="alert"
            className="mt-2 flex items-center gap-2 rounded-xl bg-state-error-5 px-3 py-2 text-13 text-state-error"
          >
            <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">生成中断：{turn.error}</span>
            {onRetry && turn.question && (
              <Button variant="ghost" size="xs" onClick={() => onRetry(turn.question as string)}>
                重试
              </Button>
            )}
          </div>
        )}

        {turn.status === "stopped" && (
          <div className="mt-2 flex items-center gap-2 text-2xs text-text-secondary">
            <Square aria-hidden="true" className="size-3" />
            已停止生成（已生成的部分保留）
          </div>
        )}

        {turn.degraded && (
          <div
            role="status"
            className="mt-2 flex items-start gap-2 rounded-xl bg-state-warning-5 px-3 py-2 text-2xs text-state-warning"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 break-words">
              外部大模型不可用，本轮已降级为原文摘录（{turn.degraded}）
            </span>
          </div>
        )}

        {turn.status === "done" && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {citations.length > 0 && (
              <button
                type="button"
                onClick={() => onCite(turn.key, citations[0])}
                className="rounded-md px-1 py-0.5 text-2xs text-text-secondary outline-none transition-colors hover:bg-bg-card hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-primary/25"
              >
                {citations.length} 条引用 · 点角标核对原文
              </button>
            )}
            {turn.history && citations.length > 0 && (
              <Badge variant="secondary" size="sm" title="历史消息不保存引用原文，重新提问即可核验">
                历史记录 · 引用已归档
              </Badge>
            )}
            {(turn.dangling?.length ?? 0) > 0 && (
              <Badge variant="destructive" size="sm">
                悬空引用 {turn.dangling?.join(", ")}
              </Badge>
            )}
            {turn.generator && (
              <Badge variant="secondary" size="sm" title={turn.generator}>
                {turn.generator === "openai_compat"
                  ? "外部大模型"
                  : turn.generator === "extractive"
                    ? "原文摘录"
                    : turn.generator}
              </Badge>
            )}
            {turn.elapsedMs != null && (
              <span className="text-2xs text-text-disabled">
                {(turn.elapsedMs / 1000).toFixed(1)}s
              </span>
            )}
            <CopyButton text={turn.content} />
          </div>
        )}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = React.useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      aria-label={ok ? "已复制" : "复制回答"}
      onClick={() => {
        void copyText(text).then((copied) => {
          setOk(copied);
          if (copied) window.setTimeout(() => setOk(false), 1500);
          else toast.error("复制失败：浏览器不允许访问剪贴板，请手动选中复制。");
        });
      }}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-2xs text-text-secondary outline-none transition-colors hover:bg-bg-card hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-primary/25",
        ok && "text-state-success",
      )}
    >
      {ok ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
      {ok ? "已复制" : "复制"}
    </button>
  );
}
