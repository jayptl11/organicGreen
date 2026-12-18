"use client";

import { Check, Share2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ShareButton({ title, publicUrl, compact = false, iconOnly = false }: {
  title: string; publicUrl?: string; compact?: boolean; iconOnly?: boolean;
}) {
  const [feedback, setFeedback] = useState("");
  const [fallback, setFallback] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function share() {
    const url = publicUrl ? new URL(publicUrl, window.location.origin).href : window.location.href;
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
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setFeedback(""), 2500);
    } catch {
      setFallback(url);
    }
  }

  if (compact) {
    return <button className={"feed-action" + (feedback ? " feed-action-copied" : "")} type="button" onClick={share}
      aria-label={feedback ? "Đã sao chép liên kết" : `Chia sẻ "${title}"`}>
      {feedback ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
    </button>;
  }

  return <div className="share-area">
    <button className="button outline" type="button" onClick={share}
      aria-label={iconOnly ? (feedback ? "Đã sao chép liên kết" : "Chia sẻ") : undefined}>
      {feedback ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
      {!iconOnly && (feedback ? "Đã sao chép" : "Chia sẻ")}
    </button>
    {feedback && <div className="dim" role="status">{feedback}</div>}
    {fallback && <label className="field">Liên kết
      <input readOnly value={fallback} onFocus={(event) => event.target.select()} />
    </label>}
  </div>;
}
