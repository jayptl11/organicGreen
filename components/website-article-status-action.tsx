"use client";

import { useActionState } from "react";
import { changeWebsiteArticleStatus } from "@/app/website-article-actions";
import type { AdminWebsiteArticleRow } from "@/lib/website-article";
import { ActionFeedback } from "./action-feedback";

export function WebsiteArticleStatusAction({ article }: { article: Pick<AdminWebsiteArticleRow, "id" | "status" | "revision"> }) {
  const [result, action, pending] = useActionState(changeWebsiteArticleStatus, {});
  const published = article.status === "published";
  return <form action={action} className="website-article-status-action">
    <input type="hidden" name="id" value={article.id} />
    <input type="hidden" name="revision" value={article.revision} />
    <input type="hidden" name="status" value={published ? "hidden" : "published"} />
    <button className="button outline" disabled={pending}>{pending ? "Đang cập nhật…" : published ? "Ẩn bài" : "Xuất bản bản đã lưu"}</button>
    <ActionFeedback result={result} success="Đã cập nhật trạng thái." />
  </form>;
}
