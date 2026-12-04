"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  acceptInviteAction, commentAction, commentDecisionAction, invitePartnerAction, likeAction, partnerAccessAction,
  partnerLoginAction, postDecisionAction, submitPostAction, type CommunityState,
} from "@/app/community-actions";
import { postImagePath, topics, type CommunityComment, type CommunityPost, type Partner, type PostContent } from "@/lib/community";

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

export function PostEditor({ id, revision, initial }: { id: string; revision: number; initial: PostContent | null }) {
  const [state, action, pending] = useActionState(submitPostAction, {});
  const [title, setTitle] = useState(initial?.title || "");
  const [body, setBody] = useState(initial?.body || "");
  const [topic, setTopic] = useState(initial?.topic || "");
  const [video, setVideo] = useState(initial?.video || "");
  const [bytesError, setBytesError] = useState("");
  return <form action={action} className="form community-form" onSubmit={(event) => {
    const form = new FormData(event.currentTarget);
    const files = form.getAll("images").filter((file): file is File => file instanceof File && file.size > 0);
    const retained = form.getAll("keep_image");
    const total = files.reduce((sum, file) => sum + file.size, 0)
      + retained.reduce((sum, file) => sum + (initial?.image_sizes?.[String(file)] || 0), 0);
    const invalid = files.length + retained.length > 3 || total > 3 * 1024 * 1024 ||
      files.some((file) => file.size > 2 * 1024 * 1024);
    if (invalid) {
      event.preventDefault();
      setBytesError("Chọn tối đa 3 ảnh, mỗi ảnh tối đa 2 MB và tổng dung lượng tối đa 3 MB.");
    } else setBytesError("");
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <label className="field">Chủ đề<select name="topic" value={topic} onChange={(event) => setTopic(event.target.value as keyof typeof topics)} required>
      <option value="">Chọn chủ đề</option>
      {Object.entries(topics).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
    </select></label>
    <label className="field">Tiêu đề<input name="title" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)}
      placeholder="Ví dụ Một buổi sáng ở khu úm gà" /></label>
    <label className="field">Nội dung<textarea name="body" required rows={8} maxLength={6000} value={body}
      onChange={(event) => setBody(event.target.value)} placeholder="Chia sẻ việc bạn đã làm hoặc câu hỏi muốn trao đổi." /></label>
    {initial?.images.length ? <fieldset className="retained-images">
      <legend>Ảnh đã đính kèm</legend>
      {initial.images.map((file, index) => <label key={file}>
        <img src={postImagePath(id, file)} alt={"Ảnh " + (index + 1)} />
        <span><input type="checkbox" name="keep_image" value={file} defaultChecked /> Giữ ảnh {index + 1}</span>
      </label>)}
    </fieldset> : null}
    <label className="field">Ảnh đính kèm<input type="file" name="images" multiple accept="image/png,image/jpeg,image/webp"
      onChange={() => setBytesError("")} /><small>Tối đa 3 ảnh và tổng 3 MB. PNG, JPEG hoặc WebP. Mỗi ảnh tối đa 2 MB.</small></label>
    <details className="community-video-field" open={initial?.video ? true : undefined}>
      <summary>Thêm video từ mạng xã hội</summary>
      <label className="field">Video từ YouTube, Facebook hoặc TikTok<input name="video" type="text" inputMode="url" maxLength={600} value={video}
        onChange={(event) => setVideo(event.target.value)} placeholder="Dán liên kết video" />
        <small>Mở video, chọn Chia sẻ rồi chọn Sao chép liên kết.</small></label>
    </details>
    {bytesError && <p className="form-message error-message" role="alert">{bytesError}</p>}
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi duyệt"} <span aria-hidden="true">→</span></button>
  </form>;
}

export function LikeArticle({ id, slug, liked, count }: { id: string; slug: string; liked: boolean; count: number }) {
  const [state, action, pending] = useActionState(likeAction, {});
  return <form action={action}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="slug" value={slug} />
    <input type="hidden" name="liked" value={liked ? "off" : "on"} />
    <button className={"button outline" + (liked ? " article-liked" : "")} aria-pressed={liked} disabled={pending}>
      <span aria-hidden="true">{liked ? "♥" : "♡"}</span> {liked ? "Đã thích" : "Thích"}{count ? " · " + count : ""}
    </button>
    <Feedback state={state} />
  </form>;
}

export function CommentForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(commentAction, {});
  return <form action={action} className="form">
    <input type="hidden" name="id" value={id} />
    <div className="trap" aria-hidden="true"><label>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label></div>
    <label className="field">Tên hiển thị<input name="name" required maxLength={60} placeholder="Tên của bạn" /></label>
    <label className="field">Nội dung bình luận<textarea name="body" rows={3} required maxLength={800} placeholder="Viết câu hỏi hoặc chia sẻ của bạn" /></label>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi bình luận"}</button>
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
