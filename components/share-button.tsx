"use client";

import { Link2, Mail, MessageCircle, Send, Share2, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

export function ShareButton({ title, publicUrl, compact = false, iconOnly = false }: {
  title: string; publicUrl?: string; compact?: boolean; iconOnly?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState("");
  const [manual, setManual] = useState(false);
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => { setReady(true); }, []);

  useEffect(() => {
    if (url && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [url]);

  function open() {
    setFeedback("");
    setManual(false);
    setUrl(new URL(publicUrl ?? window.location.pathname, window.location.origin).href);
  }

  async function nativeShare() {
    try { await navigator.share({ title, url }); dialog.current?.close(); }
    catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback("Hãy chọn một kênh chia sẻ trong danh sách.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Đã sao chép liên kết.");
    } catch {
      setManual(true);
      setFeedback("Chọn liên kết bên dưới để sao chép.");
    }
  }

  const link = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  return <div className="share-area">
    <button className={compact ? "feed-action" : "button outline"} type="button" onClick={open} disabled={!ready}
      aria-haspopup="dialog" aria-label={compact || iconOnly ? `Chia sẻ "${title}"` : undefined}>
      <Share2 size={compact ? 18 : 16} aria-hidden="true" />
      {!compact && !iconOnly && "Chia sẻ"}
    </button>
    <dialog ref={dialog} className="share-dialog" aria-labelledby={titleId} onClose={() => setUrl("")}>
      <header className="share-dialog-head">
        <h2 id={titleId}>Chia sẻ</h2>
        <button type="button" className="link-button" aria-label="Đóng chia sẻ" onClick={() => dialog.current?.close()}>
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      {url && <>
        <p className="share-dialog-title">{title}</p>
        <div className="share-options">
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${link}`} target="_blank" rel="noopener noreferrer">
            <Share2 size={18} aria-hidden="true" /> Facebook
          </a>
          <a href={`https://t.me/share/url?url=${link}&text=${text}`} target="_blank" rel="noopener noreferrer">
            <Send size={18} aria-hidden="true" /> Telegram
          </a>
          <a href={`https://wa.me/?text=${encodeURIComponent(title + "\n" + url)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={18} aria-hidden="true" /> WhatsApp
          </a>
          <a href={`mailto:?subject=${text}&body=${link}`}><Mail size={18} aria-hidden="true" /> Email</a>
          <button type="button" onClick={() => void copy()}><Link2 size={18} aria-hidden="true" /> Sao chép liên kết</button>
          {typeof navigator !== "undefined" && typeof navigator.share === "function" &&
            <button type="button" onClick={() => void nativeShare()}><Share2 size={18} aria-hidden="true" /> Ứng dụng khác</button>}
        </div>
        {feedback && <p className="dim" role="status">{feedback}</p>}
        {manual && <label className="field">Liên kết<input readOnly value={url} onFocus={event => event.target.select()} /></label>}
      </>}
    </dialog>
  </div>;
}
