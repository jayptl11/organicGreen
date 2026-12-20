import { aiProviders, type AIReview } from "@/lib/ai-config";

export function AIReviewResult({ review, detailed = false, author = false }: { review?: AIReview; detailed?: boolean; author?: boolean }) {
  if (!review) return null;
  const removed = review.auto_applied && review.verdict !== "clean";
  const label = removed ? "AI đã loại bình luận" : review.auto_applied ? "AI đã duyệt" :
    review.state === "running" ? "AI đang duyệt" : author ? "Chờ quản trị viên duyệt" : review.state === "error" ? "AI chưa hoàn tất" :
    review.verdict === "spam" ? "AI nghi spam" : review.verdict === "clean" ? "AI thấy phù hợp" : "AI cần người xem";
  const status = review.state === "running" ? " status-pending" : review.auto_applied && !removed ? " status-approved" :
    removed || review.state === "error" || review.verdict === "spam" ? " status-changes" : "";
  return <div className="ai-review-result" role="status">
    <span className={"tag" + status}>{label}</span>
    {detailed && !author && <p className="dim">{aiProviders[review.provider]} · {review.model}{review.reason ? ` · ${review.reason}` : ""}</p>}
  </div>;
}
