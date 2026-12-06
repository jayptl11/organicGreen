"use client";

import Link from "next/link";
import { Phone, Send } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import type { ChatMessage, ChatPhone, ChatSource } from "@/lib/ai-config";

type Message = ChatMessage & { sources?: ChatSource[]; needsContact?: boolean };

export function AISupportChat({ open, welcome, phones, zalo, messenger }: {
  open: boolean; welcome: string; phones: ChatPhone[]; zalo: string; messenger: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending, error, open]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || busy.current) return;
    busy.current = true;
    setPending(true);
    setInput("");
    setError("");
    try {
      const history = [...messages.slice(-10), { role: "user" as const, content }];
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map(({ role, content: text }) => ({ role, content: text })) }) });
      const data = await response.json().catch(() => ({})) as { answer?: string; sources?: ChatSource[]; error?: string; needsContact?: boolean };
      if (!response.ok || !data.answer) throw new Error(data.error || "Chưa nhận được phản hồi.");
      const reply: Message = { role: "assistant", content: data.answer, sources: data.sources, needsContact: data.needsContact };
      setMessages([...messages, { role: "user" as const, content }, reply].slice(-24));
    } catch (failure) {
      setInput(content);
      setError(failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "Chat đang gián đoạn. Bạn có thể gửi yêu cầu tư vấn.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const contactLinks = (phones.length > 0 || zalo || messenger) ? <div className="ai-chat-contact-links" role="group" aria-label="Liên hệ tư vấn">
    {phones.length > 0 && <div className="ai-chat-contact-phones">
      <Phone size={15} aria-hidden="true" />
      {phones.map(({ number, href }, index) => <a key={`${href}-${index}`} href={href} aria-label={`Gọi ${number}`}>{number}</a>)}
    </div>}
    {zalo && <a href={zalo} target="_blank" rel="noopener noreferrer">Nhắn Zalo</a>}
    {messenger && <a href={messenger} target="_blank" rel="noopener noreferrer">Nhắn Messenger</a>}
  </div> : null;

  return <div className="ai-chat">
    <div className="ai-chat-transcript" ref={transcript} role="log" aria-label="Hội thoại tư vấn">
      <p>{welcome}</p>
      {messages.map((message, index) => <Fragment key={index}>
        <div className={`ai-chat-message ${message.role}`}>
          <p>{message.content}</p>
          {message.sources?.length ? <ul aria-label="Nguồn tham khảo">{message.sources.map((source, index) => <li key={index}>
            {source.href ? <Link href={source.href}>{source.title}</Link> : <span>Tài liệu · {source.title}</span>}
          </li>)}</ul> : null}
        </div>
        {message.needsContact && contactLinks}
      </Fragment>)}
      {pending && <p className="dim" role="status">Đang trả lời…</p>}
      {error && <>
        <p className="dim" role="alert">{error}</p>
        {contactLinks}
      </>}
    </div>
    <form className="ai-chat-compose" onSubmit={send}>
      <label className="skip-visual" htmlFor="ai-chat-question">Câu hỏi tư vấn</label>
      <input id="ai-chat-question" value={input} onChange={(event) => setInput(event.target.value)} maxLength={1000} placeholder="Nhập câu hỏi của bạn…" />
      <button className="button" type="submit" aria-label="Gửi câu hỏi" disabled={pending || !input.trim()}><Send size={18} aria-hidden="true" /></button>
    </form>
  </div>;
}
