"use client";

import Link from "next/link";
import { ConsultationLink } from "./consultation-dialog";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AISupportChat } from "./ai-support-chat";
import type { ChatPhone } from "@/lib/ai-config";
import type { PublicChatContacts } from "@/lib/chat-privacy";

const welcome = "Chào bạn! Mình là trợ lý Organic Green. Bạn đang nuôi con gì hoặc cần tra mã sản phẩm nào?";

export function FloatingContact({ phones, zalo, messenger, chatEnabled, publicContacts }: {
  phones: ChatPhone[]; zalo: string; messenger: string; chatEnabled: boolean; publicContacts: PublicChatContacts;
}) {
  const pathname = usePathname();
  const phoneHref = phones[0]?.href;
  const publicPage = !pathname.startsWith("/quan-tri");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { setReady(true); }, []);

  useEffect(() => {
    if (!chatEnabled && open) setOpen(false);
  }, [chatEnabled, open]);

  useEffect(() => {
    if (open && publicPage) closeButton.current?.focus();
  }, [open, publicPage]);

  function closeChat(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) (expanded ? launcher.current : trigger.current)?.focus();
  }

  if (!publicPage) return null;

  const chatLinks = <div className="floating-chat-links">
    <Link className="button outline" href="/san-pham" onClick={() => closeChat(false)}>Xem sản phẩm</Link>
    <ConsultationLink className="button">Gửi yêu cầu tư vấn</ConsultationLink>
  </div>;

  return <aside className="floating-contact" data-chat-open={chatEnabled && open} data-expanded={expanded || open} aria-label="Liên hệ nhanh" onKeyDown={event => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      if (open) closeChat();
      else if (expanded) { setExpanded(false); trigger.current?.focus(); }
    }
  }}>
    <button ref={trigger} className="floating-contact-button floating-contact-launcher" type="button" disabled={!ready}
      aria-label={expanded || open ? "Đóng liên hệ nhanh" : "Mở liên hệ nhanh"} aria-expanded={expanded || open} aria-controls="floating-contact-options"
      onClick={() => { if (open) closeChat(false); setExpanded(!(expanded || open)); }}>
      {expanded || open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
    </button>
    <div id="floating-contact-options" className="floating-contact-options">
    {chatEnabled && <button ref={launcher} className="floating-contact-button floating-chat" type="button"
      aria-label={open ? "Đóng chat hỗ trợ" : "Mở chat hỗ trợ"}
      title={open ? "Đóng chat hỗ trợ" : "Chat hỗ trợ"} aria-expanded={open} aria-controls="floating-support-chat"
      onClick={() => open ? closeChat() : setOpen(true)}>
      {open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
    </button>}
    {zalo && <a className="floating-contact-button floating-zalo" href={zalo} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Zalo" title="Nhắn Zalo"><span className="floating-zalo-mark" aria-hidden="true">Zalo</span></a>}
    {messenger && <a className="floating-contact-button floating-messenger" href={messenger} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Messenger" title="Nhắn Messenger"><img src="/assets/messenger.svg" alt="" width={28} height={28} /></a>}
    {phoneHref && <a className="floating-contact-button floating-phone" href={phoneHref} aria-label="Gọi tư vấn" title="Gọi tư vấn">
      <Phone size={20} aria-hidden="true" />
    </a>}
    </div>

    {chatEnabled && <section id="floating-support-chat" className="floating-chat-panel" role="dialog" aria-labelledby="floating-chat-title" hidden={!open}>
      <div className="floating-chat-header">
        <strong id="floating-chat-title">Trợ lý Organic Green</strong>
        <button ref={closeButton} type="button" className="floating-contact-close" aria-label="Đóng khung chat" onClick={() => closeChat()}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      <div className="floating-chat-body">
        <AISupportChat open={open} enabled={chatEnabled} welcome={welcome} phones={phones} zalo={zalo} messenger={messenger} publicContacts={publicContacts}
          onNavigate={() => closeChat(false)}>{chatLinks}</AISupportChat>
      </div>
    </section>}
  </aside>;
}
