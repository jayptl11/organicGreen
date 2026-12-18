"use client";

import { startTransition, useActionState, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Upload } from "lucide-react";
import { manageAIDocumentAction, prepareAIDocumentUpload, setAIDocumentPublishingAction, uploadAIDocumentAction } from "@/app/ai-actions";
import { aiDocumentInlineMaxBytes, aiDocumentMaxBytes, aiDocumentSizeError, type AIDocument } from "@/lib/ai-config";

function DocumentRow({ document }: { document: AIDocument }) {
  const [state, action, pending] = useActionState(manageAIDocumentAction, {});
  const [togglingPublic, startTogglePublic] = useTransition();
  const [publicNotice, setPublicNotice] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (data.get("intent") === "delete" && !window.confirm(`Xóa tài liệu “${document.title}” khỏi kho chatbox?`)) return;
    startTransition(() => action(data));
  }

  function togglePublicPosts() {
    const nextAllowed = !document.allow_public_posts;
    setPublicNotice("");
    const data = new FormData();
    data.set("id", document.id);
    data.set("allow_public_posts", nextAllowed ? "1" : "0");
    startTogglePublic(async () => {
      try {
        await setAIDocumentPublishingAction(data);
        setPublicNotice(nextAllowed ? "Đã cho phép dùng tài liệu này cho Bài AI Cộng đồng." : "Đã tắt quyền dùng tài liệu này cho Bài AI Cộng đồng.");
      } catch {
        setPublicNotice("Chưa cập nhật được. Vui lòng thử lại.");
      }
    });
  }

  return <li className="ai-document-row">
    <div>
      <strong>{document.title}</strong>
      <small className="dim">{document.file_name}</small>
      <small>
        {document.enabled ? "Đang dùng cho chatbox" : "Đã tắt"}
        {document.allow_public_posts ? " · Cho phép viết Bài AI Cộng đồng" : ""}
      </small>
    </div>
    <div className="product-actions">
      <form action={action} onSubmit={submit} className="product-actions">
        <input type="hidden" name="id" value={document.id} />
        <button className="button outline" name="intent" value={document.enabled ? "disable" : "enable"} disabled={pending || togglingPublic}>
          {document.enabled ? "Tắt" : "Bật"}
        </button>
        <button className="button outline" name="intent" value="delete" disabled={pending || togglingPublic}>Xóa</button>
      </form>
      {document.allow_public_posts !== undefined && (
        <button type="button" className="button outline" disabled={togglingPublic || pending} onClick={togglePublicPosts}>
          {togglingPublic
            ? "Đang lưu…"
            : document.allow_public_posts
              ? "Tắt dùng cho Bài AI Cộng đồng"
              : "Cho phép viết Bài AI Cộng đồng"}
        </button>
      )}
    </div>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    {publicNotice && <p className="form-message success-message" role="status">{publicNotice}</p>}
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
    <h2>Tài liệu tri thức cho Chatbox AI</h2>
    <p className="dim">Tải lên tài liệu sản phẩm, quy trình chăn nuôi hoặc chính sách bán hàng để chatbox tra cứu và trả lời khách. Chỉ tải thông tin được phép chia sẻ công khai.</p>
    {documents === null ? <p className="dim">Kho tài liệu chưa sẵn sàng.</p> : <>
      <form ref={form} action={action} onSubmit={upload} className="form">
        <div className="fields-grid ai-document-fields">
          <label className="field">Tên tài liệu hiển thị<input name="title" placeholder="Ví dụ: Hướng dẫn đặt hàng & giao nhận" maxLength={120} required /></label>
          <label className="field">Tệp tài liệu
            <input type="file" name="document" accept=".pdf,.docx,.txt" onChange={() => setUploadError("")} aria-describedby="ai-document-hint" required />
            <small id="ai-document-hint">Chấp nhận PDF (có chữ), Word (.docx) hoặc tệp chữ (.txt), dưới 5 MB mỗi tệp.</small>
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
      </ul> : <p className="dim ai-document-list">Chưa có tài liệu nào được tải lên.</p>}
    </>}
  </section>;
}
