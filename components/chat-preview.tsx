"use client";
import { useState } from "react";
import type { ChatSource } from "@/lib/ai-config";
type Turn = {
  question: string;
  answer: string;
  proof: string;
  conversation: string;
  via: string;
  sources: ChatSource[];
};
export function ChatPreview() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function ask() {
    if (!q.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const messages = turns.slice(-5).flatMap((t) => [
        { role: "user", content: t.question },
        { role: "assistant", content: t.answer, proof: t.proof },
      ]);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preview: true,
          conversation: turns.at(-1)?.conversation,
          messages: [...messages, { role: "user", content: q.trim() }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      setTurns([...turns, { ...data, question: q.trim() }]);
      setQ("");
    } catch {
      setError("Chưa kết nối được. Thử lại sau.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="detail-panel admin-panel">
      <h2>Thử Chatbox</h2>
      <p className="dim">
        Câu thử được tách khỏi lịch sử và thống kê khách hàng. Lượt gọi model vẫn tính vào hạn mức AI.
      </p>
      <div aria-live="polite">
        {turns.map((t, i) => (
          <article className="faq-row" key={i}>
            <div>
              <strong>{t.question}</strong>
              <p>{t.answer}</p>
              <small>{[t.via, ...t.sources.map((s) => s.title)].join(" · ")}</small>
            </div>
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <label className="field">
          Nhập vai khách hàng
          <input value={q} maxLength={1000} onChange={(e) => setQ(e.target.value)} disabled={busy} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="filters">
          <button className="button" disabled={busy || !q.trim()}>
            {busy ? "Đang trả lời…" : "Gửi thử"}
          </button>
          <button
            className="button outline"
            type="button"
            disabled={busy}
            onClick={() => {
              setTurns([]);
              setError("");
              setQ("");
            }}
          >
            Bắt đầu lại
          </button>
        </div>
      </form>
    </section>
  );
}
