/**
 * Select —— Radix Select（键盘导航、typeahead、焦点管理、移动端点击区齐备）。
 *
 * 对外 API 保持原样：`value` / `onChange(v)` / `options` / `ariaLabel`，调用点无需改。
 */
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
}

export function Select<T extends string | number>({
  value,
  onChange,
  options,
  className,
  placeholder,
  disabled,
  id,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<SelectOption<T>>;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}) {
  const current = options.find((o) => String(o.value) === String(value));

  return (
    <SelectPrimitive.Root
      value={String(value)}
      disabled={disabled}
      onValueChange={(raw) => {
        const hit = options.find((o) => String(o.value) === raw);
        if (hit) onChange(hit.value);
      }}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-9 min-w-[6rem] items-center justify-between gap-2 rounded-lg border border-border-button bg-bg-input px-3 text-sm text-text-primary outline-none transition-colors",
          "hover:border-border-default focus-visible:border-accent-primary focus-visible:ring-2 focus-visible:ring-accent-primary/20",
          "disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-text-disabled",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder}>
          {current?.label ?? placeholder ?? ""}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-text-secondary" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={8}
          className="z-[70] max-h-[min(320px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-border-button bg-bg-component p-1 shadow-lg data-[state=open]:animate-overlay-in"
        >
          <SelectPrimitive.Viewport>
            {options.map((o) => (
              <SelectPrimitive.Item
                key={String(o.value)}
                value={String(o.value)}
                disabled={o.disabled}
                className={cn(
                  "relative flex cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-2.5 pr-7 text-13 text-text-primary outline-none transition-colors",
                  "data-[highlighted]:bg-bg-card data-[state=checked]:font-medium",
                  "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                )}
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex items-center text-accent-primary">
                  <Check className="size-3.5" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
