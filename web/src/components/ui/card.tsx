/** Card —— 白底 + 1px 发丝边分卡，零投影（与 hanphone-blog 客户端视觉口径一致）。 */
import * as React from "react";

import { cn } from "../../lib/cn";

const Card = React.forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As
    ref={ref}
    className={cn("rounded-2xl border border-border-button bg-bg-component", className)}
    {...props}
  />
));
Card.displayName = "Card";

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As ref={ref} className={cn("flex flex-col space-y-1.5 p-4", className)} {...props} />
));
CardHeader.displayName = "CardHeader";

const CardTitle = React.forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As ref={ref} className={cn("text-[15px] font-semibold leading-normal text-text-primary", className)} {...props} />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As ref={ref} className={cn("text-13 leading-relaxed text-text-secondary", className)} {...props} />
));
CardDescription.displayName = "CardDescription";

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As ref={ref} className={cn("p-4 pt-0", className)} {...props} />
));
CardContent.displayName = "CardContent";

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { as?: React.ElementType }
>(({ as: As = "div", className, ...props }, ref) => (
  <As ref={ref} className={cn("flex items-center p-4 pt-0", className)} {...props} />
));
CardFooter.displayName = "CardFooter";

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
