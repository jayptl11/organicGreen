export const topics = { "nhat-ky": "Nhật ký", "hoi-dap": "Hỏi đáp", "kinh-nghiem": "Kinh nghiệm" } as const;
export const adminWritePostPath = "/quan-tri/kiem-duyet/viet-bai";
export type Topic = keyof typeof topics;
export type PostContent = {
  title?: string; topic: Topic; body: string; images: string[];
  image_sizes?: Record<string, number>; video: string | null; video_file?: string | null; ai_generated?: true; official?: true;
};
export type PartnerStatus = "invited" | "active" | "disabled";
export type Partner = { user_id: string; email: string; display_name: string; status: PartnerStatus };
export const applicationLabels = { pending: "Chờ duyệt", approved: "Đã duyệt", declined: "Từ chối" } as const;
export type PartnerApplicationInput = { display_name: string; email: string; phone: string; farm_name: string };
export type PartnerApplication = PartnerApplicationInput & {
  id: string; status: keyof typeof applicationLabels; created_at: string;
};
export type ProfileFields = { display_name: string; farm_name: string; bio: string; avatar_file: string | null };
export type PartnerProfile = Partner & ProfileFields & { profile_hidden: boolean };
export type ReviewState = "pending" | "changes" | "approved" | "deleted";
export type CommunityPost = {
  id: string; slug: string; author_id: string | null; approved: PostContent | null; pending: PostContent | null;
  admin_author_id?: string | null;
  review_state: ReviewState; review_reason: string | null; revision: number; hidden: boolean; pinned: boolean;
  published_at: string | null; updated_at: string; reviewed_at: string | null; reviewed_by: string | null;
};
export type PublicPost = {
  id: string; slug: string; author_name: string; author_id?: string | null; author_avatar?: string | null;
  content: PostContent; published_at: string; pinned: boolean; likes: number; comments?: number;
};
export type CommentStatus = "pending" | "approved" | "hidden" | "deleted";
export type CommunityComment = {
  id: string; post_id: string; display_name: string; body: string; status: CommentStatus;
  parent_id?: string | null; revision?: number;
  created_at: string; reviewed_at: string | null; reviewed_by: string | null;
};
export type PublicComment = Pick<CommunityComment, "id" | "display_name" | "body" | "created_at"> & { owned?: boolean };
export type PublicCommentThread = PublicComment & { reply_count: number };
export type CommentPublication =
  | { id: string; status: "published"; comment: PublicCommentThread }
  | { id: string; status: "unavailable" };
export type PostDecision = "approve" | "return" | "pin" | "unpin" | "hide" | "restore" | "delete";
export type CommentDecision = "approved" | "hidden" | "deleted";

export const partnerLabels: Record<PartnerStatus, string> = { invited: "Đã mời", active: "Đang hoạt động", disabled: "Đã tắt quyền" };
export const reviewLabels: Record<ReviewState, string> = { pending: "Chờ duyệt", changes: "Cần sửa", approved: "Đã đăng", deleted: "Đã xóa" };
export const commentLabels: Record<CommentStatus, string> = { pending: "Chờ duyệt", approved: "Công khai", hidden: "Đã ẩn", deleted: "Đã xóa" };
export const communityPageSize = 8;
export const communityTitleLimit = 120;
export const feedCommentPageSize = 5;
export const commentReplyPageSize = 5;
export const communityVideoLimit = 50 * 1024 * 1024;
export const communityVideoBucket = "community-videos";
export const communityVideoFilename = /^[a-f0-9-]{36}\.mp4$/;

export function postPath(slug: string) {
  return "/cong-dong/bai-viet/" + slug;
}

export function postImagePath(id: string, file: string) {
  return "/cong-dong/anh/" + id + "/" + file;
}

export function postVideoPath(id: string, file: string) {
  return "/cong-dong/video/" + id + "/" + file;
}

export function partnerProfilePath(id: string) {
  return "/cong-dong/doi-tac/" + id;
}

export function partnerAvatarPath(id: string, file: string) {
  return `${partnerProfilePath(id)}/anh/${file}`;
}

export function safePartnerNext(value?: string) {
  if (!value || value.length > 300 || !/^\/cong-dong(?:[/?#]|$)/.test(value) || /[\\\r\n]/.test(value)) return "";
  const { pathname, search, hash } = new URL(value, "https://community.invalid");
  if (!/^\/cong-dong(?:\/|$)/.test(pathname) || /^\/cong-dong\/(dang-nhap|dang-ky|quen-mat-khau|dat-mat-khau)(?:\/|$)/.test(pathname)) return "";
  return pathname + search + hash;
}

export function postLabel(content: PostContent) {
  return content.title || postExcerpt(content.body, 82) ||
    (content.video_file || content.video ? "Bài có video" : "Bài có ảnh");
}

export function postExcerpt(body: string, max = 158) {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const clipped = text.slice(0, max);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > max / 2 ? clipped.slice(0, boundary) : clipped) + "…";
}
