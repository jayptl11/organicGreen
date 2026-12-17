"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { manageAIDocumentAction, prepareAIDocumentUpload, setAIDocumentPublishingAction, uploadAIDocumentAction } from "@/app/ai-actions";
import { aiDocumentInlineMaxBytes, aiDocumentMaxBytes, aiDocumentSizeError, type AIDocument } from "@/lib/ai-config";

function DocumentRow({ document }: { document: AIDocument }) {
  const [state, action, pending] = useActionState(manageAIDocumentAction, {});
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (data.get("intent") === "delete" && !window.confirm(`Xoá tài liệu “${document.title}” khỏi kho chatbox?`)) return;
    startTransition(() => action(data));
  }
  return <li className="ai-document-row">
    <div>
      <strong>{document.title}</strong>
      <small className="dim">{document.file_name}</small>
      <small>{document.enabled ? "Đang dùng" : "Đã tắt"}</small>
    </div>
    <form action={action} onSubmit={submit} className="product-actions">
      <input type="hidden" name="id" value={document.id} />
      <button className="button outline" name="intent" value={document.enabled ? "disable" : "enable"} disabled={pending}>
        {document.enabled ? "Tắt" : "Bật"}
      </button>
      <button className="button outline" name="intent" value="delete" disabled={pending}>Xoá</button>
    </form>
    {document.allow_public_posts !== undefined && <form action={setAIDocumentPublishingAction}>
      <input type="hidden" name="id" value={document.id} />
      <button className="button outline" name="allow_public_posts" value={document.allow_public_posts ? "0" : "1"}>
        {document.allow_public_posts ? "Ngừng dùng để viết bài công khai" : "Cho phép dùng để viết bài công khai"}
      </button>
    </form>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
  </li>;
}

export function AIKnowledgePanel({ documents, demo }: { documents: AIDocument[] | null; demo: boolean }) {
  const [state, action, pending] = useActionState(uploadAIDocumentAction, {});
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.saved) form.current?.reset(); }, [state]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || uploading) return;
    const data = new FormData(event.currentTarget);
    const file = data.get("document");
    if (!(file instanceof File) || file.size === 0 || file.size >= aiDocumentMaxBytes) {
      setUploadError(aiDocumentSizeError);
      return;
    }
    setUploadError("");
    if (!demo && file.size > aiDocumentInlineMaxBytes) {
      setUploading(true);
      try {
        const target = await prepareAIDocumentUpload(file.name, file.size);
        if (!target.url) {
          setUploadError(target.error || "Chưa mở được nơi tải tài liệu. Hãy thử lại.");
          return;
        }
        const response = await fetch(target.url, { method: "PUT", headers: { "Content-Type": target.mime }, body: file });
        if (!response.ok) throw new Error();
        data.delete("document");
        data.set("uploadId", target.id);
        data.set("fileName", file.name);
      } catch {
        setUploadError("Chưa tải được tệp. Hãy thử lại.");
        return;
      } finally {
        setUploading(false);
      }
    }
    startTransition(() => action(data));
  }
  const error = uploadError || state.error;

  return <section className="detail-panel admin-panel ai-settings-panel">
    <h2>Tài liệu cho chatbox</h2>
    <p className="dim">Chatbox tra tài liệu đang bật cùng nội dung website. Chỉ tải thông tin được phép dùng để tư vấn khách.</p>
    {documents === null ? <p className="dim">Kho tài liệu chưa sẵn sàng.</p> : <>
      <form ref={form} action={action} onSubmit={upload} className="form">
        <div className="fields-grid ai-document-fields">
          <label className="field">Tên nguồn hiển thị trong chat<input name="title" placeholder="Ví dụ: Hướng dẫn đổi trả" maxLength={120} required /></label>
          <label className="field">Tệp tài liệu
            <input type="file" name="document" accept=".pdf,.docx,.txt" onChange={() => setUploadError("")} aria-describedby="ai-document-hint" required />
            <small id="ai-document-hint">PDF có chữ, Word (.docx) hoặc TXT UTF-8, dưới 5 MB mỗi tệp.</small>
          </label>
        </div>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        {!error && state.message && <p className="form-message success-message" role="status">{state.message}</p>}
        <div className="product-actions">
          <button className="button" disabled={pending || uploading}><Upload size={16} aria-hidden="true" />{uploading ? "Đang tải tệp…" : pending ? "Đang đọc tài liệu…" : "Tải tài liệu"}</button>
        </div>
      </form>
      {documents.length ? <ul className="ai-document-list" aria-label="Tài liệu đã tải">
        {documents.map((document) => <DocumentRow key={document.id} document={document} />)}
      </ul> : <p className="dim ai-document-list">Chưa có tài liệu.</p>}
    </>}
  </section>;
}
