"use client";

import Link from "next/link";
import {
  Bold,
  Ellipsis,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Plus,
  Redo2,
  Table,
  Trash2,
  Undo2,
  Unlink,
  X,
} from "lucide-react";
import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { saveWebsiteArticle, uploadWebsiteArticleImage } from "@/app/website-article-actions";
import { websiteCategories, type WebsiteArticle } from "@/lib/website-article";
import { ActionFeedback } from "./action-feedback";
import { useAdminUnsavedChanges } from "./admin-navigation";
import { adminDetailHref } from "@/lib/admin-list-links";

const extensions = [
  StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, defaultProtocol: "https" } }),
  Image,
  TableKit,
];

type BubblePosition = { top: number; left: number };

export function WebsiteArticleForm({ id, article, listHref = "/quan-tri/bai-viet" }: { id: string; article?: WebsiteArticle; listHref?: string }) {
  const [state, action, pending] = useActionState(saveWebsiteArticle, {});
  const [title, setTitle] = useState(article?.title ?? "");
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [category, setCategory] = useState(article?.category ?? "kien-thuc");
  const [cover, setCover] = useState(article?.image ?? "");
  const [body, setBody] = useState(article?.body ?? "");
  const [bodyError, setBodyError] = useState("");
  const bodyErrorId = useId();
  const [uploading, setUploading] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [bubble, setBubble] = useState<BubblePosition | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const isDirty = title !== (article?.title ?? "") || excerpt !== (article?.excerpt ?? "") ||
    category !== (article?.category ?? "kien-thuc") || cover !== (article?.image ?? "") || body !== (article?.body ?? "");
  useAdminUnsavedChanges(isDirty || uploading || pending);
  const editorBoxRef = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const extraToolsRef = useRef<HTMLDivElement>(null);
  const extraToolsButton = useRef<HTMLButtonElement>(null);
  const linkOpen = link !== null;

  const editor = useEditor({
    extensions,
    content: article?.body || "",
    immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-label": "Nội dung bài viết", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => { setBody(editor.getHTML()); setBodyError(""); },
  });

  useEffect(() => {
    if (!state.bodyError) return;
    setBodyError(state.bodyError);
    editor?.commands.focus();
  }, [state, editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const field = editor.view.dom;
    if (bodyError) {
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", bodyErrorId);
    } else {
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-describedby");
    }
  }, [editor, bodyError, bodyErrorId]);

  const marks = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold"),
      italic: editor?.isActive("italic"),
      heading: editor?.isActive("heading", { level: 2 }),
      list: editor?.isActive("bulletList"),
      orderedList: editor?.isActive("orderedList"),
      table: editor?.isActive("table"),
      link: editor?.isActive("link"),
    }),
  });

  const updateBubblePosition = useCallback(() => {
    const box = editorBoxRef.current;
    if (!editor || !box || linkOpen || editor.state.selection.empty || !box.contains(document.activeElement)) {
      setBubble(null);
      return;
    }
    const { from, to } = editor.state.selection;
    if (editor.state.doc.textBetween(from, to, "").trim().length === 0) {
      setBubble(null);
      return;
    }
    try {
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      const boxRect = box.getBoundingClientRect();
      const rawCenter = (start.left + end.right) / 2 - boxRect.left;
      const clampedLeft = Math.max(120, Math.min(boxRect.width - 120, rawCenter));
      const top = Math.max(64, Math.min(start.top, end.top) - boxRect.top - 52);
      setBubble({ top, left: clampedLeft });
    } catch {
      setBubble(null);
    }
  }, [editor, linkOpen]);

  useEffect(() => {
    if (!editor) return;
    editor.on("selectionUpdate", updateBubblePosition);
    editor.on("focus", updateBubblePosition);
    window.addEventListener("resize", updateBubblePosition);
    return () => {
      editor.off("selectionUpdate", updateBubblePosition);
      editor.off("focus", updateBubblePosition);
      window.removeEventListener("resize", updateBubblePosition);
    };
  }, [editor, updateBubblePosition]);

  useEffect(() => {
    if (linkOpen) linkInputRef.current?.focus({ preventScroll: true });
  }, [linkOpen]);

  useEffect(() => {
    if (!toolsOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !extraToolsRef.current?.contains(event.target)) setToolsOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [toolsOpen]);

  function closeLinkEditor() {
    setLink(null);
    editor?.commands.focus();
  }

  function openLinkEditor() {
    setBubble(null);
    if (linkOpen) closeLinkEditor();
    else setLink(editor?.getAttributes("link").href ?? "");
  }

  function applyLink() {
    if (!link?.trim()) return;
    if (editor?.chain().focus().setLink({ href: link.trim() }).run()) setLink(null);
  }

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
    <input type="hidden" name="ve" value={listHref} />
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
      }} /><small>JPG, PNG hoặc WebP, tối đa 2 MB.</small></label>
    </fieldset>
    <fieldset className="website-article-editor" disabled={pending}>
      <legend>Nội dung <span className="required-mark" aria-hidden="true">*</span></legend>
      <small className="dim">Bắt buộc khi xuất bản. Có thể lưu nháp trước.</small>
      <div ref={editorBoxRef} className="website-article-editor-box" onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setBubble(null);
          setToolsOpen(false);
        }
      }}>
        <div className="website-article-toolbar-dock">
          <div className="website-article-toolbar" role="toolbar" aria-label="Định dạng bài viết">
            <div className="website-article-toolbar-group">
              <button
                type="button"
                title="Hoàn tác (Ctrl+Z)"
                aria-label="Hoàn tác"
                disabled={!editor?.can().undo()}
                onMouseDown={event => event.preventDefault()}
                onClick={() => editor?.chain().focus().undo().run()}
              >
                <Undo2 size={15} strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                title="Làm lại (Ctrl+Y)"
                aria-label="Làm lại"
                disabled={!editor?.can().redo()}
                onMouseDown={event => event.preventDefault()}
                onClick={() => editor?.chain().focus().redo().run()}
              >
                <Redo2 size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <span className="website-article-toolbar-sep" aria-hidden="true" />

            <div className="website-article-toolbar-group">
              <button
                type="button"
                aria-pressed={marks?.bold}
                title="Chữ đậm (Ctrl+B)"
                onMouseDown={event => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleBold().run()}
              >
                <Bold size={15} strokeWidth={2.2} aria-hidden="true" />
                <span>Đậm</span>
              </button>
              <button
                type="button"
                aria-pressed={marks?.italic}
                title="Chữ nghiêng (Ctrl+I)"
                onMouseDown={event => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
              >
                <Italic size={15} strokeWidth={2.1} aria-hidden="true" />
                <span>Nghiêng</span>
              </button>
              <button
                type="button"
                aria-pressed={marks?.heading}
                title="Tiêu đề mục (H2)"
                onMouseDown={event => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 size={15} strokeWidth={2.1} aria-hidden="true" />
                <span>Đề mục</span>
              </button>
            </div>

            <span className="website-article-toolbar-sep" aria-hidden="true" />

            <div className="website-article-toolbar-group">
              <button
                type="button"
                aria-expanded={link !== null}
                aria-pressed={Boolean(marks?.link)}
                title="Chèn hoặc sửa liên kết"
                onMouseDown={event => event.preventDefault()}
                onClick={openLinkEditor}
              >
                <Link2 size={15} strokeWidth={2} aria-hidden="true" />
                <span>Liên kết</span>
              </button>
              <label className="website-article-tool-image community-file" title="Tải và chèn ảnh vào vị trí con trỏ">
                <ImagePlus size={15} strokeWidth={2} aria-hidden="true" />
                <span>{uploading ? "Đang tải…" : "Chèn ảnh"}</span>
                <input type="file" aria-label="Chèn ảnh vào bài" disabled={uploading}
                  accept="image/png,image/jpeg,image/webp" onChange={event => {
                    const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void upload(file, false);
                  }} />
              </label>
            </div>

            <span className="website-article-toolbar-sep" aria-hidden="true" />

            <div className="website-article-extra-tools" ref={extraToolsRef} data-open={toolsOpen || undefined}
              onKeyDown={event => {
                if (event.key !== "Escape" || !toolsOpen) return;
                event.preventDefault();
                setToolsOpen(false);
                extraToolsButton.current?.focus();
              }}>
              <button ref={extraToolsButton} className="website-article-tools-toggle" type="button"
                aria-label="Thêm công cụ" aria-expanded={toolsOpen} aria-controls={`article-tools-${id}`}
                onMouseDown={event => event.preventDefault()} onClick={() => { setBubble(null); setToolsOpen(value => !value); }}>
                <Ellipsis size={15} aria-hidden="true" />
                <span>Thêm</span>
              </button>
              <div id={`article-tools-${id}`} className="website-article-toolbar-group website-article-tools-menu" onClick={() => setToolsOpen(false)}>
                <button type="button" aria-pressed={marks?.list} title="Danh sách gạch đầu dòng"
                  onMouseDown={event => event.preventDefault()} onClick={() => editor?.chain().focus().toggleBulletList().run()}>
                  <List size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Danh sách</span>
                </button>
                <button type="button" aria-pressed={marks?.orderedList} title="Danh sách đánh số"
                  onMouseDown={event => event.preventDefault()} onClick={() => editor?.chain().focus().toggleOrderedList().run()}>
                  <ListOrdered size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Đánh số</span>
                </button>
                {marks?.link && <button
                  type="button"
                  title="Gỡ liên kết"
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => editor?.chain().focus().unsetLink().run()}
                >
                  <Unlink size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Gỡ liên kết</span>
                </button>}
                <button
                  type="button"
                  title="Chèn bảng 3×2"
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()}
                >
                  <Table size={15} strokeWidth={2} aria-hidden="true" />
                  <span>Chèn bảng</span>
                </button>
                {marks?.table && <>
                  <button
                    type="button"
                    title="Thêm hàng bên dưới"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().addRowAfter().run()}
                  >
                    <Plus size={15} strokeWidth={2} aria-hidden="true" />
                    <span>Thêm hàng</span>
                  </button>
                  <button
                    type="button"
                    title="Xóa hàng hiện tại"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().deleteRow().run()}
                  >
                    <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                    <span>Xóa hàng</span>
                  </button>
                  <button
                    type="button"
                    title="Thêm cột bên phải"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().addColumnAfter().run()}
                  >
                    <Plus size={15} strokeWidth={2} aria-hidden="true" />
                    <span>Thêm cột</span>
                  </button>
                  <button
                    type="button"
                    title="Xóa cột hiện tại"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().deleteColumn().run()}
                  >
                    <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                    <span>Xóa cột</span>
                  </button>
                  <button
                    type="button"
                    className="website-article-tool-danger"
                    title="Gỡ bảng"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().deleteTable().run()}
                  >
                    <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                    <span>Gỡ bảng</span>
                  </button>
                </>}
              </div>
            </div>
          </div>

          {link !== null && <div className="website-article-link-row">
            <label className="field">Địa chỉ liên kết
              <input
                ref={linkInputRef}
                type="text"
                value={link}
                placeholder="https://…"
                onChange={event => setLink(event.target.value)}
                onKeyDown={event => {
                  if (event.key === "Enter") { event.preventDefault(); applyLink(); }
                  else if (event.key === "Escape") { event.preventDefault(); closeLinkEditor(); }
                }}
              />
            </label>
            <button className="button outline" type="button" disabled={!link.trim()} onClick={applyLink}>Chèn liên kết</button>
            <button className="website-article-link-close" type="button" aria-label="Đóng ô nhập liên kết" onClick={closeLinkEditor}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>}
        </div>

        {bubble && <div
          className="website-article-bubble"
          role="toolbar"
          aria-label="Định dạng nhanh vùng chọn"
          style={{ top: bubble.top, left: bubble.left }}
          onMouseDown={event => event.preventDefault()}
        >
          <button type="button" aria-pressed={marks?.bold} title="Đậm" aria-label="Đậm"
            onClick={() => editor?.chain().focus().toggleBold().run()}>
            <Bold size={15} strokeWidth={2.3} aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={marks?.italic} title="Nghiêng" aria-label="Nghiêng"
            onClick={() => editor?.chain().focus().toggleItalic().run()}>
            <Italic size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={marks?.heading} title="Đề mục" aria-label="Đề mục"
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>
            <Heading2 size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={marks?.list} title="Danh sách" aria-label="Danh sách"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}>
            <List size={15} strokeWidth={2.1} aria-hidden="true" />
          </button>
          <button type="button" aria-pressed={Boolean(marks?.link)} title="Liên kết" aria-label="Liên kết"
            onClick={openLinkEditor}>
            <Link2 size={15} strokeWidth={2.1} aria-hidden="true" />
          </button>
          {marks?.link && <button type="button" title="Gỡ liên kết" aria-label="Gỡ liên kết"
            onClick={() => editor?.chain().focus().unsetLink().run()}>
            <Unlink size={15} strokeWidth={2.1} aria-hidden="true" />
          </button>}
        </div>}

        <EditorContent editor={editor} className="legacy-body website-article-content" />
      </div>
      {bodyError && <p id={bodyErrorId} className="inline-field-error" role="alert">{bodyError}</p>}
    </fieldset>
    {uploading && <p className="dim" role="status">Đang tải ảnh…</p>}
    {mediaError && <p className="form-message error-message" role="alert">{mediaError}</p>}
    <ActionFeedback result={state} success="Đã lưu bài viết." />
    {isDirty && <p className="dim" role="status">Bạn có thay đổi chưa lưu.</p>}
    <div className="product-actions">
      <button type="submit" className="button" disabled={pending || uploading || !editor}>
        {pending ? "Đang lưu…" : !article || article.status === "draft" ? "Lưu nháp" : "Lưu thay đổi"}
      </button>
      {(!article || article.status !== "published") && <button type="submit" name="publish_after_save" value="1" className="button outline"
        disabled={pending || uploading || !editor}>
        {pending ? "Đang xử lý…" : "Lưu và xuất bản"}
      </button>}
      {article && <Link className="button outline" href={adminDetailHref(`/quan-tri/bai-viet/${id}/xem-truoc`, listHref)}>Xem trước bản đã lưu</Link>}
    </div>
  </form>;
}
