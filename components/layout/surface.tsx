"use client";
import {usePathname} from "next/navigation";
import type {ReactNode} from "react";

export function Surface({children,listener}:{children:ReactNode;listener:ReactNode}) {
  const path=usePathname();
  return path==="/admin" || path.startsWith("/admin/")?children:listener;
}
