"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AISupportChat } from "./ai-support-chat";
import type { ChatPhone } from "@/lib/ai-config";

const welcome = "Tôi là trợ lý của Organic Green. Tôi có thể giúp gì cho bạn?";
const followUp = "Bạn đang nuôi con gì? Tôi có thể gợi ý thức ăn theo giai đoạn nuôi.";
const followUpDelay = 90_000;
const reminderKey = "organic-green-chat-notices";
type ReminderSchedule = number | "done" | null;

function readReminderSchedule(): ReminderSchedule {
  try {
    const saved = window.sessionStorage.getItem(reminderKey);
    if (saved === "done") return saved;
    const firstShownAt = Number(saved);
    if (Number.isFinite(firstShownAt) && firstShownAt > 0) return firstShownAt;
  } catch {}
  return null;
}

function storeReminderSchedule(schedule: number | "done") {
  try { window.sessionStorage.setItem(reminderKey, String(schedule)); } catch {}
}

export function FloatingContact({ phones, zalo, messenger, chatEnabled }: { phones: ChatPhone[]; zalo: string; messenger: string; chatEnabled: boolean }) {
  const pathname = usePathname();
  const phoneHref = phones[0]?.href;
  const publicPage = !pathname.startsWith("/quan-tri");
  const [open, setOpen] = useState(false);
  const [openingLine, setOpeningLine] = useState(welcome);
  const [reminder, setReminder] = useState<string | null>(null);
  const schedule = useRef<ReminderSchedule>(null);
  const notification = useRef<{ needsSound: boolean } | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const chime = audio.current;
    if (!publicPage || !chime) return;
    const sound = chime;
    function playNotice() {
      const notice = notification.current;
      if (!notice?.needsSound || document.hidden) return;
      notice.needsSound = false;
      sound.currentTime = 0;
      void sound.play().catch((error: DOMException) => {
        if (error.name === "NotAllowedError") notice.needsSound = true;
      });
    }
    function announce(message: string) {
      notification.current = { needsSound: true };
      setReminder(message);
      playNotice();
    }

    schedule.current ??= readReminderSchedule();
    let timer: number | undefined;
    if (schedule.current !== "done") {
      if (schedule.current === null) {
        schedule.current = Date.now();
        storeReminderSchedule(schedule.current);
        announce(welcome);
      }
      timer = window.setTimeout(() => {
        if (schedule.current === "done") return;
        schedule.current = "done";
        storeReminderSchedule("done");
        announce(followUp);
      }, Math.max(0, schedule.current + followUpDelay - Date.now()));
    }
    window.addEventListener("pointerup", playNotice);
    window.addEventListener("keydown", playNotice);
    document.addEventListener("visibilitychange", playNotice);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", playNotice);
      window.removeEventListener("keydown", playNotice);
      document.removeEventListener("visibilitychange", playNotice);
    };
  }, [publicPage]);

  useEffect(() => {
    if (open && publicPage) closeButton.current?.focus();
  }, [open, publicPage]);

  function dismissReminder() {
    notification.current = null;
    setReminder(null);
  }

  function showChat() {
    schedule.current = "done";
    storeReminderSchedule("done");
    if (reminder) setOpeningLine(reminder);
    dismissReminder();
    setOpen(true);
  }

  function closeChat(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) launcher.current?.focus();
  }

  if (!publicPage) return null;

  const chatLinks = <div className="floating-chat-links">
    <Link className="button outline" href="/san-pham" onClick={() => closeChat(false)}>Xem sản phẩm</Link>
    <Link className="button" href="/lien-he#nhan-tu-van" onClick={() => closeChat(false)}>Gửi yêu cầu tư vấn</Link>
  </div>;

  return <aside className="floating-contact" data-chat-open={open} aria-label="Liên hệ nhanh" onKeyDown={(event) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      closeChat();
    }
  }}>
    <audio ref={audio} src="/assets/chat-chime.wav" preload="none" aria-hidden="true" />
    <span role="status" className="skip-visual">{reminder && !open ? `Tin nhắn mới. ${reminder}` : ""}</span>

    <button ref={launcher} className="floating-contact-button floating-chat" type="button" data-unread={Boolean(reminder) || undefined}
      aria-label={open ? "Đóng chat hỗ trợ" : reminder ? "Mở chat hỗ trợ, 1 thông báo mới" : "Mở chat hỗ trợ"}
      title={open ? "Đóng chat hỗ trợ" : "Chat hỗ trợ"} aria-expanded={open} aria-controls="floating-support-chat"
      onClick={() => open ? closeChat() : showChat()}>
      {open ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}
      {reminder && !open && <span className="floating-contact-badge" aria-hidden="true">1</span>}
    </button>
    {zalo && <a className="floating-contact-button floating-zalo" href={zalo} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Zalo" title="Nhắn Zalo"><span className="floating-zalo-mark" aria-hidden="true">Zalo</span></a>}
    {messenger && <a className="floating-contact-button floating-messenger" href={messenger} target="_blank" rel="noopener noreferrer"
      aria-label="Nhắn Messenger" title="Nhắn Messenger"><img src="/assets/messenger.svg" alt="" width={28} height={28} /></a>}
    {phoneHref && <a className="floating-contact-button floating-phone" href={phoneHref} aria-label="Gọi tư vấn" title="Gọi tư vấn">
      <Phone size={20} aria-hidden="true" />
    </a>}

    {reminder && !open && <div className="floating-contact-reminder">
      <button type="button" className="floating-reminder-message" onClick={showChat}>{reminder}</button>
      <button type="button" className="floating-contact-close" aria-label="Đóng thông báo chat" onClick={() => {
        dismissReminder();
        launcher.current?.focus();
      }}><X size={16} aria-hidden="true" /></button>
    </div>}

    <section id="floating-support-chat" className="floating-chat-panel" aria-labelledby="floating-chat-title" hidden={!open}>
      <div className="floating-chat-header">
        <strong id="floating-chat-title">Trợ lý Organic Green</strong>
        <button ref={closeButton} type="button" className="floating-contact-close" aria-label="Đóng khung chat" onClick={() => closeChat()}>
          <X size={19} aria-hidden="true" />
        </button>
      </div>
      <div className="floating-chat-body">
        {chatEnabled
          ? <AISupportChat open={open} welcome={openingLine} phones={phones} zalo={zalo} messenger={messenger}>{chatLinks}</AISupportChat>
          : <><p>{openingLine}</p>{chatLinks}</>}
      </div>
    </section>
  </aside>;
}
