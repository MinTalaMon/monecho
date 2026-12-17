"use client";
import { Button } from "@/components/ui/button";

export default function ErrorState({ retry }: { retry: () => void }) {
  return <div className="empty"><p role="alert">We couldn’t load this page.</p><Button onClick={retry}>Try again</Button></div>;
}
