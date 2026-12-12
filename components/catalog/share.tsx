"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

export function ShareButton() {
  const [feedback, setFeedback] = useState("");
  return <>
    <button className="pill outline-button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setFeedback("Link copied");
      } catch { setFeedback("Copy the link from your address bar."); }
    }}><Share2 size={16}/>Share</button>
    <span role="status">{feedback}</span>
  </>;
}
