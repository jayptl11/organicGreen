"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { saveWebsiteArticle, uploadWebsiteArticleImage } from "@/app/website-article-actions";
import { websiteCategories, type WebsiteArticle } from "@/lib/website-article";
import { ActionFeedback } from "./action-feedback";

const extensions = [StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, defaultProtocol: "https" } }),
  Image, TableKit];

export function WebsiteArticleForm({ id, article }: { id: string; article?: WebsiteArticle }) {
  const [state, action, pending] = useActionState(saveWebsiteArticle, {});
  const [title, setTitle] = useState(article?.title ?? "");
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [category, setCategory] = useState(article?.category ?? "kien-thuc");
  const [cover, setCover] = useState(article?.image ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [uploading, setUploading] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const editor = useEditor({ extensions, content: article?.body || "", immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-label": "Nội dung bài viết", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => setBody(editor.getHTML()),
  });
  const marks = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive("bold"), italic: editor?.isActive("italic"), heading: editor?.isActive("heading", { level: 2 }),
    list: editor?.isActive("bulletList"), orderedList: editor?.isActive("orderedList"), table: editor?.isActive("table"), link: editor?.isActive("link"),
  }) });

  async function upload(file: File | undefined, coverImage: boolean) {
    if (!file || uploading || (!coverImage && !editor)) return;
    setMediaError("");
    if (file.size > 2 * 1024 * 1024) { setMediaError("Ảnh tối đa 2 MB."); return; }
    const data = new FormData();
    data.set("id", id);
    data.set("image", file);
    setUploading(true);
    try {
      const result = await uploadWebsiteArticleImage(data);
      if (!result.src) { setMediaError(result.error || "Chưa tải được ảnh."); return; }
      if (coverImage) setCover(result.src);
      else editor?.chain().focus().setImage({ src: result.src, alt: "Ảnh trong bài viết" }).run();
    } catch { setMediaError("Chưa tải được ảnh. Vui lòng thử lại."); }
    finally { setUploading(false); }
  }

  return <form action={action} className="form website-article-form">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={article?.revision ?? 0} />
    <input type="hidden" name="image" value={cover} />
    <input type="hidden" name="body" value={body} />
    <label className="field">Tiêu đề<input name="title" maxLength={240} required value={title} onChange={event => setTitle(event.target.value)} /></label>
    <label className="field">Chuyên mục<select name="category" value={category} onChange={event => setCategory(event.target.value as typeof category)}>
      {Object.entries(websiteCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label className="field">Mô tả ngắn<textarea name="excerpt" maxLength={600} rows={3} value={excerpt} onChange={event => setExcerpt(event.target.value)} /></label>
    <fieldset className="product-images-editor" disabled={pending || uploading}>
      <legend>Ảnh bìa</legend>
      {cover && <div className="website-article-cover-preview">
        <img src={cover} alt="Ảnh bìa đã chọn" />
        <button type="button" className="button outline" onClick={() => setCover("")}>Gỡ ảnh bìa</button>
      </div>}
      <label className="field">Tải ảnh bìa<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void upload(file, true);
      }} /></label>
    </fieldset>
    <fieldset className="website-article-editor" disabled={pending}>
      <legend>Nội dung</legend>
      <div className="website-article-toolbar" aria-label="Định dạng bài viết">
        <button type="button" aria-pressed={marks?.bold} onClick={() => editor?.chain().focus().toggleBold().run()}>Đậm</button>
        <button type="button" aria-pressed={marks?.italic} onClick={() => editor?.chain().focus().toggleItalic().run()}>Nghiêng</button>
        <button type="button" aria-pressed={marks?.heading} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>Đề mục</button>
        <button type="button" aria-pressed={marks?.list} onClick={() => editor?.chain().focus().toggleBulletList().run()}>Danh sách</button>
        <button type="button" aria-pressed={marks?.orderedList} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>Đánh số</button>
        <button type="button" aria-expanded={link !== null} onClick={() => setLink(link === null ? editor?.getAttributes("link").href ?? "" : null)}>Liên kết</button>
        {marks?.link && <button type="button" onClick={() => editor?.chain().focus().unsetLink().run()}>Gỡ liên kết</button>}
        <button type="button" onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()}>Chèn bảng</button>
        {marks?.table && <>
          <button type="button" onClick={() => editor?.chain().focus().addRowAfter().run()}>Thêm hàng</button>
          <button type="button" onClick={() => editor?.chain().focus().deleteTable().run()}>Gỡ bảng</button>
        </>}
        <label className="button outline community-file">Chèn ảnh<input type="file" aria-label="Chèn ảnh vào bài" disabled={uploading}
          accept="image/png,image/jpeg,image/webp" onChange={event => {
            const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void upload(file, false);
          }} /></label>
      </div>
      {link !== null && <div className="website-article-link-row">
        <label className="field">Địa chỉ liên kết<input type="text" value={link} placeholder="https://…" onChange={event => setLink(event.target.value)} /></label>
        <button className="button outline" type="button" disabled={!link.trim()} onClick={() => {
          if (editor?.chain().focus().setLink({ href: link.trim() }).run()) setLink(null);
        }}>Chèn liên kết</button>
      </div>}
      <EditorContent editor={editor} className="legacy-body website-article-content" />
    </fieldset>
    {uploading && <p className="dim" role="status">Đang tải ảnh…</p>}
    {mediaError && <p className="form-message error-message" role="alert">{mediaError}</p>}
    <ActionFeedback result={state} success="Đã lưu bài viết." />
    <div className="product-actions">
      <button type="submit" className="button" disabled={pending || uploading || !editor}>{pending ? "Đang lưu…" : !article || article.status === "draft" ? "Lưu nháp" : "Lưu thay đổi"}</button>
      {article && <Link className="button outline" href={`/quan-tri/bai-viet/${id}/xem-truoc`}>Xem trước bản đã lưu</Link>}
    </div>
  </form>;
}
