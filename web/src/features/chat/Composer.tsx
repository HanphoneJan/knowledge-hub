/**
 * 底部悬浮输入条：圆角 24 + 发丝边 + 轻投影；Enter 发送 / Shift+Enter 换行；
 * 发送/停止按钮走品牌蓝；移动端底部留出安全区。
 */
import { ArrowUp, Square } from "lucide-react";
import * as React from "react";

import { Textarea } from "../../components/ui/textarea";
import { cn } from "../../lib/cn";

export function Composer({
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  busy: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [text, setText] = React.useState("");
  const taRef = React.useRef<HTMLTextAreaElement>(null);

  const canSend = !busy && !disabled && text.trim().length > 0;

  const submit = React.useCallback(() => {
    if (!canSend) return;
    onSend(text);
    setText("");
    requestAnimationFrame(() => taRef.current?.focus());
  }, [canSend, onSend, text]);

  const handleKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // 输入法组合中的 Enter 不能当发送（中文输入法选词就是 Enter）。
      const composing = e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229;
      if (e.key === "Enter" && !e.shiftKey && !composing) {
        e.preventDefault();
        submit();
      }
    },
    [submit],
  );

  return (
    <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 sm:px-6 sm:pb-5">
      <div className="mx-auto w-full max-w-[58rem]">
        <div
          className={cn(
            "flex items-end gap-2 rounded-3xl border border-border-button bg-bg-component p-2 shadow-[var(--shadow-float)] transition-colors",
            "focus-within:border-accent-primary/50 focus-within:ring-2 focus-within:ring-accent-primary/10",
          )}
        >
          <Textarea
            ref={taRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            autoSize={{ minRows: 1, maxRows: 8 }}
            resize="none"
            rows={1}
            disabled={disabled}
            placeholder={placeholder ?? "问点什么…（Enter 发送，Shift+Enter 换行）"}
            className={cn(
              "min-h-0 flex-1 border-0 bg-transparent px-2.5 py-1.5 text-sm leading-6 shadow-none",
              "hover:border-0 focus-visible:border-0 focus-visible:ring-0",
            )}
          />
          {busy ? (
            <button
              type="button"
              aria-label="停止生成"
              onClick={onStop}
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-text-primary text-bg-component transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/30"
            >
              <Square aria-hidden="true" className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="发送"
              disabled={!canSend}
              onClick={submit}
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/30",
                canSend
                  ? "bg-accent-primary text-white shadow-xs hover:bg-accent-primary/90 active:scale-95"
                  : "bg-bg-card text-text-disabled",
              )}
            >
              <ArrowUp aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
        <div className="hidden px-2 pt-1.5 text-2xs text-text-secondary sm:block">
          答案只来自你选中的知识库，每条角标都能点开核对原文。
        </div>
      </div>
    </div>
  );
}
