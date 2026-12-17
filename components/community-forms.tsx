"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Heart, Send } from "lucide-react";
import Link from "next/link";
import {
  acceptInviteAction, commentAction, commentDecisionAction, invitePartnerAction, likeAction, partnerAccessAction,
  partnerLoginAction, postDecisionAction, registerCommunityAction, reviewPartnerApplicationAction, type CommunityState,
} from "@/app/community-actions";
import { postPath, type CommunityComment, type CommunityPost, type Partner, type PartnerApplication } from "@/lib/community";

function Feedback({ state }: { state: CommunityState }) {
  return <>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    {state.inviteLink && <a className="inline-link" href={state.inviteLink}>Mở lời mời thử ↗</a>}
  </>;
}

export function PartnerLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(partnerLoginAction, {});
  return <form action={action} className="form">
    <input type="hidden" name="next" value={next} />
    <label className="field">Email<input type="email" name="email" autoComplete="username" required maxLength={254} /></label>
    <label className="field">Mật khẩu<input type="password" name="password" autoComplete="current-password" required maxLength={256} /></label>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
  </form>;
}

export function PartnerRegistrationForm({ next }: { next?: string }) {
  const [version, reset] = useState(0);
  return <RegistrationSteps key={version} next={next} onReset={() => reset(version + 1)} />;
}

function RegistrationSteps({ next, onReset }: { next?: string; onReset: () => void }) {
  const [state, action, pending] = useActionState(registerCommunityAction, {});
  if (state.verificationEmail) return <form key="verify" action={action} className="form">
    <input type="hidden" name="email" value={state.verificationEmail} />
    <input type="hidden" name="next" value={next} />
    <p className="dim">Nhập mã xác thực đã gửi đến <strong>{state.verificationEmail}</strong>.</p>
    <label className="field">Mã xác thực<input name="otp" inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6}" maxLength={6} required /></label>
    <Feedback state={state} />
    <button className="button" name="intent" value="verify" disabled={pending}>{pending ? "Đang xử lý…" : "Xác thực và đăng nhập"}</button>
    <div className="partner-access-links">
      <button type="submit" className="link-button" name="intent" value="resend" formNoValidate disabled={pending}>Gửi lại mã</button>
      <button type="button" className="link-button" onClick={onReset} disabled={pending}>Dùng email khác</button>
    </div>
  </form>;
  return <form key="send" action={action} className="form">
    <input type="hidden" name="next" value={next} />
    <label className="field">Tên hiển thị<input name="name" autoComplete="nickname" required maxLength={60} /></label>
    <label className="field">Email<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
    <label className="field">Mật khẩu<input type="password" name="password" autoComplete="new-password" required minLength={10} maxLength={72} /></label>
    <label hidden>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label>
    <p className="dim">Xem <Link className="inline-link" href="/chinh-sach-bao-mat">chính sách bảo mật</Link> về cách sử dụng thông tin đăng ký.</p>
    <Feedback state={state} />
    <button className="button" name="intent" value="send" disabled={pending}>{pending ? "Đang gửi…" : "Gửi mã xác thực"}</button>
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

export function CommentLoginPrompt({ slug }: { slug: string }) {
  return <p className="dim"><Link className="inline-link" href={{
    pathname: "/cong-dong/dang-nhap", query: { next: postPath(slug) + "#binh-luan" },
  }}>Đăng nhập</Link> để bình luận.</p>;
}

export function CommentForm({ id, compact = false }: { id: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(commentAction, {});
  const [body, setBody] = useState("");
  useEffect(() => { if (state.message) setBody(""); }, [state]);
  return <form action={action} className={compact ? "form feed-comment-form" : "form"}>
    <input type="hidden" name="id" value={id} />
    <div className="trap" aria-hidden="true"><label>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label></div>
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
