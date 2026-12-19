/**
 * Button —— 语义化按钮（品牌主色 `--accent-primary`，四态齐全 + 统一聚焦环）。
 *
 * 历史：早期逐字照搬 RAGFlow（Apache-2.0）；2026-12 视觉对齐后主按钮改为品牌蓝，
 * 聚焦环统一为 2px 品牌色半透明环。
 */
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/cn";

const buttonVariants = cva(
  cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-transparent text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] outline-none active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-50",
    "focus-visible:border-accent-primary focus-visible:ring-2 focus-visible:ring-accent-primary/25",
    '[&_svg]:pointer-events-none [&_svg:not([class*="size-"])]:size-4 [&_svg]:shrink-0',
  ),
  {
    variants: {
      variant: {
        default:
          "bg-accent-primary text-white shadow-xs hover:bg-accent-primary/90 focus-visible:bg-accent-primary/90",

        secondary:
          "bg-bg-card text-text-primary hover:bg-border-button focus-visible:bg-border-button",

        highlighted:
          "bg-accent-primary text-white border-b-4 border-b-accent-primary/60 hover:bg-accent-primary/90",

        accent: "bg-accent-primary text-white hover:bg-accent-primary/90",

        destructive:
          "bg-state-error text-white shadow-xs hover:bg-state-error/90 focus-visible:ring-state-error/25",

        outline:
          "border-border-button bg-bg-component text-text-primary hover:border-border-default hover:bg-bg-card",

        dashed:
          "border-border-button border-dashed text-text-secondary hover:border-border-default hover:bg-bg-card hover:text-text-primary",

        icon: "bg-transparent text-text-secondary hover:bg-bg-card hover:text-text-primary",

        transparent:
          "bg-transparent text-text-secondary hover:bg-bg-card hover:text-text-primary",

        danger:
          "bg-transparent border-state-error/40 text-state-error hover:bg-state-error-5",

        "danger-hover":
          "border-border-button bg-bg-component text-text-secondary hover:border-state-error/40 hover:bg-state-error-5 hover:text-state-error",

        ghost:
          "text-text-secondary hover:bg-bg-card hover:text-text-primary focus-visible:bg-bg-card",

        delete: "text-text-secondary hover:bg-state-error-5 hover:text-state-error",

        link: "text-accent-primary underline-offset-4 hover:underline",

        static: "text-text-secondary hover:text-text-primary",
      },
      size: {
        auto: "",
        xl: "h-12 rounded-xl px-5 gap-3",
        lg: "h-10 rounded-xl px-4",
        default: "h-9 px-3.5",
        sm: "h-8 px-2.5 gap-1",
        xs: "h-7 rounded-md px-2 gap-1 text-xs",
        "icon-xl": "size-12 rounded-xl",
        "icon-lg": "size-10 rounded-xl",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-xs": "size-7 rounded-md",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export type ButtonProps = {
  asChild?: boolean;
  loading?: boolean;
  block?: boolean;
  dot?: boolean;
} & ButtonVariants &
  React.ButtonHTMLAttributes<HTMLButtonElement>;

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { children, className, variant, size, dot = false, asChild = false, loading = false, disabled = false, block = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, className }), { "w-full": block }, { relative: dot })}
      ref={ref}
      disabled={loading || disabled}
      {...props}
    >
      <>
        {dot && (
          <span className="absolute -right-[3px] -top-[3px] size-[6px] rounded-full bg-state-error" />
        )}
        {loading && <Loader2 className="animate-spin" />}
        {children}
      </>
    </Comp>
  );
});

Button.displayName = "Button";

export const ButtonLoading = Button;

export { Button, buttonVariants };
