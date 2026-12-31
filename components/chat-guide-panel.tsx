"use client";

import { useEffect, useRef, useState } from "react";
import { importFAQ, saveGuide } from "@/app/chat-guide-actions";
import { useAdminUnsavedChanges } from "./admin-navigation";
import {
  mergeFAQ,
  faqGroups,
  defaultGuide,
  guideChoices,
  keyOf,
  validateGuide,
  type FAQ,
  type ChatGuide,
} from "@/lib/chat-guide";

const empty: FAQ = { question: "", answer: "", aliases: "", enabled: true };
const selects = { voice: "Xưng hô", tone: "Phong cách", length: "Độ dài trả lời", invite: "Mời tư vấn" };

export function ChatGuidePanel({
  initial,
  revision,
  settingsOnly = false,
}: {
  settingsOnly?: boolean;
  initial?: ChatGuide | null;
  revision: number;
}) {
  const [guide, setGuide] = useState(initial ?? defaultGuide);
  const [version, setVersion] = useState(revision);
  const [draft, setDraft] = useState(empty);
  const [editing, setEditing] = useState(-1);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<FAQ[]>([]);
  const [saved, setSaved] = useState(guide);
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [replace, setReplace] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(guide.items[editing] ?? empty);
  const confirmDiscard = () => !dirty || confirm("Bỏ nội dung đang nhập để chuyển mẫu?");
  useAdminUnsavedChanges(dirty || busy || pending.length > 0 || JSON.stringify(saved) !== JSON.stringify(guide));
  const merged = mergeFAQ(guide.items, pending, replace);
  const question = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (settingsOnly) return;
      const text = sessionStorage.getItem("og-new-faq");
      if (text) {
        setDraft({ ...empty, question: text,enabled:false });
        sessionStorage.removeItem("og-new-faq");
        question.current?.focus();
      }
    } catch {}
  }, []);
  const [basis,setBasis]=useState("");
  async function suggest(){
    const value=draft.question.trim();
    if(!value||busy)return;
    if(draft.answer && !confirm("Thay câu trả lời đang soạn bằng đề xuất mới?"))return;
    setBusy(true);setError("");setBasis("");
    try{
      const response=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        preview:true,faqDraft:true,messages:[{role:"user",content:value}]
      })});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Chưa thể đề xuất câu trả lời.");
      if(!result.verified)throw new Error("Chưa đủ nguồn xác nhận. Hãy bổ sung tài liệu hoặc tự soạn câu trả lời.");
      setBasis("Nguồn đối chiếu · "+result.sources.map((s:{title:string})=>s.title).join(" · "));
      setDraft(prev=>prev.question.trim()===value?{...prev,answer:result.answer,enabled:false}:prev);
    }catch(e){setError(e instanceof Error?e.message:"Không kết nối được.");}
    finally{setBusy(false)}
  }
  function reset() {
    setBasis("");
    setDraft(empty);
    setEditing(-1);
  }
  async function save(items: FAQ[], done: string, complete?: () => void) {
    const next = { ...guide, items };
    setNote("");
    setError("");
    const invalid = validateGuide(next);
    if (invalid) return setError(invalid);
    setBusy(true);
    try {
      const result = await saveGuide(next, version);
      if (!result.revision) return setError(result.error || "Chưa lưu được.");
      setVersion(result.revision);
      setGuide(next);
      setSaved(next);
      setNote(done);
      complete?.();
    } catch {
      setError("Kết nối bị gián đoạn. Hãy thử lưu lại.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setError("");
    setNote("");
    setPending([]);
    if (file.size > 2097152) return setError("Tệp Excel tối đa 2 MB.");
    const data = new FormData();
    data.set("file", file);
    setBusy(true);
    try {
      const result = await importFAQ(data);
      if (result.error || !result.items) return setError(result.error || "Không đọc được tệp.");
      setReplace(false);
      setPending(result.items);
    } catch {
      setError("Không đọc được tệp. Hãy kiểm tra và thử lại.");
    } finally {
      setBusy(false);
    }
  }
  const categories = Array.from(new Set([...faqGroups, ...guide.items.map((i) => i.category || "Khác")]));
  const rows = guide.items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) => (!group || (item.category || "Khác") === group) && (!status || item.enabled === (status === "on")),
    )
    .filter(({ item }) => keyOf([item.question, item.aliases, item.answer].join(" ")).includes(keyOf(search)));
  const pages = Math.max(1, Math.ceil(rows.length / 12));
  const current = Math.min(page, pages);
  return (
    <fieldset className="chat-guide" disabled={busy}>
      {settingsOnly ? (
        <section className="detail-panel admin-panel">
          <h2>Cách trợ lý trò chuyện và mời tư vấn</h2>
          <p className="dim">Xưng hô, độ dài và phong cách áp dụng cho câu do AI viết. Mẫu dùng nội dung đã soạn.</p>
          <div className="faq-grid">
            <label className="field">
              Tên trợ lý
              <input maxLength={60} value={guide.name} onChange={(e) => setGuide({ ...guide, name: e.target.value })} />
            </label>
            <label className="field">
              Lời chào
              <input
                maxLength={240}
                value={guide.greeting}
                onChange={(e) => setGuide({ ...guide, greeting: e.target.value })}
              />
            </label>
            {(Object.keys(selects) as (keyof typeof selects)[]).map((k) => (
              <label key={k} className="field">
                {selects[k]}
                <select value={guide[k]} onChange={(e) => setGuide({ ...guide, [k]: e.target.value })}>
                  {guideChoices[k].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            <label className="field">
              Lời mời mở form
              <input
                maxLength={240}
                value={guide.invitation}
                onChange={(e) => setGuide({ ...guide, invitation: e.target.value })}
              />
            </label>
            <label className="field">
              Hướng dẫn cách diễn đạt
              <textarea
                rows={3}
                maxLength={1000}
                value={guide.instructions}
                onChange={(e) => setGuide({ ...guide, instructions: e.target.value })}
              />
            </label>
          </div>
          <button type="button" className="button" onClick={() => save(guide.items, "Đã lưu cách trò chuyện.")}>
            Lưu cách trò chuyện
          </button>
        </section>
      ) : (
        <>
          <section className="detail-panel admin-panel">
            <h2>{editing < 0 ? "Thêm hỏi đáp mẫu" : "Chỉnh sửa hỏi đáp"}</h2>
            <p className="dim">
              Trợ lý dùng nguyên văn câu trả lời khi nhận diện đúng câu hỏi. Chỉ nhập thông tin được phép công khai. Lời
              mời tư vấn được thêm tự động khi phù hợp.
            </p>
            {editing<0 && <div className="form-actions"><button type="button" className="button outline" disabled={busy||!draft.question.trim()} onClick={suggest}>Đề xuất câu trả lời bằng AI</button>
              {basis && <p role="status">{basis}</p>}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if(busy)return;
                const items = guide.items.slice();
                items[editing < 0 ? items.length : editing] = {
                  ...draft,
                  question: draft.question.trim(),
                  answer: draft.answer.trim(),
                  aliases: draft.aliases.trim(),
                };
                void save(items, "Đã lưu hỏi đáp.", () => {
                  reset();
                  setSearch("");
                });
              }}
            >
              {!draft.enabled && <p className="dim">Bản nháp đang tắt. Kiểm tra nội dung, lưu rồi bật trong danh sách khi đã duyệt.</p>}
              <label className="field">
                Câu hỏi
                <input
                  disabled={busy}
                  ref={question}
                  required
                  maxLength={500}
                  value={draft.question}
                  onChange={(e) => {setBasis("");setDraft({ ...draft, question: e.target.value })}}
                />
              </label>
              <label className="field">
                Nhóm
                <select
                  value={draft.category || "Khác"}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                >
                  {categories.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <div className="faq-grid">
                <label className="field">
                  Câu trả lời
                  <textarea
                    required
                    rows={4}
                    maxLength={1200}
                    disabled={busy}
                  value={draft.answer}
                    onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
                  />
                </label>
                <label className="field">
                  Cách hỏi khác, mỗi dòng một câu (tùy chọn)
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={draft.aliases}
                    onChange={(e) => setDraft({ ...draft, aliases: e.target.value })}
                  />
                </label>
              </div>
              <div className="filters">
                <button className="button">Lưu hỏi đáp</button>
                {editing >= 0 && (
                  <button type="button" className="button outline" onClick={reset}>
                    Hủy sửa
                  </button>
                )}
                <a className="inline-link" href="/mau-hoi-dap.xlsx" download>
                  Tải mẫu Excel
                </a>
                <a className="inline-link" href="/quan-tri/chatbox/excel" download>
                  Xuất Excel
                </a>
                <label className="button outline">
                  Nhập Excel
                  <input
                    className="skip-visual"
                    type="file"
                    accept=".xlsx"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void upload(file);
                    }}
                  />
                </label>
              </div>
            </form>
            {pending.length > 0 && (
              <div>
                <h3>Kiểm tra {pending.length} mẫu</h3>
                <label>
                  <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Cập nhật
                  câu hỏi trùng tên, giữ trạng thái hiện tại
                </label>
                <p>
                  Thêm {merged.added} · Cập nhật {merged.updated} · Bỏ qua {merged.skipped} mẫu trùng hoặc xung đột cách
                  hỏi
                </p>
                <div className="faq-preview">
                  {pending.map((item, i) => (
                    <p key={i}>
                      <strong>{item.question}</strong>
                      <br />
                      {item.answer}
                    </p>
                  ))}
                </div>
                <div className="filters">
                  <button
                    className="button"
                    disabled={!merged.added && !merged.updated}
                    onClick={() => {
                      if (confirmDiscard())
                        void save(merged.items, "Đã nhập hỏi đáp.", () => {
                          setPending([]);
                          reset();
                        });
                    }}
                  >
                    Xác nhận nhập
                  </button>
                  <button className="button outline" onClick={() => setPending([])}>
                    Hủy nhập
                  </button>
                </div>
              </div>
            )}
          </section>
          {(error || note || busy) && (
            <p className="detail-panel" role={error ? "alert" : "status"}>
              {busy ? "Đang xử lý…" : error || note}
            </p>
          )}
          <section className="detail-panel admin-panel">
            <div className="section-heading">
              <h2>Kho hỏi đáp ({guide.items.length})</h2>
              <label className="field">
                Tìm hỏi đáp
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
            </div>
            <div className="filters">
              <label className="field">
                Nhóm
                <select
                  value={group}
                  onChange={(e) => {
                    setGroup(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Mọi nhóm</option>
                  {categories.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Trạng thái
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Tất cả</option>
                  <option value="on">Đang bật</option>
                  <option value="off">Đã tắt</option>
                </select>
              </label>
            </div>
            {!rows.length && (
              <p className="dim">
                {search || group || status
                  ? "Không tìm thấy mẫu phù hợp."
                  : "Chưa có mẫu. Thêm từng câu hoặc nhập từ Excel."}
              </p>
            )}
            {rows.slice((current - 1) * 12, current * 12).map(({ item, index }) => (
              <article className="faq-row" key={item.question}>
                <div>
                  <small className="tag">{item.category || "Khác"}</small> <strong>{item.question}</strong>
                  <p>{item.answer}</p>
                  {item.aliases && <small className="dim">{item.aliases}</small>}
                </div>
                <div className="filters">
                  <button
                    className="button outline"
                    aria-pressed={item.enabled}
                    onClick={() =>
                      save(
                        guide.items.map((v, i) => (index === i ? { ...v, enabled: !v.enabled } : v)),
                        "Đã cập nhật trạng thái.",
                        () => {
                          if (index === editing) setDraft({ ...draft, enabled: !item.enabled });
                        },
                      )
                    }
                  >
                    {item.enabled ? "Đang bật" : "Đã tắt"}
                  </button>
                  <button
                    className="button outline"
                    onClick={() => {
                      if (!confirmDiscard()) return;
                      setEditing(index);
                      setBasis("");setDraft(item);
                      question.current?.focus();
                    }}
                  >
                    Sửa
                  </button>
                  <button
                    className="button outline"
                    onClick={() => {
                      if (confirm("Xóa câu hỏi “" + item.question + "”?"))
                        void save(
                          guide.items.filter((_, i) => i !== index),
                          "Đã xóa mẫu.",
                          () => {
                            if (editing === index) reset();
                            else if (editing > index) setEditing(editing - 1);
                          },
                        );
                    }}
                  >
                    Xóa
                  </button>
                </div>
              </article>
            ))}
            {pages > 1 && (
              <nav className="filters">
                <button className="chip" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                  Trang trước
                </button>{" "}
                {current}/{pages}{" "}
                <button className="chip" disabled={current >= pages} onClick={() => setPage(current + 1)}>
                  Trang sau
                </button>
              </nav>
            )}
          </section>
        </>
      )}
      {settingsOnly && (error || note || busy) && (
        <p role={error ? "alert" : "status"}>{busy ? "Đang lưu…" : error || note}</p>
      )}
    </fieldset>
  );
}
