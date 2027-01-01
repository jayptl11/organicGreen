"use client";

import "./contact-invite.css";
import { usePathname, useSearchParams } from "next/navigation";
import { Sparkles, ArrowRight, ArrowUp, Maximize2, Minimize2, MessageCircle, Phone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AISupportChat } from "./ai-support-chat";
import { pageHelp } from "@/lib/chat-prompt";
import type { ChatConsultationProduct, ChatPhone } from "@/lib/ai-config";
import type { PublicChatContacts } from "@/lib/chat-privacy";

const welcome = "Bạn đang nuôi con gì hoặc quan tâm mã sản phẩm nào?";

export function FloatingContact({
  phones,
  zalo,
  messenger,
  chatEnabled,
  publicContacts,
  chatName,
  greeting,
}: {
  phones: ChatPhone[];
  zalo: string;
  messenger: string;
  chatEnabled: boolean;
  chatName?: string;
  greeting?: string;
  publicContacts: PublicChatContacts;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [viewed, setViewed] = useState<ChatConsultationProduct>();
  const [article, setArticle] = useState<{ path: string; category: string }>();
  const product = viewed && pathname === "/san-pham/" + viewed.slug ? viewed : undefined;
  const category = pathname.startsWith("/kien-thuc/")
    ? article?.path === pathname
      ? article.category
      : undefined
    : params.get("muc") || params.get("danhmuc") || params.get("nhom");
  const help =
    pathname.startsWith("/kien-thuc/") && !category
      ? undefined
      : pageHelp(pathname, category, params.get("vatnuoi"), product);
  const topic = help && pathname + "|" + help.question;
  const [prompt, setPrompt] = useState("");
  const [selected, setSelected] = useState("");
  const lastShown = useRef("");
  const [hidden, setHidden] = useState(false);
  const prompted = useRef(new Set<string>());
  const muted = useRef(false);
  const phoneHref = phones[0]?.href;
  const publicPage = !pathname.startsWith("/quan-tri");
  const [large, setLarge] = useState(false);
  const [open, setOpen] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!chatEnabled || !/^\/(san-pham|kien-thuc)\//.test(pathname)) return;
    const read = () => {
      if (pathname.startsWith("/san-pham/")) {
        const el = document.querySelector<HTMLElement>("[data-chat-code][data-chat-slug]");
        const code = el?.dataset.chatCode,
          slug = el?.dataset.chatSlug;
        if (!code || !slug || pathname !== "/san-pham/" + slug) return false;
        setViewed({ code, slug });
      } else {
        const category = document.querySelector<HTMLElement>("[data-chat-section]")?.dataset.chatSection;
        if (!category) return false;
        setArticle({ path: pathname, category });
      }
      return true;
    };
    if (read()) return;
    const observer = new MutationObserver(() => {
      if (read()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timeout = setTimeout(() => observer.disconnect(), 10000);
    return () => {
      clearTimeout(timeout);
      observer.disconnect();
    };
  }, [pathname, chatEnabled]);

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  useEffect(() => {
    if (topic && selected && selected !== topic) setSelected("");
    setPrompt("");
    if (
      !topic ||
      !chatEnabled ||
      open ||
      hidden ||
      muted.current ||
      prompted.current.has(topic) ||
      matchMedia("(max-height:430px)").matches
    )
      return;
    try {
      if (sessionStorage.getItem("og-chat-hints-muted")) return;
      if (sessionStorage.getItem("og-chat-last-hint") === topic) {
        lastShown.current = topic;
        return;
      }
    } catch {}
    let lastScroll = 0;
    const onScroll = () => {
      lastScroll = performance.now();
    };
    const showWhenStill = () => {
      const remaining = lastScroll + 1200 - performance.now();
      if (remaining > 0) {
        timer = window.setTimeout(showWhenStill, remaining);
        return;
      }
      window.removeEventListener("scroll", onScroll);
      if (
        document.hidden ||
        document.querySelector(
          "dialog[open], #site-navigation.open, .site-edit-toolbar, form:focus-within, [contenteditable=true]:focus",
        )
      )
        return;
      lastShown.current = topic;
      setPrompt(topic);
      prompted.current.add(topic);
      try {
        sessionStorage.setItem("og-chat-last-hint", topic);
      } catch {}
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    let timer = window.setTimeout(showWhenStill, 5500);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [topic, open, hidden, chatEnabled]);

  useEffect(() => {
    if (!prompt) return;
    const timer = window.setTimeout(() => {
      if (!document.querySelector(".contact-invite:is(:hover,:focus-within)")) setPrompt("");
    }, 16000);
    return () => window.clearTimeout(timer);
  }, [prompt]);
  function dismiss() {
    lastShown.current = "";
    muted.current = true;
    setPrompt("");
    try {
      sessionStorage.setItem("og-chat-hints-muted", "1");
    } catch {}
  }
  function startChat(fromHint = false) {
    if (topic) {
      prompted.current.add(topic);
    }
    setSelected(topic && (fromHint || lastShown.current === topic) ? topic : "");
    setPrompt("");
    setOpen(true);
  }
  function finishHint() {
    setSelected("");
    lastShown.current = "";
    try {
      if (sessionStorage.getItem("og-chat-last-hint") === topic) sessionStorage.removeItem("og-chat-last-hint");
    } catch {}
  }
  const restoreLauncherFocus = useRef(false);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !open) return;
    function fit() {
      if (!panel.current || !viewport) return;
      panel.current.style.setProperty("--visible-height", viewport.height + "px");
      panel.current.style.setProperty(
        "--keyboard-gap",
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px",
      );
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [open]);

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
        if (
          !matchMedia("(max-width: 700px)").matches ||
          !(
            field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement
          ) ||
          field.closest('dialog, [role="dialog"]')
        )
          return;
        const rect = field.getBoundingClientRect();
        const viewport = window.visualViewport;
        const top = viewport?.offsetTop ?? 0;
        const bottom = top + (viewport?.height ?? innerHeight) - 88;
        if (rect.bottom > bottom || rect.top < top + 88)
          field.scrollIntoView({ block: "center", behavior: "instant" });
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
    setSelected("");
    setOpen(false);
  }

  function scrollTop() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  if (!publicPage || !(chatEnabled || zalo || messenger || phoneHref)) return null;

  const showHint = !!(topic && prompt === topic && !open && !hidden && chatEnabled);
  return (
    <aside
      className="floating-contact"
      data-hint={showHint}
      data-paused={hidden}
      data-chat-open={chatEnabled && open}
      aria-label="Liên hệ nhanh"
      onKeyDown={(event) => {
        if (open && event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          closeChat();
        }
      }}
    >
      {showHint && help && (
        <div
          className="contact-invite"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              dismiss();
              launcher.current?.focus();
            }
          }}
        >
          <div className="invite-name">
            <Sparkles size={16} aria-hidden />
            Trợ lý AI Nam Thành
          </div>
          <button type="button" className="invite-close" onClick={dismiss} aria-label="Ẩn gợi ý trong tab này">
            <X size={18} aria-hidden />
          </button>
          <p role="status">{help.question}</p>
          <button type="button" className="invite-action" onClick={() => startChat(true)}>
            {help.label}
            <ArrowRight size={17} aria-hidden />
          </button>
        </div>
      )}
      <div className="floating-contact-stack">
        {chatEnabled && (
          <button
            ref={launcher}
            className="floating-contact-button floating-chat"
            type="button"
            aria-label={open ? "Đóng chat hỗ trợ" : "Mở chat hỗ trợ"}
            title={open ? "Đóng chat hỗ trợ" : "Chat hỗ trợ"}
            aria-expanded={open}
            aria-controls="floating-support-chat"
            onClick={() => (open ? closeChat() : startChat(showHint))}
          >
            {open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
          </button>
        )}
        {zalo && (
          <a
            className="floating-contact-button floating-zalo"
            href={zalo}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Nhắn Zalo"
            title="Nhắn Zalo"
          >
            <span className="floating-zalo-mark" aria-hidden="true">
              Zalo
            </span>
          </a>
        )}
        {messenger && (
          <a
            className="floating-contact-button floating-messenger"
            href={messenger}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Nhắn Messenger"
            title="Nhắn Messenger"
          >
            <img src="/assets/messenger.svg" alt="" width={28} height={28} />
          </a>
        )}
        {phoneHref && (
          <a
            className="floating-contact-button floating-phone"
            href={phoneHref}
            aria-label="Gọi tư vấn"
            title="Gọi tư vấn"
          >
            <Phone size={20} aria-hidden="true" />
          </a>
        )}
      </div>

      {showTop && (
        <button
          type="button"
          className="floating-contact-button floating-back-top"
          aria-label="Lên đầu trang"
          title="Lên đầu trang"
          onClick={scrollTop}
        >
          <ArrowUp size={20} aria-hidden="true" />
        </button>
      )}

      {chatEnabled && (
        <section
          ref={panel}
          id="floating-support-chat"
          className="floating-chat-panel"
          data-large={large}
          role="dialog"
          aria-labelledby="floating-chat-title"
          hidden={!open}
        >
          <div className="floating-chat-header">
            <div className="chat-identity">
              <img src="/assets/home/nt-vina-outro.webp" width={38} height={26} alt="" />
              <div>
                <strong id="floating-chat-title">
                  {chatName && chatName !== "Trợ lý Organic Green" ? chatName : "Trợ lý AI Nam Thành"}
                </strong>
                <small>Hỗ trợ tự động</small>
              </div>
            </div>
            <button
              type="button"
              className="floating-contact-close chat-enlarge"
              aria-label={large ? "Thu nhỏ chat" : "Mở rộng chat"}
              onClick={() => setLarge(!large)}
            >
              {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              ref={closeButton}
              type="button"
              className="floating-contact-close"
              aria-label="Đóng khung chat"
              onClick={() => closeChat()}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
          <div className="floating-chat-body">
            <AISupportChat
              viewed={product}
              help={topic === selected ? help : undefined}
              onHelpDone={finishHint}
              open={open}
              enabled={chatEnabled}
              welcome={greeting || welcome}
              phones={phones}
              zalo={zalo}
              messenger={messenger}
              publicContacts={publicContacts}
              onNavigate={() => closeChat(false)}
            />
          </div>
        </section>
      )}
    </aside>
  );
}
