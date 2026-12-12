import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const fieldClass = "mt-1.5 block w-full rounded-lg border border-input bg-card px-3 py-2.5 text-base font-normal text-foreground";

export function Field({ label, className, ...props }: ComponentProps<"input"> & { label: string }) {
  return <label className="block text-sm font-semibold">{label}
    <input className={cn(fieldClass, className)} {...props} />
  </label>;
}
