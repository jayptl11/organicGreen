"use client";

import { EyeOff, Send, Trash2 } from "lucide-react";
import { useActionState, useRef } from "react";
import { changeWebsiteArticleStatus, deleteWebsiteArticleAction } from "@/app/website-article-actions";
import type { AdminWebsiteArticleRow } from "@/lib/website-article";
import { ActionFeedback } from "./action-feedback";

export function WebsiteArticleStatusAction({
  article,
  variant = "button",
}: {
  article: Pick<AdminWebsiteArticleRow, "id" | "status" | "revision">;
  variant?: "button" | "icon";
}) {
  const [result, action, pending] = useActionState(changeWebsiteArticleStatus, {});
  const formRef = useRef<HTMLFormElement>(null);
  const published = article.status === "published";
  const label = published ? "Ẩn bài" : "Xuất bản bản đã lưu";

  function confirmAndSubmit() {
    const prompt = published
      ? "Ẩn bài viết này khỏi website công khai?"
      : "Xuất bản bài viết này lên website công khai?";
    if (window.confirm(prompt)) formRef.current?.requestSubmit();
  }

  return <form ref={formRef} action={action} className={variant === "icon" ? "website-article-status-action website-article-status-action-icon" : "website-article-status-action"}>
    <input type="hidden" name="id" value={article.id} />
    <input type="hidden" name="revision" value={article.revision} />
    <input type="hidden" name="status" value={published ? "hidden" : "published"} />
    {variant === "icon" ? (
      <button
        type="button"
        className={"admin-product-icon" + (published ? " admin-article-icon-hide" : " admin-article-icon-publish")}
        disabled={pending}
        title={label}
        aria-label={label}
        onClick={confirmAndSubmit}
      >
        {pending
          ? <span className="admin-nav-spinner" aria-hidden="true" />
          : published
            ? <EyeOff size={16} strokeWidth={1.85} aria-hidden="true" />
            : <Send size={15} strokeWidth={1.85} aria-hidden="true" />}
        <span>{pending ? "Đang…" : published ? "Ẩn" : "Đăng"}</span>
      </button>
    ) : (
      <button type="button" className="button outline" disabled={pending} onClick={confirmAndSubmit}>
        {pending ? "Đang cập nhật…" : label}
      </button>
    )}
    {variant === "icon"
      ? (result.error && <p className="form-message error-message admin-product-action-error" role="alert">{result.error}</p>)
      : <ActionFeedback result={result} success="Đã cập nhật trạng thái." />}
  </form>;
}

export function WebsiteArticleDeleteAction({ article }: { article: Pick<AdminWebsiteArticleRow, "id" | "status" | "revision"> }) {
  const [result, action, pending] = useActionState(deleteWebsiteArticleAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  if (article.status === "published") return null;
  return <form ref={formRef} action={action} className="website-article-status-action">
    <input type="hidden" name="id" value={article.id} />
    <input type="hidden" name="revision" value={article.revision} />
    <button type="button" className="button outline danger-button" disabled={pending}
      onClick={() => { if (window.confirm("Xóa vĩnh viễn bài viết nháp/đã ẩn này?")) formRef.current?.requestSubmit(); }}>
      <Trash2 size={15} aria-hidden="true" /> {pending ? "Đang xóa…" : "Xóa bài"}
    </button>
    {result.error && <p className="form-message error-message" role="alert">{result.error}</p>}
  </form>;
}
