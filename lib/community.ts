export const topics = { "nhat-ky": "Nhật ký", "hoi-dap": "Hỏi đáp", "kinh-nghiem": "Kinh nghiệm" } as const;
export type Topic = keyof typeof topics;
export type PostContent = {
  title: string; topic: Topic; body: string; images: string[];
  image_sizes?: Record<string, number>; video: string | null;
};
export type PartnerStatus = "invited" | "active" | "disabled";
export type Partner = { user_id: string; email: string; display_name: string; status: PartnerStatus };
export type ReviewState = "pending" | "changes" | "approved" | "deleted";
export type CommunityPost = {
  id: string; slug: string; author_id: string; approved: PostContent | null; pending: PostContent | null;
  review_state: ReviewState; review_reason: string | null; revision: number; hidden: boolean; pinned: boolean;
  published_at: string | null; updated_at: string; reviewed_at: string | null; reviewed_by: string | null;
};
export type PublicPost = {
  id: string; slug: string; author_name: string; content: PostContent;
  published_at: string; pinned: boolean; likes: number;
};
export type CommentStatus = "pending" | "approved" | "hidden" | "deleted";
export type CommunityComment = {
  id: string; post_id: string; display_name: string; body: string; status: CommentStatus;
  created_at: string; reviewed_at: string | null; reviewed_by: string | null;
};
export type PublicComment = Pick<CommunityComment, "id" | "display_name" | "body" | "created_at">;
export type PostDecision = "approve" | "return" | "pin" | "unpin" | "hide" | "restore" | "delete";
export type CommentDecision = "approved" | "hidden" | "deleted";

export const partnerLabels: Record<PartnerStatus, string> = { invited: "Đã mời", active: "Đang hoạt động", disabled: "Đã tắt quyền" };
export const reviewLabels: Record<ReviewState, string> = { pending: "Chờ duyệt", changes: "Cần sửa", approved: "Đã đăng", deleted: "Đã xóa" };
export const commentLabels: Record<CommentStatus, string> = { pending: "Chờ duyệt", approved: "Công khai", hidden: "Đã ẩn", deleted: "Đã xóa" };
export const communityPageSize = 8;

export function postPath(slug: string) {
  return "/cong-dong/bai-viet/" + slug;
}

export function postImagePath(id: string, file: string) {
  return "/cong-dong/anh/" + id + "/" + file;
}

export function postExcerpt(body: string, max = 158) {
  const text = body.replace(/\s+/g, " ").trim();
  return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}
