"use client";
import { ProductImageDisplay } from "./product-packaging";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleCheck, History, Phone, Send, ThumbsUp, ThumbsDown } from "lucide-react";
import { useActionState, useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { requestConsultation } from "@/app/actions";
import { ConsultationLink } from "./consultation-dialog";
import { maskChatIdentifiers, type PublicChatContacts } from "@/lib/chat-privacy";
import type { ChatConsultationProduct, ChatPhone, ChatSource } from "@/lib/ai-config";
import { clearTabChat, readTabChat, saveTabChat, type ChatDisplayMessage } from "@/lib/chat-tab-storage";
import type { ChatHistoryDetail, ChatHistoryPage } from "@/lib/chat-history";
import { dateInVietnam } from "@/lib/catalog";
import { registrationPhonePattern } from "@/lib/community-registration";

type ConsultationDraft = {
  name?: string;
  phone?: string;
  thread?: string;
  edited?: boolean;
  submission: string;
  product?: ChatConsultationProduct;
  message: string;
};

function ChatConsultation({
  draft,
  onClose,
  onSent,
  onChange,
}: {
  draft: ConsultationDraft;
  onClose: () => void;
  onSent: () => void;
  onChange: (v: ConsultationDraft) => void;
}) {
  const [result, action, pending] = useActionState(requestConsultation, {});
  const { name = "", phone = "", message } = draft;

  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [result.success]);
  useEffect(() => {
    if (result.success) onSent();
  }, [result.success, onSent]);
  const back = (
    <button type="button" className="ai-chat-consult-back" onClick={onClose} disabled={pending}>
      <ArrowLeft size={16} aria-hidden="true" /> Quay lại chat
    </button>
  );
  if (result.success)
    return (
      <div className="ai-chat-consult ai-chat-consult-success">
        <div className="ai-chat-consult-heading" role="status">
          <span className="ai-chat-consult-icon">
            <CircleCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 ref={title} tabIndex={-1}>
              Đã nhận yêu cầu
            </h2>
            <small>Đội tư vấn sẽ gọi lại theo số bạn đã gửi.</small>
          </div>
        </div>
        {back}
      </div>
    );
  return (
    <form className="ai-chat-consult" action={action} aria-labelledby="ai-chat-consult-title">
      <div className="ai-chat-consult-heading">
        <span className="ai-chat-consult-icon">
          <Phone size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id="ai-chat-consult-title" ref={title} tabIndex={-1}>
            Để lại thông tin tư vấn
          </h2>
          <small>Đội tư vấn Organic Green sẽ gọi lại cho bạn.</small>
        </div>
      </div>
      <input type="hidden" name="from_chat" value="1" />
      <input type="hidden" name="chat_session_id" value={draft.thread || ""} />
      <input type="hidden" name="submission" value={draft.submission} />
      {draft.product && (
        <>
          <input type="hidden" name="product_slug" value={draft.product.slug} />
          <div className="ai-chat-consult-product">
            Sản phẩm quan tâm <strong>{draft.product.code}</strong>
          </div>
        </>
      )}
      <label className="trap" aria-hidden="true">
        Website công ty
        <input name="company_site" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="ai-chat-consult-fields">
        <label>
          Họ tên
          <input
            name="name"
            required
            autoComplete="name"
            placeholder="Nhập họ tên"
            maxLength={80}
            value={name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
        </label>
        <label>
          Số điện thoại
          <input
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            pattern={registrationPhonePattern}
            title="Nhập số điện thoại Việt Nam hợp lệ"
            placeholder="Nhập số điện thoại"
            maxLength={25}
            value={phone}
            onChange={(event) => onChange({ ...draft, phone: event.target.value })}
          />
        </label>
        <label>
          <span>
            Lời nhắn <small>(không bắt buộc)</small>
          </span>
          <textarea
            name="message"
            rows={6}
            placeholder="Ví dụ: Tư vấn thức ăn cho gà con"
            maxLength={1000}
            value={message}
            onChange={(event) => onChange({ ...draft, message: event.target.value, edited: true })}
          />
        </label>
      </div>
      {result.error && (
        <span className="ai-chat-consult-error" role="alert">
          {result.error}
        </span>
      )}
      <div className="ai-chat-consult-actions">
        <button type="submit" className="button ai-chat-consult-send" disabled={pending}>
          {pending ? "Đang gửi…" : "Gửi yêu cầu"} <ArrowRight size={17} aria-hidden="true" />
        </button>
        {back}
      </div>
    </form>
  );
}

async function fetchHistory<T>(values: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/chat/history?${new URLSearchParams(values)}`, { cache: "no-store", signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Chưa tải được lịch sử chat.");
  return payload as T;
}

function newSubmissionId() {
  if (typeof window !== "undefined" && typeof window.crypto?.randomUUID === "function")
    return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function AISupportChat({
  open,
  enabled = true,
  welcome,
  phones,
  zalo,
  messenger,
  publicContacts,
  onNavigate,
}: {
  open: boolean;
  enabled?: boolean;
  welcome: string;
  phones: ChatPhone[];
  zalo: string;
  messenger: string;
  publicContacts: PublicChatContacts;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const [messages, setMessages] = useState<ChatDisplayMessage[]>([]);
  const [readyPath, setReadyPath] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<ChatHistoryPage>({ sessions: [], hasMore: false });
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPending, setHistoryPending] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [before, setBefore] = useState<number | undefined>();
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [outgoingMessage, setOutgoingMessage] = useState("");
  const [error, setError] = useState("");
  const [consultation, setConsultation] = useState<ConsultationDraft | null>(null);
  const savedDraft = useRef<ConsultationDraft | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const markSubmitted = useCallback(() => {
    savedDraft.current = null;
    setSubmitted(true);
    try {
      sessionStorage.setItem("og-chat-sent-" + (session.current.threadId || "guest"), String(Date.now() + 86400000));
    } catch {
      /* Keep the current state if tab storage is blocked. */
    }
  }, []);
  function wasSubmitted(thread = "guest") {
    try {
      return Number(sessionStorage.getItem("og-chat-sent-" + thread)) > Date.now();
    } catch {
      return false;
    }
  }
  const consultationButton = useRef<HTMLButtonElement>(null);
  const restoreConsultationFocus = useRef(false);
  const busy = useRef(false);
  const transcript = useRef<HTMLDivElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  const account = useRef<string | null>(null);
  const prependHeight = useRef<number | null>(null);
  const activePath = useRef<string | null>(null);
  const session = useRef<{ threadId?: string; fresh?: boolean; conversation?: string; expires?: number }>({});
  const restored = readyPath === pathname;
  const latestReply = restored ? messages.at(-1) : undefined;
  const followUps =
    latestReply?.content.includes("đang nuôi con nào") || latestReply?.content.includes("đang nuôi con gì")
      ? ["Lợn", "Gà", "Vịt"]
      : latestReply?.content.includes("còn tập ăn hay đã cai sữa")
        ? ["Chưa cai sữa", "Đã cai sữa"]
        : [];

  useEffect(() => {
    if (!consultation && restored && restoreConsultationFocus.current) {
      restoreConsultationFocus.current = false;
      consultationButton.current?.focus({ preventScroll: true });
    }
  }, [consultation, restored]);

  useEffect(() => {
    if (!open) {
      setReadyPath(null);
      return;
    }
    if (busy.current && activePath.current === pathname) {
      setReadyPath(pathname);
      return;
    }
    if (busy.current) {
      activeRequest.current?.abort();
      busy.current = false;
      setPending(false);
      setOutgoingMessage("");
    }
    const controller = new AbortController();
    setReadyPath(null);
    setHistoryOpen(false);
    setHistoryError("");
    setHistoryPending(false);
    historyRequest.current?.abort();

    function useGuestTab() {
      let saved: ReturnType<typeof readTabChat>;
      try {
        saved = readTabChat(window.sessionStorage, Date.now(), publicContacts);
      } catch {
        /* Storage can be restricted. */
      }
      session.current = saved ? { conversation: saved.conversation, expires: saved.expires } : {};
      setSubmitted(Boolean(saved && wasSubmitted()));
      setMessages(saved?.messages ?? []);
      setBefore(undefined);
    }
    const opened = newSubmissionId();
    async function restore() {
      let identityLoaded = false;
      try {
        const result = await fetchHistory<ChatHistoryPage & { account?: string; signedIn: boolean }>(
          { opened },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        identityLoaded = true;
        const viewer = result.signedIn ? (result.account ?? null) : null;
        if (viewer !== account.current) {
          savedDraft.current = null;
          setSubmitted(false);
          account.current = viewer;
          session.current = {};
          setInput("");
          setError("");
          setConsultation(null);
        }
        setSignedIn(Boolean(viewer));
        setHistory(result);
        setHistoryPage(1);
        if (!viewer) {
          useGuestTab();
          return;
        }
        const id = session.current.fresh ? undefined : (session.current.threadId ?? result.sessions[0]?.id);
        const detail = id ? await fetchHistory<ChatHistoryDetail>({ id }, controller.signal) : undefined;
        if (controller.signal.aborted) return;
        session.current = detail ? { threadId: detail.session.id } : { fresh: session.current.fresh };
        setSubmitted(Boolean(id && wasSubmitted(id)));
        setMessages(detail?.messages ?? []);
        setBefore(detail?.before);
      } catch {
        if (controller.signal.aborted) return;
        if (identityLoaded && account.current) {
          setMessages([]);
          setBefore(undefined);
          setHistoryError("Chưa tải được lịch sử chat.");
        } else {
          if (account.current) {
            savedDraft.current = null;
            setInput("");
            setError("");
            setConsultation(null);
          }
          account.current = null;
          setSignedIn(false);
          setHistory({ sessions: [], hasMore: false });
          useGuestTab();
        }
      } finally {
        if (!controller.signal.aborted) setReadyPath(pathname);
      }
    }
    void restore();
    return () => {
      controller.abort();
      historyRequest.current?.abort();
    };
  }, [open, pathname]);

  useEffect(() => {
    return () => activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (open && transcript.current) {
      const priorHeight = prependHeight.current;
      if (priorHeight !== null) {
        transcript.current.scrollTop += transcript.current.scrollHeight - priorHeight;
        prependHeight.current = null;
      } else transcript.current.scrollTop = transcript.current.scrollHeight;
    }
  }, [messages, pending, outgoingMessage, error, open, consultation, historyOpen]);

  async function send(event?: FormEvent<HTMLFormElement>, suggestion?: string) {
    event?.preventDefault();
    const content = suggestion ?? input.trim();
    if (!enabled || !content || !restored || busy.current || historyRequest.current) return;
    busy.current = true;
    activePath.current = pathname;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(true);
    setOutgoingMessage(content);
    setInput("");
    setError("");
    try {
      const expired = !signedIn && Boolean(session.current.expires && session.current.expires <= Date.now());
      if (expired) resetConversation();
      const previous = expired ? [] : messages;
      const history = [...(signedIn ? [] : previous.slice(-10)), { role: "user" as const, content }];
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          submitted: submitted && !expired,
          conversation: session.current.conversation,
          threadId: session.current.threadId,
          messages: history.map(({ role, content: text, proof }) => ({ role, content: text, proof })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        answer?: string;
        summary?: string;
        eventId?: string;
        sources?: ChatSource[];
        error?: string;
        needsContact?: boolean;
        proof?: string;
        conversation?: string;
        contextReset?: boolean;
        threadId?: string;
        historyUnavailable?: boolean;
        consultationProduct?: ChatConsultationProduct;
      };
      if (!response.ok || !data.answer) throw new Error(data.error || "Chưa nhận được phản hồi.");
      if (controller.signal.aborted) return;
      const reply: ChatDisplayMessage = {
        role: "assistant",
        content: data.answer,
        sources: data.sources,
        summary: data.summary,
        eventId: data.eventId,
        needsContact: data.needsContact,
        proof: data.proof,
        consultationProduct: data.consultationProduct,
      };
      const next = [...(data.contextReset ? [] : previous), { role: "user" as const, content }, reply];
      setMessages(signedIn || data.threadId ? next : next.slice(-24));
      if (data.threadId) {
        session.current = { threadId: data.threadId };
        setSignedIn(true);
        setHistoryError("");
      } else if (data.historyUnavailable) {
        setHistoryError("Chưa lưu được lượt chat vừa rồi.");
      } else if (!signedIn && data.conversation) {
        session.current = {
          conversation: data.conversation,
          expires: data.contextReset ? undefined : session.current.expires,
        };
        try {
          session.current.expires = saveTabChat(
            window.sessionStorage,
            next,
            data.conversation,
            session.current.expires,
            Date.now(),
            publicContacts,
          );
        } catch {
          /* The current tab can keep chatting in memory. */
        }
      }
      setOutgoingMessage("");
    } catch (failure) {
      if (controller.signal.aborted) return;
      setInput((current) => (current.trim() ? current : content));
      setError(
        failure instanceof Error && failure.message !== "Failed to fetch"
          ? failure.message
          : "Chat đang gián đoạn. Bạn có thể gửi yêu cầu tư vấn.",
      );
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        busy.current = false;
      }
      if (!controller.signal.aborted) {
        setPending(false);
        setOutgoingMessage("");
      }
    }
  }

  function resetConversation() {
    savedDraft.current = null;
    setSubmitted(false);
    try {
      sessionStorage.removeItem("og-chat-sent-guest");
    } catch {}
    session.current = signedIn ? { fresh: true } : {};
    setMessages([]);
    setBefore(undefined);
    try {
      clearTabChat(window.sessionStorage);
    } catch {
      /* Ignore restricted storage. */
    }
  }

  async function runHistory(load: (signal: AbortSignal) => Promise<void>) {
    if (historyRequest.current || busy.current) return;
    const controller = new AbortController();
    historyRequest.current = controller;
    setHistoryPending(true);
    setHistoryError("");
    try {
      await load(controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted)
        setHistoryError(failure instanceof Error ? failure.message : "Chưa tải được lịch sử chat.");
    } finally {
      if (historyRequest.current === controller) {
        historyRequest.current = null;
        if (!controller.signal.aborted) setHistoryPending(false);
      }
    }
  }

  function openHistory(nextPage = 1) {
    setHistoryOpen(true);
    void runHistory(async (signal) => {
      const result = await fetchHistory<ChatHistoryPage>({ page: String(nextPage) }, signal);
      if (!signal.aborted) {
        setHistory(result);
        setHistoryPage(nextPage);
      }
    });
  }

  function selectThread(id: string) {
    void runHistory(async (signal) => {
      const detail = await fetchHistory<ChatHistoryDetail>({ id }, signal);
      if (signal.aborted) return;
      session.current = { threadId: detail.session.id };
      savedDraft.current = null;
      setSubmitted(wasSubmitted(id));
      setMessages(detail.messages);
      setBefore(detail.before);
      setInput("");
      setError("");
      setHistoryOpen(false);
    });
  }

  function loadOlder() {
    const id = session.current.threadId;
    if (!id || !before) return;
    void runHistory(async (signal) => {
      const detail = await fetchHistory<ChatHistoryDetail>({ id, before: String(before) }, signal);
      if (signal.aborted) return;
      prependHeight.current = transcript.current?.scrollHeight ?? null;
      setMessages((current) => [...detail.messages, ...current]);
      setBefore(detail.before);
    });
  }

  function openConsultation() {
    const prior = savedDraft.current;
    const question = messages.findLast((m) => m.role === "user")?.content || "";
    const note = latestReply?.summary || maskChatIdentifiers(question).slice(0, 900);
    setConsultation({
      ...prior,
      submission: prior?.submission ?? newSubmissionId(),
      thread: session.current.threadId,
      product: latestReply?.consultationProduct,
      message: prior?.edited ? prior.message : note,
    });
  }

  const contactLinks =
    phones.length > 0 || zalo || messenger ? (
      <details className="ai-chat-other-contacts">
        <summary>Cách liên hệ khác</summary>
        <div className="ai-chat-contact-links" role="group" aria-label="Liên hệ tư vấn">
          {phones.length > 0 && (
            <div className="ai-chat-contact-phones">
              <Phone size={15} aria-hidden="true" />
              {phones.map(({ number, href }, index) => (
                <a key={`${href}-${index}`} href={href} aria-label={`Gọi ${number}`}>
                  {number}
                </a>
              ))}
            </div>
          )}
          {zalo && (
            <a href={zalo} target="_blank" rel="noopener noreferrer">
              Nhắn Zalo
            </a>
          )}
          {messenger && (
            <a href={messenger} target="_blank" rel="noopener noreferrer">
              Nhắn Messenger
            </a>
          )}
        </div>
      </details>
    ) : null;

  if (restored && consultation)
    return (
      <div className="ai-chat ai-chat-consult-view">
        <ChatConsultation
          draft={consultation}
          onChange={(v) => {
            savedDraft.current = v;
            setConsultation(v);
          }}
          onSent={markSubmitted}
          onClose={() => {
            restoreConsultationFocus.current = true;
            setConsultation(null);
          }}
        />
      </div>
    );

  return (
    <div className="ai-chat">
      <div className="ai-chat-controls">
        {restored && signedIn && (
          <button
            className="ai-chat-restart"
            type="button"
            aria-expanded={historyOpen}
            disabled={pending || historyPending}
            onClick={() => (historyOpen ? setHistoryOpen(false) : openHistory())}
          >
            <History size={14} aria-hidden="true" /> {historyOpen ? "Quay lại chat" : "Lịch sử"}
          </button>
        )}
        {restored && messages.length > 0 && !historyOpen && (
          <button
            className="ai-chat-restart"
            type="button"
            disabled={pending || historyPending}
            onClick={() => {
              resetConversation();
              setInput("");
              setError("");
            }}
          >
            Bắt đầu lại
          </button>
        )}
      </div>
      {restored && signedIn && historyOpen ? (
        <div className="ai-chat-history" aria-label="Lịch sử chat của bạn">
          <p className="dim">Quản trị viên có thể xem nội dung gốc. Thông tin liên hệ được che trong bản bạn mở lại.</p>
          {historyPending && (
            <p className="dim" role="status">
              Đang tải…
            </p>
          )}
          {historyError && (
            <p className="dim" role="alert">
              {historyError}
            </p>
          )}
          {!historyPending && !history.sessions.length && <p>Chưa có cuộc chat đã lưu.</p>}
          <ul>
            {history.sessions.map((item) => (
              <li key={item.id}>
                <button type="button" disabled={historyPending} onClick={() => selectThread(item.id)}>
                  <strong>{item.title}</strong>
                  <small>{dateInVietnam(item.updated_at)}</small>
                </button>
              </li>
            ))}
          </ul>
          {(historyPage > 1 || history.hasMore) && (
            <div className="ai-chat-history-pager">
              {historyPage > 1 && (
                <button type="button" disabled={historyPending} onClick={() => openHistory(historyPage - 1)}>
                  Trang trước
                </button>
              )}
              {history.hasMore && (
                <button type="button" disabled={historyPending} onClick={() => openHistory(historyPage + 1)}>
                  Trang sau
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="ai-chat-transcript" ref={transcript} role="log" aria-label="Hội thoại tư vấn">
            <p>{welcome}</p>
            {restored && !messages.length && !pending && !input && (
              <div className="chat-shortcuts">
                {["Tìm sản phẩm", "Nhận báo giá", "Đăng ký đại lý", "Gặp tư vấn viên"].map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() =>
                      i === 3
                        ? openConsultation()
                        : void send(
                            undefined,
                            ["Danh mục thức ăn", "Cho mình xin báo giá", "Tôi muốn đăng ký đại lý"][i],
                          )
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {restored && before !== undefined && (
              <button
                className="ai-chat-restart"
                type="button"
                disabled={pending || historyPending}
                onClick={loadOlder}
              >
                {historyPending ? "Đang tải…" : "Xem tin nhắn cũ"}
              </button>
            )}
            {restored &&
              messages.map((message, index) => (
                <div key={index} className={`ai-chat-message ${message.role}`}>
                  <p>
                    {message.sources?.some((s) => s.product)
                      ? message.content
                          .replace(/^• .*\n?/gm, "")
                          .replace(/\n{3,}/g, "\n\n")
                          .trim()
                      : message.content}
                  </p>
                  {message.sources?.length ? (
                    <ul aria-label="Nguồn tham khảo">
                      {message.sources.map((source, sourceIndex) => (
                        <li key={sourceIndex}>
                          {source.product && source.href ? (
                            <Link className="chat-product" href={source.href} onClick={onNavigate}>
                              {source.product.image && (
                                <span className="chat-product-art">
                                  <ProductImageDisplay
                                    image={source.product.image}
                                    code={source.product.code}
                                    thumbnail
                                    lazy
                                  />
                                </span>
                              )}
                              <span>
                                <strong>{source.product.code}</strong>
                                <small>{source.product.stage}</small>
                              </span>
                              <ArrowRight size={16} />
                            </Link>
                          ) : source.href && /mở form|gửi yêu cầu tư vấn/i.test(source.title) ? (
                            <ConsultationLink href={source.href}>{source.title}</ConsultationLink>
                          ) : source.href && /^https:\/\//i.test(source.href) ? (
                            <a href={source.href} target="_blank" rel="noopener noreferrer">
                              {source.title}
                            </a>
                          ) : source.href && /^(?:tel|mailto):/i.test(source.href) ? (
                            <a href={source.href}>{source.title}</a>
                          ) : source.href ? (
                            <Link href={source.href} onClick={onNavigate}>
                              {source.title}
                            </Link>
                          ) : (
                            <span>Tài liệu · {source.title}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {message.eventId && <ChatRating key={message.eventId} id={message.eventId} />}
                </div>
              ))}
            {!pending && !input && followUps.length > 0 && (
              <div className="chat-shortcuts">
                {followUps.map((label) => (
                  <button type="button" key={label} onClick={() => void send(undefined, label)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {restored && outgoingMessage && (
              <div className="ai-chat-message user">
                <p>{outgoingMessage}</p>
              </div>
            )}
            {restored && pending && (
              <p className="dim" role="status">
                Đang trả lời…
              </p>
            )}
            {restored && historyError && (
              <p className="dim" role="status">
                {historyError}
              </p>
            )}
            {restored && error && (
              <p className="dim" role="alert">
                {error}
              </p>
            )}
            {restored && (error || (!pending && latestReply?.needsContact)) && contactLinks}
          </div>
          {enabled && (
            <form className="ai-chat-compose" onSubmit={send}>
              <label className="skip-visual" htmlFor="ai-chat-question">
                Câu hỏi tư vấn
              </label>
              <input
                id="ai-chat-question"
                value={restored ? input : ""}
                disabled={!restored}
                onChange={(event) => setInput(event.target.value)}
                maxLength={1000}
                placeholder="Nhập câu hỏi của bạn…"
              />
              <button
                className="button"
                type="submit"
                aria-label="Gửi câu hỏi"
                disabled={!restored || pending || historyPending || !input.trim()}
              >
                <Send size={18} aria-hidden="true" />
              </button>
            </form>
          )}
          <div className="floating-chat-links">
            <button
              ref={consultationButton}
              className="button ai-chat-consult-cta"
              type="button"
              disabled={!restored}
              onClick={openConsultation}
            >
              <Phone size={15} aria-hidden="true" /> {submitted ? "Gửi yêu cầu khác" : "Để lại thông tin"}
            </button>
            <Link className="button outline" href="/san-pham" onClick={onNavigate}>
              Xem sản phẩm
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

function ChatRating({ id }: { id: string }) {
  const [vote, setVote] = useState<boolean | undefined>(() => {
    try {
      const v = sessionStorage.getItem("og-rating-" + id);
      return v === null ? undefined : v === "true";
    } catch {
      return undefined;
    }
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function rate(rating: boolean) {
    setBusy(true);
    try {
      const response = await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rating }),
      });
      setFailed(!response.ok);
      if (response.ok) {
        setVote(rating);
        try {
          sessionStorage.setItem("og-rating-" + id, String(rating));
        } catch {}
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="chat-rating">
      {[true, false].map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-label={value ? "Hữu ích" : "Chưa hữu ích"}
          aria-pressed={vote === value}
          disabled={busy}
          onClick={() => rate(value)}
        >
          {value ? <ThumbsUp size={15} /> : <ThumbsDown size={15} />}
        </button>
      ))}
      <small role="status">{failed ? "Chưa lưu được đánh giá." : vote !== undefined ? "Cảm ơn bạn!" : ""}</small>
    </div>
  );
}
