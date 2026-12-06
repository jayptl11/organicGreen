"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AISupportChat } from "./ai-support-chat";
import type { ChatPhone } from "@/lib/ai-config";

const welcome = "Tôi có thể giúp gì cho bạn?";
const delay = 2 * 60 * 1000;
const reminderKey = "organic-green-support-reminder";

export function FloatingContact({ phones, zalo, messenger, chatEnabled }: { phones: ChatPhone[]; zalo: string; messenger: string; chatEnabled: boolean }) {
  const pathname = usePathname();
  const phoneHref = phones[0]?.href;
  const publicPage = !pathname.startsWith("/quan-tri");
  const [open, setOpen] = useState(false);
  const [reminder, setReminder] = useState(false);
  const [unread, setUnread] = useState(false);
  const greeted = useRef(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  function markGreeted() {
    greeted.current = true;
    try { window.sessionStorage.setItem(reminderKey, "seen"); } catch {}
  }

  useEffect(() => {
    if (!publicPage || greeted.current) return;
    try { if (window.sessionStorage.getItem(reminderKey) === "seen") return; } catch {}

    const timer = window.setTimeout(() => {
      if (greeted.current) return;
      markGreeted();
      setReminder(true);
      setUnread(true);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [publicPage]);

  useEffect(() => {
    if (open && publicPage) closeButton.current?.focus();
  }, [open, publicPage]);

  function dismissReminder() {
    markGreeted();
    setReminder(false);
    setUnread(false);
  }

  function showChat() {
    dismissReminder();
    setOpen(true);
  }

  function closeChat(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launcher.current?.focus();
  }

  if (!publicPage) return null;

  return <aside className="floating-contact" data-chat-open={open} aria-label="Liên hệ nhanh" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      closeChat();
    }
  }}>
    <button ref={launcher} className="floating-contact-button floating-chat" type="button"
      aria-label={open ? "Đóng chat hỗ trợ" : unread ? "Mở chat hỗ trợ, 1 thông báo mới" : "Mở chat hỗ trợ"}
      title={open ? "Đóng chat hỗ trợ" : "Chat hỗ trợ"} aria-expanded={open} aria-controls="floating-support-chat"
      onClick={() => open ? closeChat() : showChat()}>
      {open ? <X size={24} aria-hidden="true" /> : <MessageCircle size={24} aria-hidden="true" />}
      {unread && <span className="floating-contact-badge" aria-hidden="true">1</span>}
    </button>
    {zalo && <a className="floating-contact-button floating-zalo" href={zalo} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Zalo" title="Nhắn Zalo"><span className="floating-zalo-mark" aria-hidden="true">Zalo</span></a>}
    {messenger && <a className="floating-contact-button floating-messenger" href={messenger} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Messenger" title="Nhắn Messenger">
      <img src="/assets/messenger.svg" alt="" width={32} height={32} />
    </a>}
    {phoneHref && <a className="floating-contact-button floating-phone" href={phoneHref} aria-label="Gọi tư vấn" title="Gọi tư vấn">
      <Phone size={22} aria-hidden="true" />
    </a>}

    {reminder && !open && <div className="floating-contact-reminder">
      <span role="status" className="skip-visual">Tin nhắn mới. {welcome}</span>
      <button type="button" className="floating-reminder-message" onClick={showChat}>{welcome}</button>
      <button type="button" className="floating-contact-close" aria-label="Đóng lời chào" onClick={() => {
        dismissReminder();
        launcher.current?.focus();
      }}><X size={16} aria-hidden="true" /></button>
    </div>}

    <section id="floating-support-chat" className="floating-chat-panel" aria-labelledby="floating-chat-title" hidden={!open}>
      <div className="floating-chat-header">
        <strong id="floating-chat-title">Hỗ trợ Organic Green</strong>
        <button ref={closeButton} type="button" className="floating-contact-close" aria-label="Đóng khung chat" onClick={() => closeChat()}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      <div className="floating-chat-body">
        {chatEnabled
          ? <AISupportChat open={open} welcome={welcome} phones={phones} zalo={zalo} messenger={messenger} />
          : <p>{welcome}</p>}
        <div className="floating-chat-links">
          <Link className="button outline" href="/san-pham" onClick={() => closeChat(false)}>Xem sản phẩm</Link>
          <Link className="button" href="/lien-he#nhan-tu-van" onClick={() => closeChat(false)}>Gửi yêu cầu tư vấn</Link>
        </div>
      </div>
    </section>
  </aside>;
}
