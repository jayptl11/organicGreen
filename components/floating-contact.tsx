"use client";

import { usePathname } from "next/navigation";
import { ArrowUp, Maximize2, Minimize2, MessageCircle, Phone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AISupportChat } from "./ai-support-chat";
import type { ChatPhone } from "@/lib/ai-config";
import type { PublicChatContacts } from "@/lib/chat-privacy";

const welcome = "Bạn đang nuôi con gì hoặc quan tâm mã sản phẩm nào?";

export function FloatingContact({ phones, zalo, messenger, chatEnabled, publicContacts, chatName, greeting }: {
  phones: ChatPhone[]; zalo: string; messenger: string; chatEnabled: boolean; chatName?: string; greeting?: string; publicContacts: PublicChatContacts;
}) {
  const pathname = usePathname();
  const phoneHref = phones[0]?.href;
  const publicPage = !pathname.startsWith("/quan-tri");
  const [large,setLarge]=useState(false);
  const [open, setOpen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restoreLauncherFocus = useRef(false);
  const panel = useRef<HTMLElement>(null);
  useEffect(()=>{
    const viewport = window.visualViewport;
    if(!viewport || !open) return;
    function fit() {
      if(!panel.current || !viewport)return;
      panel.current.style.setProperty("--visible-height",viewport.height+"px");
      panel.current.style.setProperty("--keyboard-gap",Math.max(0,innerHeight-viewport.height-viewport.offsetTop)+"px");
    }
    fit();
    viewport.addEventListener("resize",fit);
    viewport.addEventListener("scroll",fit);
    return ()=>{viewport.removeEventListener("resize",fit);viewport.removeEventListener("scroll",fit);};
  },[open]);

  useEffect(() => {
    if (!chatEnabled && open) setOpen(false);
  }, [chatEnabled, open]);

  useEffect(() => {
    if (open && publicPage) closeButton.current?.focus();
    else if (restoreLauncherFocus.current) {
      restoreLauncherFocus.current = false;
      launcher.current?.focus();
    }
  }, [open, publicPage]);

  useEffect(() => {
    if (!publicPage) return;
    const onScroll = () => setShowTop(window.scrollY > 380);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [publicPage]);

  useEffect(() => {
    if (!publicPage) return;
    let frame = 0;
    const keepFieldVisible = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (!matchMedia("(max-width: 700px)").matches ||
          !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) ||
          field.closest('dialog, [role="dialog"]')) return;
        const rect = field.getBoundingClientRect();
        const viewport = window.visualViewport;
        const top = viewport?.offsetTop ?? 0;
        const bottom = top + (viewport?.height ?? innerHeight) - 88;
        if (rect.bottom > bottom || rect.top < top + 88) field.scrollIntoView({ block: "center", behavior: "instant" });
      });
    };
    document.addEventListener("focusin", keepFieldVisible);
    window.visualViewport?.addEventListener("resize", keepFieldVisible);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", keepFieldVisible);
      window.visualViewport?.removeEventListener("resize", keepFieldVisible);
    };
  }, [publicPage]);

  function closeChat(restoreFocus = true) {
    restoreLauncherFocus.current = restoreFocus;
    setOpen(false);
  }

  function scrollTop() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  if (!publicPage || !(chatEnabled || zalo || messenger || phoneHref)) return null;

  return <aside className="floating-contact" data-chat-open={chatEnabled && open} aria-label="Liên hệ nhanh" onKeyDown={event => {
    if (open && event.key === "Escape" && !event.defaultPrevented) {
      event.preventDefault();
      closeChat();
    }
  }}>
    <div className="floating-contact-stack">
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

    {showTop && <button
      type="button"
      className="floating-contact-button floating-back-top"
      aria-label="Lên đầu trang"
      title="Lên đầu trang"
      onClick={scrollTop}
    >
      <ArrowUp size={20} aria-hidden="true" />
    </button>}

    {chatEnabled && <section ref={panel} id="floating-support-chat" className="floating-chat-panel" data-large={large} role="dialog" aria-labelledby="floating-chat-title" hidden={!open}>
      <div className="floating-chat-header">
        <div className="chat-identity"><img src="/assets/home/nt-vina-outro.webp" width={38} height={26} alt="" /><div><strong id="floating-chat-title">{chatName && chatName!=="Trợ lý Organic Green"?chatName:"Trợ lý AI Nam Thành"}</strong><small>Hỗ trợ tự động</small></div></div>
        <button type="button" className="floating-contact-close chat-enlarge" aria-label={large?"Thu nhỏ chat":"Mở rộng chat"} onClick={()=>setLarge(!large)}>{large?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button>
        <button ref={closeButton} type="button" className="floating-contact-close" aria-label="Đóng khung chat" onClick={() => closeChat()}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      <div className="floating-chat-body">
        <AISupportChat open={open} enabled={chatEnabled} welcome={greeting || welcome} phones={phones} zalo={zalo} messenger={messenger} publicContacts={publicContacts}
          onNavigate={() => closeChat(false)} />
      </div>
    </section>}
  </aside>;
}
