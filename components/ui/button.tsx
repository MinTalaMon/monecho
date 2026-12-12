import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonClass = "inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground hover:brightness-95 disabled:opacity-60";
export function Button({ className, ...props }: ComponentProps<"button">) {
  return <button className={cn(buttonClass, className)} {...props} />;
}
