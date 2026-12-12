"use client";
import { Button } from "@/components/ui/button";

export default function ErrorState({ reset }: { reset: () => void }) {
  return <div className="empty"><p role="alert">We couldn’t load this page.</p><Button onClick={reset}>Try again</Button></div>;
}
