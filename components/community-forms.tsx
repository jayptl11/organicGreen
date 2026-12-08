"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Heart, ImagePlus, Send, X } from "lucide-react";
import Link from "next/link";
import {
  acceptInviteAction, commentAction, commentDecisionAction, invitePartnerAction, likeAction, partnerAccessAction,
  partnerLoginAction, postDecisionAction, reviewPartnerApplicationAction, submitPartnerApplicationAction, submitPostAction, type CommunityState,
} from "@/app/community-actions";
import { postImagePath, topics, type CommunityComment, type CommunityPost, type Partner, type PartnerApplication, type PostContent } from "@/lib/community";
import { CommunityVideoUpload, useObjectUrl } from "./community-video-upload";

function Feedback({ state }: { state: CommunityState }) {
  return <>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    {state.inviteLink && <a className="inline-link" href={state.inviteLink}>Mở lời mời thử ↗</a>}
  </>;
}

export function PartnerLoginForm() {
  const [state, action, pending] = useActionState(partnerLoginAction, {});
  return <form action={action} className="form">
    <label className="field">Email<input type="email" name="email" autoComplete="username" required maxLength={254} /></label>
    <label className="field">Mật khẩu<input type="password" name="password" autoComplete="current-password" required maxLength={256} /></label>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
  </form>;
}

export function PartnerRegistrationForm() {
  const [state, action, pending] = useActionState(submitPartnerApplicationAction, {});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [farmName, setFarmName] = useState("");
  if (state.message) return <div className="form"><Feedback state={state} /></div>;
  return <form action={action} className="form">
    <label className="field">Họ và tên<input name="name" autoComplete="name" required maxLength={80}
      value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label className="field">Email<input type="email" name="email" autoComplete="email" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label className="field">Số điện thoại<input type="tel" name="phone" autoComplete="tel" required maxLength={24}
      value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
    <label className="field">Tên trang trại (không bắt buộc)<input name="farm_name" maxLength={100}
      value={farmName} onChange={(event) => setFarmName(event.target.value)} /></label>
    <label hidden>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label>
    <p className="dim">Thông tin được dùng để xét đăng ký và liên hệ với bạn. <Link className="inline-link" href="/chinh-sach-bao-mat">Chính sách bảo mật</Link></p>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi đăng ký"}</button>
  </form>;
}

export function PartnerApplicationReviewForm({ id, status, hasPartner }: Pick<PartnerApplication, "id" | "status"> & { hasPartner: boolean }) {
  const [state, action, pending] = useActionState(reviewPartnerApplicationAction, {});
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={id} />
    <div className="partner-admin-actions">
      {status === "pending" && <>
        <button className="button" name="decision" value="approved" disabled={pending}>Duyệt và mời</button>
        <button className="button outline" name="decision" value="declined" disabled={pending}>Từ chối</button>
      </>}
      {status === "approved" && !hasPartner &&
        <button className="button outline" name="decision" value="retry" disabled={pending}>Gửi lại lời mời</button>}
    </div>
    {pending && <p className="dim" role="status">Đang xử lý…</p>}
    <Feedback state={state} />
  </form>;
}

export function AcceptInviteForm() {
  const [state, action, pending] = useActionState(acceptInviteAction, {});
  const [invite, setInvite] = useState<{ token: string; type: string } | null | undefined>();
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const query = new URLSearchParams(window.location.hash.slice(1));
    const token = query.get("token_hash");
    const type = query.get("type");
    setInvite(token && type && ["invite", "recovery"].includes(type) ? { token, type } : null);
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  if (invite === undefined) return <p className="dim">Đang đọc lời mời…</p>;
  if (!invite) return <p className="form-message error-message">Liên kết mời không có sẵn. Mở lại thư mời hoặc liên hệ quản trị.</p>;
  return <form action={action} className="form">
    <input type="hidden" name="token" value={invite.token} />
    <input type="hidden" name="type" value={invite.type} />
    <label className="field">Mật khẩu mới<input type="password" name="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <label className="field">Xác nhận mật khẩu<input type="password" name="confirm_password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang xác nhận…" : "Đặt mật khẩu và đăng nhập"}</button>
  </form>;
}

function ComposerPhoto({ file, src, index, remove }: { file?: File; src?: string; index: number; remove: () => void }) {
  const preview = useObjectUrl(file ?? null);
  return <div className="composer-photo">
    {(src || preview) && <img src={src || preview} alt={`Ảnh đính kèm ${index + 1}`} />}
    <button type="button" onClick={remove} aria-label={`Gỡ ảnh ${index + 1}`}><X size={16} aria-hidden="true" /></button>
  </div>;
}

export function PostEditor({ id: initialId, revision, initial }: { id: string; revision: number; initial: PostContent | null }) {
  const [state, action, pending] = useActionState(submitPostAction, {});
  const [draftId] = useState(initialId);
  const id = revision ? initialId : draftId;
  const [body, setBody] = useState(initial?.body || "");
  const [retained, setRetained] = useState(initial?.images ?? []);
  const [images, setImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState("");
  const [video, setVideo] = useState({ file: initial?.video_file || "", busy: false, keepLink: Boolean(initial?.video) });
  const hasContent = Boolean(body.trim() || retained.length || images.length || video.file || video.keepLink);

  return <form className="form community-form composer-form" onSubmit={(event) => {
    event.preventDefault();
    if (pending || video.busy || !hasContent) return;
    const data = new FormData(event.currentTarget);
    for (const file of retained) data.append("keep_image", file);
    for (const image of images) data.append("images", image);
    data.set("video_file", video.file);
    if (video.keepLink) data.set("keep_video", "1");
    startTransition(() => action(data));
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <label className="field composer-body"><span className="skip-visual">Nội dung</span>
      <textarea name="body" rows={4} maxLength={6000} value={body} onChange={(event) => setBody(event.target.value)}
        placeholder="Bạn muốn chia sẻ gì?" />
    </label>
    {(retained.length > 0 || images.length > 0) && <div className="composer-photos">
      {retained.map((file, index) => <ComposerPhoto key={file} src={postImagePath(id, file)} index={index}
        remove={() => setRetained(retained.filter((entry) => entry !== file))} />)}
      {images.map((file, index) => <ComposerPhoto key={index + retained.length} file={file} index={index + retained.length}
        remove={() => setImages(images.filter((_, position) => position !== index))} />)}
    </div>}
    <div className="composer-media">
      <label className="button outline community-file"><ImagePlus size={17} aria-hidden="true" /> Thêm ảnh
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Thêm ảnh" onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!picked.length) return;
          const files = [...images, ...picked];
          const size = files.reduce((sum, file) => sum + file.size, 0) +
            retained.reduce((sum, file) => sum + (initial?.image_sizes?.[file] || 0), 0);
          if (files.length + retained.length > 3 || size > 3 * 1024 * 1024 || files.some((file) => file.size > 2 * 1024 * 1024)) {
            setImageError("Chọn tối đa 3 ảnh, mỗi ảnh tối đa 2 MB và tổng tối đa 3 MB.");
            return;
          }
          setImageError("");
          setImages(files);
        }} />
      </label>
      <CommunityVideoUpload id={id} revision={revision} initialFile={initial?.video_file} initialLink={initial?.video}
        onChange={(file, busy, keepLink) => setVideo({ file, busy, keepLink })} />
    </div>
    {imageError && <p role="alert" className="form-message error-message">{imageError}</p>}
    <Feedback state={state} />
    <div className="composer-actions">
      <label className="field">Chủ đề<select name="topic" defaultValue={initial?.topic || "nhat-ky"}>
        {Object.entries(topics).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <button className="button" disabled={pending || video.busy || !hasContent}>{pending ? "Đang gửi…" : "Gửi duyệt"}</button>
    </div>
  </form>;
}

export function LikeArticle({ id, slug, liked, count, compact = false }: { id: string; slug: string; liked: boolean; count: number; compact?: boolean }) {
  const [state, action, pending] = useActionState(likeAction, {});
  return <form action={action} className={compact ? "feed-like" : undefined}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="slug" value={slug} />
    <input type="hidden" name="liked" value={liked ? "off" : "on"} />
    <button className={(compact ? "feed-action" : "button outline") + (liked ? " article-liked" : "")} aria-pressed={liked} disabled={pending}>
      <Heart size={19} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
      {compact ? liked ? "Đã thả tim" : "Thả tim" : liked ? "Đã thích" : "Thích"}
      {count > 0 && <span className="reaction-count">{count}</span>}
    </button>
    <Feedback state={state} />
  </form>;
}

export function CommentForm({ id, displayName, compact = false }: { id: string; displayName?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(commentAction, {});
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  useEffect(() => { if (state.message) setBody(""); }, [state]);
  return <form action={action} className={compact ? "form feed-comment-form" : "form"}>
    <input type="hidden" name="id" value={id} />
    <div className="trap" aria-hidden="true"><label>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label></div>
    {!displayName && <label className="field">Tên hiển thị<input name="name" required maxLength={60} placeholder="Tên của bạn"
      value={name} onChange={(event) => setName(event.target.value)} /></label>}
    <div className={compact ? "feed-comment-composer" : undefined}>
      <label className="field"><span className={compact ? "skip-visual" : undefined}>Nội dung bình luận</span>
        <textarea name="body" rows={compact ? 1 : 3} required maxLength={800} value={body}
          onChange={(event) => setBody(event.target.value)} placeholder={compact ? "Viết bình luận…" : "Viết câu hỏi hoặc chia sẻ của bạn"} />
      </label>
      <button className="button" disabled={pending || (compact && !body.trim())} aria-label={compact ? "Gửi bình luận" : undefined}>
        {compact ? <Send size={18} aria-hidden="true" /> : pending ? "Đang gửi…" : "Gửi bình luận"}
      </button>
    </div>
    <Feedback state={state} />
  </form>;
}

export function InvitePartnerForm({ partner }: { partner?: Partner }) {
  const [state, action, pending] = useActionState(invitePartnerAction, {});
  return <form action={action} className={partner ? "form compact-form" : "form"}>
    {partner ? <input type="hidden" name="resend" value={partner.user_id} /> : <>
      <div className="fields-grid">
        <label className="field">Email đối tác<input type="email" name="email" required maxLength={254} /></label>
        <label className="field">Tên hiển thị<input name="name" required maxLength={80} /></label>
      </div>
    </>}
    <Feedback state={state} />
    <button className={partner ? "button outline" : "button"} disabled={pending}>
      {pending ? "Đang gửi…" : partner ? "Gửi lại lời mời" : "Gửi thư mời"}
    </button>
  </form>;
}

export function PartnerStatusForm({ partner }: { partner: Partner }) {
  const [state, action, pending] = useActionState(partnerAccessAction, {});
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={partner.user_id} />
    <input type="hidden" name="active" value={partner.status === "active" ? "off" : "on"} />
    <Feedback state={state} />
    <button className="button outline" disabled={pending}>{partner.status === "active" ? "Tắt quyền đăng" : "Bật quyền đăng"}</button>
  </form>;
}

export function ModeratePostForm({ post }: { post: CommunityPost }) {
  const [state, action, pending] = useActionState(postDecisionAction, {});
  return <form action={action} className="form">
    <input type="hidden" name="id" value={post.id} />
    <input type="hidden" name="revision" value={post.revision} />
    {post.review_state === "pending" && <label className="field">Lý do cần sửa<textarea name="reason" rows={2} maxLength={500}
      placeholder="Điền khi trả bài cho đối tác" /></label>}
    <Feedback state={state} />
    <div className="product-actions">
      {post.review_state === "pending" && <>
        <button className="button" name="decision" value="approve" disabled={pending}>Duyệt bài</button>
        <button className="button outline" name="decision" value="return" disabled={pending}>Trả bài</button>
      </>}
      {post.approved && !post.hidden && <button className="button outline" name="decision" value={post.pinned ? "unpin" : "pin"} disabled={pending}>
        {post.pinned ? "Bỏ ghim" : "Ghim bài"}
      </button>}
      {post.approved && <button className="button outline" name="decision" value={post.hidden ? "restore" : "hide"} disabled={pending}>
        {post.hidden ? "Hiện lại" : "Ẩn bài"}
      </button>}
      <button className="button outline" name="decision" value="delete" disabled={pending}
        onClick={(event) => { if (!window.confirm("Xóa bài viết này khỏi Cộng đồng?")) event.preventDefault(); }}>Xóa bài</button>
    </div>
  </form>;
}

export function ModerateCommentForm({ comment }: { comment: CommunityComment }) {
  const [state, action, pending] = useActionState(commentDecisionAction, {});
  return <form action={action} className="form compact-form">
    <input type="hidden" name="id" value={comment.id} />
    <Feedback state={state} />
    <div className="product-actions">
      {comment.status !== "approved" && <button className="button" name="decision" value="approved" disabled={pending}>Duyệt bình luận</button>}
      {comment.status !== "hidden" && <button className="button outline" name="decision" value="hidden" disabled={pending}>Ẩn</button>}
      <button className="button outline" name="decision" value="deleted" disabled={pending}
        onClick={(event) => { if (!window.confirm("Xóa bình luận này khỏi bài viết?")) event.preventDefault(); }}>Xóa</button>
    </div>
  </form>;
}
