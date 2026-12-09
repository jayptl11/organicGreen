"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

export function ShareButton({ title, publicUrl }: { title: string; publicUrl?: string }) {
  const [feedback, setFeedback] = useState("");
  const [fallback, setFallback] = useState("");
  async function share() {
    const url = publicUrl ?? window.location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Đã sao chép liên kết.");
    } catch {
      setFallback(url);
    }
  }
  return <div className="share-area">
    <button className="button outline" type="button" onClick={share}>
      {feedback ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
      {feedback ? "Đã sao chép" : "Chia sẻ"}
    </button>
    {feedback && <div className="dim" role="status">{feedback}</div>}
    {fallback && <label className="field">Liên kết
      <input readOnly value={fallback} onFocus={(event) => event.target.select()} />
    </label>}
  </div>;
}
