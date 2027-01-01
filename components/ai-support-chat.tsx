"use client";
import { ProductImageDisplay } from "./product-packaging";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleCheck, History, Phone, Send, ThumbsUp, ThumbsDown } from "lucide-react";
import { Fragment, useActionState, useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { requestConsultation } from "@/app/actions";
import type { PageHelp } from "@/lib/chat-prompt";
import { chatActions, isChatActionSource } from "@/lib/chat-actions";
import { maskChatIdentifiers, type PublicChatContacts } from "@/lib/chat-privacy";
import type { ChatConsultationProduct, ChatPhone, ChatSource } from "@/lib/ai-config";
import { clearTabChat, readTabChat, saveTabChat, type ChatDisplayMessage } from "@/lib/chat-tab-storage";
import type { ChatHistoryDetail, ChatHistoryPage } from "@/lib/chat-history";
import { dateInVietnam } from "@/lib/catalog";
import { registrationPhonePattern } from "@/lib/community-registration";

type ConsultationDraft = {
  area?: string;
  visit?: string;
  name?: string;
  phone?: string;
  thread?: string;
  edited?: boolean;
  submission: string;
  product?: ChatConsultationProduct;
  choices?: ChatConsultationProduct[];
  initialCode?: string;
  initialSummary?: string;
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
  const [openDetails, setOpenDetails] = useState(Boolean(draft.area || draft.name));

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
            Nhờ gọi lại
          </h2>
          <small>Chỉ cần số điện thoại để đội tư vấn gọi lại.</small>
        </div>
      </div>
      <input type="hidden" name="visit" value={draft.visit ?? ""} />
      <input type="hidden" name="from_chat" value="1" />
      <input type="hidden" name="chat_session_id" value={draft.thread || ""} />
      <input type="hidden" name="submission" value={draft.submission} />
      {!!draft.choices?.length && (
        <label className="ai-chat-consult-product">
          Sản phẩm quan tâm
          <select
            name="product_slug"
            value={draft.product?.slug ?? ""}
            onChange={(event) => {
              const product = draft.choices?.find((item) => item.slug === event.target.value);
              const base =
                !draft.edited && draft.initialCode === product?.code ? (draft.initialSummary ?? message) : message;
              const other = base
                .split("\n")
                .filter(
                  (line) =>
                    !line.startsWith("Sản phẩm:") &&
                    (draft.edited || draft.initialCode === product?.code || line.startsWith("Nhu cầu:")),
                )
                .join("\n")
                .trim();
              onChange({
                ...draft,
                product,
                message: [other, product && "Sản phẩm: " + product.code].filter(Boolean).join("\n").slice(0, 880),
              });
            }}
          >
            <option value="">Chưa chọn mã</option>
            {draft.choices.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.code}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="trap" aria-hidden="true">
        Website công ty
        <input name="company_site" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="ai-chat-consult-fields">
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
        <details className="chat-extra" open={openDetails} onToggle={(e) => setOpenDetails(e.currentTarget.open)}>
          <summary>{openDetails ? "Họ tên và khu vực" : "Thêm họ tên, khu vực (tùy chọn)"}</summary>
          <label>
            Họ tên (tùy chọn)
            <input
              name="name"
              autoComplete="name"
              placeholder="Nhập họ tên"
              maxLength={80}
              value={name}
              onChange={(event) => onChange({ ...draft, name: event.target.value })}
            />
          </label>
          <label>
            Khu vực (tùy chọn)
            <input
              name="area"
              value={draft.area ?? ""}
              onChange={(e) => onChange({ ...draft, area: e.target.value })}
              maxLength={100}
              placeholder="Tỉnh, thành phố"
            />
          </label>
        </details>
        <label>
          <span>
            Lời nhắn <small>(không bắt buộc)</small>
          </span>
          <textarea
            name="message"
            rows={3}
            placeholder="Ví dụ: Tư vấn thức ăn cho gà con"
            maxLength={880}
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
  const response = await fetch(`/api/chat/history?${new URLSearchParams(values)}`, {
    cache: "no-store",
    signal,
  });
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
  viewed,
  help,
  onHelpDone,
  enabled = true,
  welcome,
  phones,
  zalo,
  messenger,
  publicContacts,
  onNavigate,
}: {
  open: boolean;
  viewed?: ChatConsultationProduct;
  help?: PageHelp;
  onHelpDone?: () => void;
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
      sessionStorage.setItem("og-chat-hints-muted", "1");
    } catch {}
    try {
      sessionStorage.setItem(
        "og-chat-sent-" + (session.current.threadId || "guest"),
        String(Date.now() + 86400000),
      );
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
  const actions = chatActions(latestReply, submitted);
  const quiet = submitted || latestReply?.actions?.some((a) => a.type === "QUIET");
  const showContact = !pending && (actions.consult || actions.contact);
  const inline = showContact || (!pending && actions.products);
  const visit = useRef("");
  const reading = useRef(false);
  const [more, setMore] = useState(false);
  const [dismissed, setDismissed] = useState("");
  const [finding, setFinding] = useState(false);
  const pageProduct =
    viewed && pathname === "/san-pham/" + viewed.slug && dismissed !== pathname ? viewed : undefined;
  useEffect(() => {
    setDismissed("");
    setFinding(false);
  }, [pathname]);
  function record(kind: string, slug?: string, intent?: string) {
    if (!visit.current) return;
    void fetch("/api/chat/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({ visit: visit.current, kind, slug, intent, id: newSubmissionId() }),
    }).catch(() => {});
  }

  useEffect(() => {
    if (!consultation && restored && restoreConsultationFocus.current) {
      restoreConsultationFocus.current = false;
      (
        consultationButton.current ??
        transcript.current?.querySelector<HTMLButtonElement>(".ai-chat-message:last-child button")
      )?.focus({ preventScroll: true });
    }
  }, [consultation, restored]);

  useEffect(() => {
    if (!open) {
      visit.current = "";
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
    const opened = visit.current || newSubmissionId();
    visit.current = opened;
    reading.current = false;
    setMore(false);
    setFinding(false);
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
      } else {
        const log = transcript.current;
        if (reading.current && !outgoingMessage) {
          setMore(log.scrollHeight - log.clientHeight - log.scrollTop > 26);
          return;
        }
        log.scrollTop = log.scrollHeight;
        const last = log.querySelector<HTMLElement>(".ai-chat-message.assistant:last-child");
        if (last && last.offsetHeight > log.clientHeight) {
          log.scrollTop += last.getBoundingClientRect().top - log.getBoundingClientRect().top;
          setMore(true);
        } else setMore(false);
      }
    }
  }, [messages, pending, outgoingMessage, error, open, consultation, historyOpen, restored, help?.question]);

  async function send(event?: FormEvent<HTMLFormElement>, suggestion?: string) {
    event?.preventDefault();
    const content = suggestion ?? input.trim();
    if (!enabled || !content || !restored || busy.current || historyRequest.current) return;
    reading.current = false;
    setMore(false);
    setFinding(false);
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
          invitation: help?.question,
          pageProductSlug: pageProduct?.slug,
          visit: visit.current || undefined,
          submitted: submitted && !expired,
          conversation: session.current.conversation,
          threadId: session.current.threadId,
          messages: history.map(({ role, content: text, proof }) => ({ role, content: text, proof })),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        actions?: ChatDisplayMessage["actions"];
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
      if (data.actions?.some((a) => a.type === "QUIET")) {
        try {
          sessionStorage.setItem("og-chat-hints-muted", "1");
        } catch {}
      }
      const reply: ChatDisplayMessage = {
        role: "assistant",
        content: data.answer,
        invitation: help?.question,
        actions: data.actions,
        sources: data.sources,
        summary: data.summary,
        eventId: data.eventId,
        needsContact: data.needsContact,
        proof: data.proof,
        consultationProduct: data.consultationProduct,
      };
      const next = [...(data.contextReset ? [] : previous), { role: "user" as const, content }, reply];
      onHelpDone?.();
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
    onHelpDone?.();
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
      onHelpDone?.();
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

  function openConsultation(reply = latestReply, product = reply?.consultationProduct) {
    record(
      "form",
      product?.slug,
      reply?.summary?.includes("Nhu cầu: Báo giá")
        ? "price"
        : reply?.summary?.includes("Nhu cầu: Đăng ký đại lý")
          ? "dealer"
          : undefined,
    );
    reading.current = false;
    const prior = savedDraft.current;
    const question = reply ? (messages[messages.indexOf(reply) - 1]?.content ?? "") : "";
    const note = product
      ? [
          reply?.summary?.replace(/^Sản phẩm:.*$/gm, "").trim() || maskChatIdentifiers(question).slice(0, 500),
          "Sản phẩm: " + product.code,
        ]
          .filter(Boolean)
          .join("\n")
      : reply?.summary || maskChatIdentifiers(question).slice(0, 900);
    const choices = new Map<string, ChatConsultationProduct>();
    for (const item of [product, pageProduct]) if (item) choices.set(item.slug, item);
    for (const turn of messages.slice(-10).reverse()) {
      for (const source of turn.sources ?? []) {
        if (source.product && source.href?.startsWith("/san-pham/")) {
          const slug = source.href.slice("/san-pham/".length);
          choices.set(slug, { slug, code: source.product.code });
        }
      }
    }
    setConsultation({
      ...prior,
      choices: [...choices.values()],
      initialCode: product?.code,
      initialSummary: note.replace(/^Khu vực:.*$/gm, "").trim(),
      submission: prior?.submission ?? newSubmissionId(),
      thread: session.current.threadId,
      visit: visit.current,
      area: prior?.area ?? reply?.summary?.match(/^Khu vực: (.*)$/m)?.[1],
      product,
      edited: !!prior?.edited && prior.product?.slug === product?.slug,
      message:
        prior?.edited && prior.product?.slug === product?.slug
          ? prior.message
          : note
              .replace(/^Khu vực:.*$/gm, "")
              .replace(/\n{2,}/g, "\n")
              .trim()
              .slice(0, 880),
    });
  }

  const contactLinks = (
    <div className="chat-actions" role="group" aria-label="Liên hệ tư vấn">
      {(actions.consult || error) && !quiet && (
        <button
          type="button"
          className="chat-primary"
          onClick={() => openConsultation(latestReply, latestReply?.consultationProduct ?? pageProduct)}
        >
          Nhờ gọi lại
        </button>
      )}
      {phones.map(({ number, href }) => (
        <a key={href} href={href} onClick={() => record("phone")}>
          <Phone size={18} aria-hidden /> Gọi ngay {number}
        </a>
      ))}
      {(actions.contact || error) && (zalo || messenger) && (
        <div className="chat-action-row">
          {zalo && (
            <a href={zalo} onClick={() => record("zalo")} target="_blank" rel="noopener noreferrer">
              Nhắn Zalo
            </a>
          )}
          {messenger && (
            <a href={messenger} onClick={() => record("messenger")} target="_blank" rel="noopener noreferrer">
              Messenger
            </a>
          )}
        </div>
      )}
    </div>
  );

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
          <p className="dim">
            Quản trị viên có thể xem nội dung gốc. Thông tin liên hệ được che trong bản bạn mở lại.
          </p>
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
          {pageProduct && (
            <div className="chat-viewing">
              <span>
                Đang xem <strong>{pageProduct.code}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setDismissed(pathname);
                  onHelpDone?.();
                }}
                aria-label="Bỏ sản phẩm đang xem"
              >
                ×
              </button>
            </div>
          )}
          <div
            className="ai-chat-transcript"
            ref={transcript}
            role="log"
            aria-label="Hội thoại tư vấn"
            onScroll={(e) => {
              const log = e.currentTarget;
              reading.current = log.scrollHeight - log.scrollTop - log.clientHeight > 26;
              if (!reading.current) setMore(false);
            }}
          >
            {!help && !messages[1]?.invitation && (
              <p>{pageProduct && !messages.length ? "Bạn muốn biết gì về " + pageProduct.code + "?" : welcome}</p>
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
                <Fragment key={index}>
                  {message.role === "user" && messages[index + 1]?.invitation && (
                    <p className="chat-page-question">{messages[index + 1].invitation}</p>
                  )}
                  <div className={`ai-chat-message ${message.role}`}>
                    <p>
                      {message.sources?.some((s) => s.product)
                        ? message.content
                            .replace(/^• .*\n?/gm, "")
                            .replace(/\n{3,}/g, "\n\n")
                            .trim()
                        : message.role === "assistant"
                          ? message.content
                              .replace(
                                "Bạn có thể bấm Để lại thông tin để đội tư vấn gọi lại.",
                                "Bạn muốn đội tư vấn gọi lại để báo chi tiết không?",
                              )
                              .replace(/Để lại thông tin/gi, "Nhờ gọi lại")
                          : message.content}
                    </p>
                    {message === latestReply && showContact && !error && contactLinks}
                    {message !== latestReply && !quiet && chatActions(message, submitted).consult && (
                      <div className="chat-actions">
                        <button type="button" disabled={pending} onClick={() => openConsultation(message)}>
                          Nhờ gọi lại
                        </button>
                      </div>
                    )}
                    {message === latestReply && !pending && !input && !error && actions.options.length > 0 && (
                      <div className="chat-actions">
                        <div className="chat-action-row">
                          {actions.options.map((label) => (
                            <button type="button" key={label} onClick={() => void send(undefined, label)}>
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {message.sources?.length ? (
                      <ul aria-label="Nguồn tham khảo">
                        {message.sources
                          .filter(
                            (source) =>
                              !(
                                (message === latestReply && showContact && isChatActionSource(source)) ||
                                /mở form|gửi yêu cầu tư vấn/i.test(source.title)
                              ),
                          )
                          .map((source, sourceIndex) => (
                            <li key={sourceIndex}>
                              {source.product && source.href ? (
                                <div className="chat-item">
                                  <div className="chat-product">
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
                                      {source.product.reason && (
                                        <small className="chat-reason">{source.product.reason}</small>
                                      )}
                                    </span>
                                  </div>
                                  <div className="chat-actions chat-action-row">
                                    <Link
                                      href={source.href}
                                      onClick={() => {
                                        record("view", source.href?.slice("/san-pham/".length));
                                        onNavigate?.();
                                      }}
                                    >
                                      Xem sản phẩm
                                    </Link>
                                    {!quiet && (
                                      <button
                                        type="button"
                                        className="chat-primary"
                                        disabled={pending}
                                        aria-label={"Nhận tư vấn " + source.product.code}
                                        onClick={() =>
                                          openConsultation(message, {
                                            code: source.product!.code,
                                            slug: source.href!.slice("/san-pham/".length),
                                          })
                                        }
                                      >
                                        Nhận tư vấn
                                      </button>
                                    )}
                                  </div>
                                </div>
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
                </Fragment>
              ))}

            {help && <p className="chat-page-question">{help.question}</p>}
            {restored && (!messages.length || help || finding) && !pending && !input && !error && (
              <>
                <div className="chat-shortcuts">
                  {finding || help?.kind === "choose" ? (
                    <>
                      {["Lợn", "Gà", "Vịt"].map((animal) => (
                        <button type="button" key={animal} onClick={() => void send(undefined, animal)}>
                          {animal}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setFinding(false);
                          onHelpDone?.();
                        }}
                      >
                        Quay lại
                      </button>
                    </>
                  ) : help?.kind === "animal" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void send(undefined, "Có thức ăn nào cho " + help.animal + "?")}
                      >
                        Xem các loại cám
                      </button>
                      <button
                        type="button"
                        onClick={() => void send(undefined, "Chọn thức ăn cho " + help.animal)}
                      >
                        Theo giai đoạn
                      </button>
                      <button type="button" onClick={() => setFinding(true)}>
                        Chọn con khác
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openConsultation({
                            role: "assistant",
                            content: "",
                            summary: "Tư vấn thức ăn cho " + help.animal,
                          })
                        }
                      >
                        Nhờ gọi lại
                      </button>
                    </>
                  ) : help?.kind === "install" ? (
                    <>
                      {["Android", "iPhone"].map((os) => (
                        <button
                          key={os}
                          type="button"
                          onClick={() => void send(undefined, "Cách cài ứng dụng trên " + os + "?")}
                        >
                          {os}
                        </button>
                      ))}
                    </>
                  ) : help?.kind === "community" ? (
                    <>
                      <button type="button" onClick={() => setFinding(true)}>
                        Tìm thức ăn
                      </button>
                      {!signedIn && (
                        <Link href="/cong-dong/dang-ky" onClick={onNavigate}>
                          Đăng ký Cộng đồng
                        </Link>
                      )}
                      <button type="button" onClick={() => void send(undefined, "Liên hệ đội tư vấn")}>
                        Liên hệ tư vấn
                      </button>
                    </>
                  ) : help?.kind === "contact" ? (
                    <>
                      {phones.map(({ number, href }) => (
                        <a key={href} href={href} onClick={() => record("phone")}>
                          Gọi {number}
                        </a>
                      ))}
                      {zalo && (
                        <a href={zalo} onClick={() => record("zalo")} target="_blank" rel="noopener noreferrer">
                          Nhắn Zalo
                        </a>
                      )}
                      {messenger && (
                        <a
                          href={messenger}
                          onClick={() => record("messenger")}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Messenger
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          openConsultation({
                            role: "assistant",
                            content: "",
                            summary: help.topic ?? "Nhờ đội tư vấn gọi lại",
                          })
                        }
                      >
                        Nhờ gọi lại
                      </button>
                    </>
                  ) : pageProduct ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void send(undefined, pageProduct.code + " dùng cho con gì?")}
                      >
                        Hỏi về {pageProduct.code}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openConsultation(
                            { role: "assistant", content: "", summary: "Nhu cầu: Báo giá" },
                            pageProduct,
                          )
                        }
                      >
                        Nhận báo giá
                      </button>
                      <button type="button" onClick={() => void send(undefined, "So sánh " + pageProduct.code)}>
                        So sánh
                      </button>
                      <button
                        type="button"
                        onClick={() => openConsultation({ role: "assistant", content: "" }, pageProduct)}
                      >
                        Nhờ gọi lại
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => setFinding(true)}>
                        Tìm thức ăn
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openConsultation({ role: "assistant", content: "", summary: "Nhu cầu: Báo giá" })
                        }
                      >
                        Nhận báo giá
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openConsultation({ role: "assistant", content: "", summary: "Nhu cầu: Đăng ký đại lý" })
                        }
                      >
                        Đăng ký đại lý
                      </button>
                      <button type="button" onClick={() => openConsultation()}>
                        Nhờ gọi lại
                      </button>
                    </>
                  )}
                </div>
              </>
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
            {restored && error && contactLinks}
          </div>
          {more && (
            <button
              type="button"
              className="chat-scroll-more"
              onClick={() => {
                const log = transcript.current;
                if (log) log.scrollBy({ top: Math.max(80, log.clientHeight - 30), behavior: "smooth" });
              }}
            >
              Xem tiếp ↓
            </button>
          )}
          {enabled && (
            <form className="ai-chat-compose" onSubmit={send}>
              <label className="skip-visual" htmlFor="ai-chat-question">
                Câu hỏi tư vấn
              </label>
              <input
                id="ai-chat-question"
                value={restored ? input : ""}
                disabled={!restored}
                onChange={(event) => {
                  setInput(event.target.value);
                }}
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
          {messages.length > 0 && !help && !quiet && !inline && !error && (
            <div className="floating-chat-links">
              <button
                ref={consultationButton}
                className="button ai-chat-consult-cta"
                type="button"
                disabled={!restored}
                onClick={() => openConsultation(latestReply, latestReply?.consultationProduct ?? pageProduct)}
              >
                <Phone size={15} aria-hidden="true" /> Nhờ gọi lại
              </button>
              <Link className="button outline" href="/san-pham" onClick={onNavigate}>
                Xem sản phẩm
              </Link>
            </div>
          )}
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
