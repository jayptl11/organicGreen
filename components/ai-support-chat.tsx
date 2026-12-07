"use client";

import Link from "next/link";
import { Phone, Send } from "lucide-react";
import { Fragment, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { requestConsultation } from "@/app/actions";
import type { ChatMessage, ChatPhone, ChatSource } from "@/lib/ai-config";

type Message = ChatMessage & { sources?: ChatSource[]; needsContact?: boolean; proof?: string };

function ChatConsultation({ submission, onClose }: { submission: string; onClose: () => void }) {
  const [result, action, pending] = useActionState(requestConsultation, {});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const firstField = useRef<HTMLInputElement>(null);
  useEffect(() => { firstField.current?.focus(); }, []);
  if (result.success) return <div className="ai-chat-consult">
    <span role="status">Đã nhận yêu cầu. Organic Green sẽ liên hệ theo số bạn cung cấp.</span>
    <div className="ai-chat-consult-actions"><button type="button" className="button outline" onClick={onClose}>Quay lại chat</button></div>
  </div>;
  return <form className="ai-chat-consult" action={action} aria-label="Để lại số điện thoại">
    <input type="hidden" name="submission" value={submission} />
    <label className="trap" aria-hidden="true">Website công ty<input name="company_site" tabIndex={-1} autoComplete="off" /></label>
    <label>Họ tên<input ref={firstField} name="name" required autoComplete="name" maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
    <label>Số điện thoại<input name="phone" type="tel" required autoComplete="tel" maxLength={25} value={phone} onChange={event => setPhone(event.target.value)} /></label>
    <label>Lời nhắn (không bắt buộc)<textarea name="message" rows={2} maxLength={1000} value={message} onChange={event => setMessage(event.target.value)} /></label>
    {result.error && <span role="alert">{result.error}</span>}
    <div className="ai-chat-consult-actions">
      <button type="submit" className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi tư vấn"}</button>
      <button type="button" className="button outline" onClick={onClose} disabled={pending}>Đóng</button>
    </div>
  </form>;
}

export function AISupportChat({ open, welcome, phones, zalo, messenger }: {
  open: boolean; welcome: string; phones: ChatPhone[]; zalo: string; messenger: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [consultation, setConsultation] = useState<string | null>(null);
  const busy = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending, error, open, consultation]);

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
        body: JSON.stringify({ messages: history.map(({ role, content: text, proof }) => ({ role, content: text, proof })) }) });
      const data = await response.json().catch(() => ({})) as { answer?: string; sources?: ChatSource[]; error?: string; needsContact?: boolean; proof?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || "Chưa nhận được phản hồi.");
      const reply: Message = { role: "assistant", content: data.answer, sources: data.sources, needsContact: data.needsContact, proof: data.proof };
      setMessages([...messages, { role: "user" as const, content }, reply].slice(-24));
    } catch (failure) {
      setInput(content);
      setError(failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "Chat đang gián đoạn. Bạn có thể gửi yêu cầu tư vấn.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const contactLinks = <div className="ai-chat-contact-links" role="group" aria-label="Liên hệ tư vấn">
    {phones.length > 0 && <div className="ai-chat-contact-phones">
      <Phone size={15} aria-hidden="true" />
      {phones.map(({ number, href }, index) => <a key={`${href}-${index}`} href={href} aria-label={`Gọi ${number}`}>{number}</a>)}
    </div>}
    {zalo && <a href={zalo} target="_blank" rel="noopener noreferrer">Nhắn Zalo</a>}
    {messenger && <a href={messenger} target="_blank" rel="noopener noreferrer">Nhắn Messenger</a>}
    <button type="button" className="ai-chat-request-button" onClick={() => setConsultation(crypto.randomUUID())}>Để lại số điện thoại</button>
  </div>;

  if (consultation) return <div className="ai-chat ai-chat-consult-view">
    <ChatConsultation submission={consultation} onClose={() => setConsultation(null)} />
  </div>;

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
    <small className="ai-chat-privacy">Chat dùng AI để hỗ trợ tra cứu. Bạn nhập thông tin liên hệ trong form tư vấn. <Link href="/chinh-sach-bao-mat">Bảo mật</Link></small>
  </div>;
}
