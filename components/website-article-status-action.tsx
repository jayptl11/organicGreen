"use client";

import { EyeOff, Send } from "lucide-react";
import { useActionState } from "react";
import { changeWebsiteArticleStatus } from "@/app/website-article-actions";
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
  const published = article.status === "published";
  const label = published ? "Ẩn bài" : "Xuất bản bản đã lưu";

  return <form action={action} className={variant === "icon" ? "website-article-status-action website-article-status-action-icon" : "website-article-status-action"}>
    <input type="hidden" name="id" value={article.id} />
    <input type="hidden" name="revision" value={article.revision} />
    <input type="hidden" name="status" value={published ? "hidden" : "published"} />
    {variant === "icon" ? (
      <button
        type="submit"
        className={"admin-product-icon" + (published ? " admin-article-icon-hide" : " admin-article-icon-publish")}
        disabled={pending}
        title={label}
        aria-label={label}
      >
        {pending
          ? <span className="admin-nav-spinner" aria-hidden="true" />
          : published
            ? <EyeOff size={16} strokeWidth={1.85} aria-hidden="true" />
            : <Send size={15} strokeWidth={1.85} aria-hidden="true" />}
        <span>{pending ? "Đang…" : published ? "Ẩn" : "Đăng"}</span>
      </button>
    ) : (
      <button className="button outline" disabled={pending}>{pending ? "Đang cập nhật…" : label}</button>
    )}
    {variant === "icon"
      ? (result.error && <p className="form-message error-message admin-product-action-error" role="alert">{result.error}</p>)
      : <ActionFeedback result={result} success="Đã cập nhật trạng thái." />}
  </form>;
}
