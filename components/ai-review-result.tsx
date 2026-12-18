import { aiProviders, type AIReview } from "@/lib/ai-config";

export function AIReviewResult({ review, detailed = false }: { review?: AIReview; detailed?: boolean }) {
  if (!review) return null;
  const removed = review.auto_applied && review.verdict !== "clean";
  const label = removed ? "AI đã loại bình luận" : review.auto_applied ? "AI đã duyệt" :
    review.state === "running" ? "AI đang kiểm tra" : review.state === "error" ? "AI chưa hoàn tất" :
    review.verdict === "spam" ? "AI nghi spam" : review.verdict === "clean" ? "AI thấy phù hợp" : "AI cần người xem";
  return <div className="ai-review-result">
    <span className={"tag" + (removed || review.verdict === "spam" ? " status-changes" : "")}>{label}</span>
    {detailed && <p className="dim">{aiProviders[review.provider]} · {review.model}{review.reason ? ` · ${review.reason}` : ""}</p>}
  </div>;
}
