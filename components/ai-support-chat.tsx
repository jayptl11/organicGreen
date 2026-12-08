"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleCheck, Phone, Send } from "lucide-react";
import { Fragment, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { requestConsultation } from "@/app/actions";
import type { ChatPhone, ChatRecommendation, ChatSource } from "@/lib/ai-config";
import { clearTabChat, readTabChat, saveTabChat, type ChatDisplayMessage } from "@/lib/chat-tab-storage";

function ChatConsultation({ submission, onClose }: { submission: string; onClose: () => void }) {
  const [result, action, pending] = useActionState(requestConsultation, {});
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, [result.success]);
  const back = <button type="button" className="ai-chat-consult-back" onClick={onClose} disabled={pending}>
    <ArrowLeft size={16} aria-hidden="true" /> Quay lại chat
  </button>;
  if (result.success) return <div className="ai-chat-consult ai-chat-consult-success">
    <div className="ai-chat-consult-heading" role="status">
      <span className="ai-chat-consult-icon"><CircleCheck size={21} aria-hidden="true" /></span>
      <div>
        <h2 ref={title} tabIndex={-1}>Đã nhận yêu cầu</h2>
        <small>Đội tư vấn sẽ gọi lại theo số bạn đã gửi.</small>
      </div>
    </div>
    {back}
  </div>;
  return <form className="ai-chat-consult" action={action} aria-labelledby="ai-chat-consult-title">
    <div className="ai-chat-consult-heading">
      <span className="ai-chat-consult-icon"><Phone size={19} aria-hidden="true" /></span>
      <div>
        <h2 id="ai-chat-consult-title" ref={title} tabIndex={-1}>Để lại số điện thoại</h2>
        <small>Đội tư vấn Organic Green sẽ gọi lại cho bạn.</small>
      </div>
    </div>
    <input type="hidden" name="submission" value={submission} />
    <label className="trap" aria-hidden="true">Website công ty<input name="company_site" tabIndex={-1} autoComplete="off" /></label>
    <div className="ai-chat-consult-fields">
      <label>Họ tên<input name="name" required autoComplete="name" placeholder="Nhập họ tên" maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label>
      <label>Số điện thoại<input name="phone" type="tel" required autoComplete="tel" placeholder="Nhập số điện thoại" maxLength={25} value={phone} onChange={event => setPhone(event.target.value)} /></label>
      <label><span>Lời nhắn <small>(không bắt buộc)</small></span><textarea name="message" rows={2} placeholder="Ví dụ: Tư vấn thức ăn cho gà con" maxLength={1000} value={message} onChange={event => setMessage(event.target.value)} /></label>
    </div>
    {result.error && <span className="ai-chat-consult-error" role="alert">{result.error}</span>}
    <div className="ai-chat-consult-actions">
      <button type="submit" className="button ai-chat-consult-send" disabled={pending}>
        {pending ? "Đang gửi…" : "Gửi yêu cầu"} <ArrowRight size={17} aria-hidden="true" />
      </button>
      {back}
    </div>
  </form>;
}

export function AISupportChat({ open, welcome, phones, zalo, messenger, children }: {
  open: boolean; welcome: string; phones: ChatPhone[]; zalo: string; messenger: string; children: ReactNode;
}) {
  const [messages, setMessages] = useState<ChatDisplayMessage[]>([]);
  const [restored, setRestored] = useState(false);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [outgoingMessage, setOutgoingMessage] = useState("");
  const [error, setError] = useState("");
  const [consultation, setConsultation] = useState<string | null>(null);
  const busy = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const session = useRef<{ conversation?: string; expires?: number }>({});

  useEffect(() => {
    try {
      const saved = readTabChat(window.sessionStorage);
      if (saved) {
        session.current = { conversation: saved.conversation, expires: saved.expires };
        setMessages(saved.messages);
      }
    } catch { /* Some browsers restrict access to sessionStorage. */ }
    setRestored(true);
    return () => activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (open && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages, pending, outgoingMessage, error, open, consultation]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || !restored || busy.current) return;
    busy.current = true;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setOutgoingMessage(content);
    setInput("");
    setError("");
    try {
      const expired = Boolean(session.current.expires && session.current.expires <= Date.now());
      if (expired) resetConversation();
      const previous = expired ? [] : messages;
      const history = [...previous.slice(-10), { role: "user" as const, content }];
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" },
        signal: controller.signal, body: JSON.stringify({ conversation: session.current.conversation,
          messages: history.map(({ role, content: text, proof }) => ({ role, content: text, proof })) }) });
      const data = await response.json().catch(() => ({})) as { answer?: string; sources?: ChatSource[]; recommendations?: ChatRecommendation[];
        error?: string; needsContact?: boolean; proof?: string; conversation?: string; contextReset?: boolean };
      if (!response.ok || !data.answer) throw new Error(data.error || "Chưa nhận được phản hồi.");
      if (controller.signal.aborted) return;
      const recommendations = data.recommendations?.filter(({ href }) => href.startsWith("/cong-dong/bai-viet/"));
      const reply: ChatDisplayMessage = { role: "assistant", content: data.answer, sources: data.sources, recommendations,
        needsContact: data.needsContact, proof: data.proof };
      const next = [...(data.contextReset ? [] : previous), { role: "user" as const, content }, reply].slice(-24);
      setMessages(next);
      if (data.conversation) {
        session.current = { conversation: data.conversation, expires: data.contextReset ? undefined : session.current.expires };
        try { session.current.expires = saveTabChat(window.sessionStorage, next, data.conversation, session.current.expires); }
        catch { /* The current tab can keep chatting in memory. */ }
      }
      setOutgoingMessage("");
    } catch (failure) {
      if (controller.signal.aborted) return;
      setInput(current => current.trim() ? current : content);
      setError(failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "Chat đang gián đoạn. Bạn có thể gửi yêu cầu tư vấn.");
    } finally {
      activeRequest.current = null;
      busy.current = false;
      if (!controller.signal.aborted) {
        setPending(false);
        setOutgoingMessage("");
      }
    }
  }

  function resetConversation() {
    session.current = {};
    setMessages([]);
    try { clearTabChat(window.sessionStorage); } catch { /* Ignore restricted storage. */ }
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
    {messages.length > 0 && <button className="ai-chat-restart" type="button" disabled={pending} onClick={() => {
      resetConversation(); setInput(""); setError("");
    }}>Bắt đầu lại</button>}
    <div className="ai-chat-transcript" ref={transcript} role="log" aria-label="Hội thoại tư vấn">
      <p>{welcome}</p>
      {messages.map((message, index) => <Fragment key={index}>
        <div className={`ai-chat-message ${message.role}`}>
          <p>{message.content}</p>
          {message.sources?.length ? <ul aria-label="Nguồn tham khảo">{message.sources.map((source, index) => <li key={index}>
            {source.href ? <Link href={source.href}>{source.title}</Link> : <span>Tài liệu · {source.title}</span>}
          </li>)}</ul> : null}
          {message.recommendations?.length ? <div className="ai-chat-recommendations">
            <strong>Bài viết liên quan</strong>
            <ul aria-label="Bài viết liên quan">{message.recommendations.map(({ title, href }) => <li key={href}>
              <small>Cộng đồng</small>
              <Link href={href}>{title}</Link>
            </li>)}</ul>
          </div> : null}
        </div>
        {message.needsContact && contactLinks}
      </Fragment>)}
      {outgoingMessage && <div className="ai-chat-message user"><p>{outgoingMessage}</p></div>}
      {pending && <p className="dim" role="status">Đang trả lời…</p>}
      {error && <>
        <p className="dim" role="alert">{error}</p>
        {contactLinks}
      </>}
    </div>
    <form className="ai-chat-compose" onSubmit={send}>
      <label className="skip-visual" htmlFor="ai-chat-question">Câu hỏi tư vấn</label>
      <input id="ai-chat-question" value={input} onChange={(event) => setInput(event.target.value)} maxLength={1000} placeholder="Nhập câu hỏi của bạn…" />
      <button className="button" type="submit" aria-label="Gửi câu hỏi" disabled={!restored || pending || !input.trim()}><Send size={18} aria-hidden="true" /></button>
    </form>
    {children}
  </div>;
}
