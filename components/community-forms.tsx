"use client";

import { useActionState, useEffect, useOptimistic, useRef, useState } from "react";
import { Eye, EyeOff, Heart, LoaderCircle, Send } from "lucide-react";
import Link from "next/link";
import {
  acceptInviteAction, adminSendPartnerResetAction, changePartnerPasswordAction, commentAction, commentDecisionAction,
  deleteOwnPostAction, invitePartnerAction, likeAction, partnerAccessAction, partnerLoginAction, postDecisionAction,
  readCommentPublications, readOwnPendingComments, requestPartnerResetAction, reviewPartnerApplicationAction, registerCommunityAction,
  type CommentSubmission, type CommunityState,
} from "@/app/community-actions";
import { postPath, type CommunityComment, type CommunityPost, type Partner, type PartnerApplication, type PublicComment, type PublicCommentThread } from "@/lib/community";
import { registrationEmailPattern, registrationPhonePattern } from "@/lib/community-registration";

const inviteStorageKey = "og_partner_invite_token";

function Feedback({ state }: { state: CommunityState }) {
  return <>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    {state.inviteLink && <a className="inline-link" href={state.inviteLink}>Mở liên kết thử ↗</a>}
  </>;
}

function PasswordInput({
  label, name, autoComplete, minLength, maxLength = 256, value, onChange, hint,
}: {
  label: string; name: string; autoComplete: string; minLength?: number; maxLength?: number;
  value?: string; onChange?: (value: string) => void; hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return <label className="field">
    {label}
    <span className="password-input-wrap">
      <input
        type={visible ? "text" : "password"}
        name={name}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        maxLength={maxLength}
        {...(value !== undefined ? { value, onChange: (event) => onChange?.(event.target.value) } : {})}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </span>
    {hint && <small>{hint}</small>}
  </label>;
}

export function PartnerLoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(partnerLoginAction, {});
  const [email, setEmail] = useState("");
  return <form action={action} className="form">
    {next && <input type="hidden" name="next" value={next} />}
    <label className="field">Email<input type="email" name="email" autoComplete="username" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <PasswordInput label="Mật khẩu" name="password" autoComplete="current-password" />
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
  </form>;
}

export function PartnerForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [state, action, pending] = useActionState(requestPartnerResetAction, {});
  return <form action={action} className="form">
    <label className="field">Email<input type="email" name="email" autoComplete="email" required maxLength={254}
      value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang gửi…" : "Gửi liên kết đặt lại mật khẩu"}</button>
  </form>;
}

export function PartnerChangePasswordForm() {
  const [state, action, pending] = useActionState(changePartnerPasswordAction, {});
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  useEffect(() => {
    if (state.message) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [state]);
  return <form action={action} className="form">
    <PasswordInput label="Mật khẩu hiện tại" name="current_password" autoComplete="current-password"
      value={currentPassword} onChange={setCurrentPassword} />
    <PasswordInput label="Mật khẩu mới" name="new_password" autoComplete="new-password" minLength={10} maxLength={72}
      value={newPassword} onChange={setNewPassword} hint="Tối thiểu 10 ký tự." />
    <PasswordInput label="Xác nhận mật khẩu mới" name="confirm_password" autoComplete="new-password" minLength={10} maxLength={72}
      value={confirmPassword} onChange={setConfirmPassword} />
    <Feedback state={state} />
    <button className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Đổi mật khẩu"}</button>
  </form>;
}

type RegistrationDraft = { name: string; fullName: string; email: string; phone: string };

export function PartnerRegistrationForm({ next }: { next?: string }) {
  const [draft, setDraft] = useState<RegistrationDraft>({ name: "", fullName: "", email: "", phone: "" });
  const [version, reset] = useState(0);
  return <RegistrationSteps key={version} next={next} draft={draft} onDraftChange={setDraft}
    onReset={() => reset(current => current + 1)} />;
}

function RegistrationSteps({ next, draft, onDraftChange, onReset }: {
  next?: string; draft: RegistrationDraft;
  onDraftChange: (draft: RegistrationDraft) => void; onReset: () => void;
}) {
  const [state, action, pending] = useActionState(registerCommunityAction, {});
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (state.message || !state.verificationEmail) setOtp("");
    if (!state.verificationEmail) {
      setPassword("");
      setConfirmPassword("");
    }
  }, [state]);

  if (state.verificationEmail) return <form key="verify" action={action} className="form">
    <input type="hidden" name="email" value={state.verificationEmail} />
    <input type="hidden" name="next" value={next} />
    <input type="hidden" name="name" value={draft.name} />
    <input type="hidden" name="full_name" value={draft.fullName} />
    <input type="hidden" name="phone" value={draft.phone} />
    <p className="dim">Nhập mã 6 chữ số gửi đến <strong>{state.verificationEmail}</strong> và tạo mật khẩu cho tài khoản Cộng đồng. Mã có hiệu lực trong 5 phút.</p>
    <label className="field">Mã xác thực<input name="otp" inputMode="numeric" autoComplete="one-time-code"
      pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={event => setOtp(event.target.value)} /></label>
    <PasswordInput label="Mật khẩu" name="password" autoComplete="new-password" minLength={10} maxLength={72}
      hint="Tối thiểu 10 ký tự." value={password} onChange={setPassword} />
    <PasswordInput label="Xác nhận mật khẩu" name="confirm_password" autoComplete="new-password" minLength={10} maxLength={72}
      value={confirmPassword} onChange={setConfirmPassword} />
    <Feedback state={state} />
    <button className="button" name="intent" value="verify" disabled={pending}>{pending ? "Đang tạo tài khoản…" : "Xác thực và tạo tài khoản"}</button>
    <div className="partner-access-links">
      <button type="submit" className="link-button" name="intent" value="resend" formNoValidate disabled={pending}>Gửi lại mã</button>
      <button type="button" className="link-button" onClick={onReset} disabled={pending}>Dùng email khác</button>
    </div>
  </form>;
  return <form key="send" action={action} className="form">
    <input type="hidden" name="next" value={next} />
    <label className="field">Họ và tên<input name="full_name" autoComplete="name" required maxLength={100}
      value={draft.fullName} onChange={event => onDraftChange({ ...draft, fullName: event.target.value })} /></label>
    <label className="field">Tên hiển thị<input name="name" autoComplete="nickname" required maxLength={60}
      value={draft.name} onChange={event => onDraftChange({ ...draft, name: event.target.value })} />
      <small>Tên xuất hiện khi bạn bình luận.</small>
    </label>
    <label className="field">Email<input type="email" name="email" autoComplete="email" required maxLength={254}
      pattern={registrationEmailPattern} title="Ví dụ ten@example.com" placeholder="ten@example.com"
      value={draft.email} onChange={event => onDraftChange({ ...draft, email: event.target.value })} /></label>
    <label className="field">Số điện thoại<input type="tel" name="phone" autoComplete="tel" required maxLength={25}
      pattern={registrationPhonePattern}
      value={draft.phone} onChange={event => onDraftChange({ ...draft, phone: event.target.value })} />
      <small>Dùng số Việt Nam, bắt đầu bằng 0 hoặc +84.</small>
    </label>
    <p className="dim">Họ tên, email và số điện thoại được lưu riêng trong tài khoản.</p>
    <label hidden>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label>
    <p className="dim">Xem <Link className="inline-link" href="/chinh-sach-bao-mat">chính sách bảo mật</Link> về cách sử dụng thông tin đăng ký.</p>
    <Feedback state={state} />
    <button className="button" name="intent" value="send" disabled={pending}>{pending ? "Đang gửi…" : "Gửi mã xác thực"}</button>
  </form>;
}

export function PartnerApplicationReviewForm({ id, status, hasPartner, displayName }: Pick<PartnerApplication, "id" | "status"> & {
  hasPartner: boolean; displayName?: string;
}) {
  const [state, action, pending] = useActionState(reviewPartnerApplicationAction, {});
  const target = displayName ? `"${displayName}"` : "đăng ký này";
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={id} />
    <div className="partner-admin-actions">
      {status === "pending" && <>
        <button className="button" name="decision" value="approved" disabled={pending}
          onClick={(event) => { if (!window.confirm(`Duyệt ${target} và gửi email mời kích hoạt tài khoản?`)) event.preventDefault(); }}>
          Duyệt và mời
        </button>
        <button className="button outline" name="decision" value="declined" disabled={pending}
          onClick={(event) => { if (!window.confirm(`Từ chối đăng ký của ${target}?`)) event.preventDefault(); }}>
          Từ chối
        </button>
      </>}
      {status === "declined" && !hasPartner && (
        <button className="button outline" name="decision" value="reapprove" disabled={pending}
          onClick={(event) => { if (!window.confirm(`Duyệt lại ${target} và gửi email mời kích hoạt?`)) event.preventDefault(); }}>
          Duyệt lại và mời
        </button>
      )}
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
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const searchParams = new URLSearchParams(window.location.search);
    const token = hashParams.get("token_hash") || searchParams.get("token_hash");
    const type = hashParams.get("type") || searchParams.get("type");
    if (token && type && ["invite", "recovery"].includes(type)) {
      const parsed = { token, type };
      try { window.sessionStorage.setItem(inviteStorageKey, JSON.stringify(parsed)); } catch {}
      setInvite(parsed);
      if (window.location.hash || window.location.search) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      return;
    }
    try {
      const saved = window.sessionStorage.getItem(inviteStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { token?: string; type?: string };
        if (parsed.token && parsed.type && ["invite", "recovery"].includes(parsed.type)) {
          setInvite({ token: parsed.token, type: parsed.type });
          return;
        }
      }
    } catch {}
    setInvite(null);
  }, []);

  if (invite === undefined) return <p className="dim">Đang kiểm tra liên kết…</p>;
  if (!invite || state.linkInvalid) {
    return <div className="form">
      <p className="form-message error-message" role="alert">{state.error || "Liên kết không có sẵn. Hãy mở liên kết trong email hoặc yêu cầu liên kết mới."}</p>
      <div className="product-actions">
        {invite?.type === "invite" ? <Link className="button outline" href="/lien-he">Liên hệ để gửi lại thư mời</Link> :
          <Link className="button" href="/cong-dong/quen-mat-khau">Yêu cầu liên kết mới</Link>}
      </div>
    </div>;
  }
  const isRecovery = invite.type === "recovery";
  return <form action={action} className="form" onSubmit={() => {
    try { window.sessionStorage.removeItem(inviteStorageKey); } catch {}
  }}>
    <input type="hidden" name="token" value={invite.token} />
    <input type="hidden" name="type" value={invite.type} />
    <PasswordInput label="Mật khẩu mới" name="password" autoComplete="new-password" minLength={10} maxLength={72}
      value={password} onChange={setPassword} hint="Nhập ít nhất 10 ký tự." />
    <PasswordInput label="Xác nhận mật khẩu" name="confirm_password" autoComplete="new-password" minLength={10} maxLength={72}
      value={confirmPassword} onChange={setConfirmPassword} />
    <Feedback state={state} />
    <button className="button" disabled={pending}>
      {pending ? "Đang xác nhận…" : isRecovery ? "Đặt lại mật khẩu và đăng nhập" : "Đặt mật khẩu và đăng nhập"}
    </button>
  </form>;
}

export function LikeArticle({ id, slug, liked, count, compact = false, signedIn = false }: {
  id: string; slug: string; liked: boolean; count: number; compact?: boolean; signedIn?: boolean;
}) {
  const [state, action, pending] = useActionState(likeAction, {});
  const [optimistic, setOptimistic] = useOptimistic({ liked, count });
  const nextLiked = !optimistic.liked;
  if (!signedIn) return <Link className={compact ? "feed-action" : "button outline"}
    href={{ pathname: "/cong-dong/dang-nhap", query: { next: postPath(slug) } }}
    aria-label="Đăng nhập để thả tim">
    <Heart size={19} aria-hidden="true" />{count > 0 && <span className="reaction-count">{count}</span>}
  </Link>;
  return <form action={(formData) => {
    setOptimistic({ liked: nextLiked, count: Math.max(0, optimistic.count + (nextLiked ? 1 : -1)) });
    action(formData);
  }} className={compact ? "feed-like" : undefined}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="slug" value={slug} />
    <input type="hidden" name="liked" value={optimistic.liked ? "off" : "on"} />
    <button className={(compact ? "feed-action" : "button outline") + (optimistic.liked ? " article-liked" : "")}
      aria-label={`${optimistic.liked ? "Bỏ thả tim" : "Thả tim"}${optimistic.count > 0 ? `, ${optimistic.count} lượt` : ""}`}
      aria-pressed={optimistic.liked} disabled={pending}>
      <Heart size={19} fill={optimistic.liked ? "currentColor" : "none"} aria-hidden="true" />
      {optimistic.count > 0 && <span className="reaction-count">{optimistic.count}</span>}
    </button>
    {state.error && <p className="form-message error-message feed-like-error" role="alert">{state.error}</p>}
  </form>;
}

export function CommentLoginPrompt({ slug }: { slug: string }) {
  return <p className="dim"><Link className="inline-link" href={{
    pathname: "/cong-dong/dang-nhap", query: { next: postPath(slug) + "#binh-luan" },
  }}>Đăng nhập</Link> để bình luận.</p>;
}

function PrivateComment({ name, body, status }: { name: string; body: string; status: string }) {
  return <li className="private-comment">
    <div className="comment-bubble"><strong>{name}</strong><p>{body}</p></div>
    <small className="private-comment-status" role="status">
      {status !== "unavailable" && <LoaderCircle className="private-comment-spinner" size={15} aria-hidden="true" />}
      {status === "sending" ? "Đang gửi" : status === "unavailable" ? "Không được công khai" : "Chờ duyệt · Chỉ bạn thấy"}
    </small>
  </li>;
}

type PrivateCommentEntry = PublicComment & { status: "pending" | "unavailable" };

export function CommentForm({ id, slug, displayName, parentId, compact = false, active = true, composerVisible = true, onSubmitted, onPublished }: {
  id: string; slug: string; displayName?: string; parentId?: string; compact?: boolean;
  active?: boolean; composerVisible?: boolean;
  onSubmitted?: () => void; onPublished?: (comment: PublicCommentThread) => void;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState("");
  const [drafts, setDrafts] = useState<PrivateCommentEntry[]>([]);
  const submitLock = useRef(false);
  const callbacks = useRef({ onSubmitted, onPublished });
  callbacks.current = { onSubmitted, onPublished };
  const [state, action, pending] = useActionState(async (previous: CommentSubmission, form: FormData) => {
    const submitted = String(form.get("body") ?? "").trim();
    try {
      const result = await commentAction(previous, form);
      if (result.commentId && displayName) {
        const item: PrivateCommentEntry = { id: result.commentId, display_name: displayName, body: submitted,
          created_at: new Date().toISOString(), status: "pending" };
        setDrafts(current => current.some(comment => comment.id === item.id) ? current : [item, ...current]);
      }
      if (result.message) {
        setBody(current => current.trim() === submitted ? "" : current);
        callbacks.current.onSubmitted?.();
      }
      return result;
    } catch {
      return { error: "Chưa gửi được bình luận. Nội dung vẫn ở ô nhập để bạn thử lại." };
    } finally {
      submitLock.current = false;
      setSending("");
    }
  }, {});

  useEffect(() => {
    if (!displayName || !active) return;
    let stopped = false;
    void readOwnPendingComments(id, parentId ?? null).then(rows => {
      if (!stopped && rows.length) setDrafts(current => {
        const ids = new Set(current.map(comment => comment.id));
        return [...current, ...rows.filter(comment => !ids.has(comment.id)).map(comment => ({ ...comment, status: "pending" as const }))];
      });
    }).catch(() => {});
    return () => { stopped = true; };
  }, [active, displayName, id, parentId]);

  const watchKey = drafts.filter(comment => comment.status === "pending").map(comment => comment.id).join(",");
  useEffect(() => {
    if (!active || !watchKey) return;
    const ids = watchKey.split(",");
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    let offset = 0;
    async function check() {
      const outcomes = document.hidden ? [] : await readCommentPublications(id, ids.slice(offset, offset + 10)).catch(() => []);
      if (stopped) return;
      offset = offset + 10 < ids.length ? offset + 10 : 0;
      if (outcomes.length) {
        const settled = new Map(outcomes.map(outcome => [outcome.id, outcome.status]));
        for (const outcome of outcomes) {
          if (outcome.status === "published") callbacks.current.onPublished?.(outcome.comment);
        }
        setDrafts(current => current.flatMap<PrivateCommentEntry>(comment => settled.get(comment.id) === "published" ? [] :
          [{ ...comment, status: settled.get(comment.id) === "unavailable" ? "unavailable" : comment.status }]));
        return;
      }
      timer = setTimeout(check, document.hidden || Date.now() - started >= 30000 ? 6000 : 2000);
    }
    timer = setTimeout(check, 800);
    return () => { stopped = true; clearTimeout(timer); };
  }, [active, id, watchKey]);
  const reply = Boolean(parentId);
  const sendLabel = reply ? "Gửi phản hồi" : "Gửi bình luận";
  if (!displayName) return <CommentLoginPrompt slug={slug} />;
  return <>
    {(sending || drafts.length > 0) && <ul className="private-comments-list" aria-label="Bình luận đang gửi và chờ duyệt của bạn">
      {sending && <PrivateComment name={displayName} body={sending} status="sending" />}
      {drafts.map(comment => <PrivateComment key={comment.id} name={comment.display_name} body={comment.body} status={comment.status} />)}
    </ul>}
    {composerVisible && <form action={action} className={compact ? "form feed-comment-form" : "form"} onSubmit={event => {
      if (submitLock.current || !body.trim()) { event.preventDefault(); return; }
      submitLock.current = true;
      setSending(body.trim());
    }}>
    <input type="hidden" name="id" value={id} />
    {parentId && <input type="hidden" name="parent_id" value={parentId} />}
    <div className="trap" aria-hidden="true"><label>Website<input name="company_site" tabIndex={-1} autoComplete="off" /></label></div>
    {!reply && <p className="dim comment-identity">Bình luận với tên: <strong>{displayName}</strong></p>}
    <div className={compact ? "feed-comment-composer" : "article-comment-composer"}>
      <label className="field"><span className={compact ? "skip-visual" : undefined}>{reply ? "Nội dung phản hồi" : "Nội dung bình luận"}</span>
        <textarea name="body" rows={compact ? 1 : 3} required maxLength={800} value={body}
          onChange={(event) => setBody(event.target.value)} placeholder={reply ? "Viết câu trả lời…" : compact ? "Viết bình luận…" : "Viết câu hỏi hoặc chia sẻ của bạn"} />
      </label>
      <button className="button" disabled={pending || !body.trim()} aria-label={compact ? sendLabel : undefined}>
        {compact ? <Send size={18} aria-hidden="true" /> : pending ? "Đang gửi…" : sendLabel}
      </button>
    </div>
    <div className="comment-form-meta"><small>Bình luận công khai sau khi được duyệt.</small><small>{body.length}/800</small></div>
    {!pending && <Feedback state={state.commentId ? {} : state} />}
    </form>}
  </>;
}

export function DeleteOwnPostForm({ id, revision, pendingOnly }: { id: string; revision: number; pendingOnly: boolean }) {
  const [state, action, pending] = useActionState(deleteOwnPostAction, {});
  const label = pendingOnly ? "Rút bài" : "Xóa bài";
  const prompt = pendingOnly
    ? "Rút và xóa bài đang chờ duyệt này?"
    : "Xóa vĩnh viễn bài viết này khỏi Cộng đồng?";
  return <form action={action} className="inline-action-form">
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <button type="submit" className="link-button danger-link" disabled={pending}
      onClick={(event) => { if (!window.confirm(prompt)) event.preventDefault(); }}>
      {pending ? "Đang xóa…" : label}
    </button>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
  </form>;
}

export function InvitePartnerForm({ partner }: { partner?: Partner }) {
  const [state, action, pending] = useActionState(invitePartnerAction, {});
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  useEffect(() => {
    if (state.message) { setEmail(""); setName(""); }
  }, [state]);
  return <form action={action} className={partner ? "form compact-form" : "form"}>
    {partner ? <input type="hidden" name="resend" value={partner.user_id} /> : <>
      <div className="fields-grid">
        <label className="field">Email đối tác<input type="email" name="email" required maxLength={254}
          value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label className="field">Tên hiển thị<input name="name" required maxLength={80}
          value={name} onChange={(event) => setName(event.target.value)} /></label>
      </div>
    </>}
    <Feedback state={state} />
    <button className={partner ? "button outline" : "button"} disabled={pending}>
      {pending ? "Đang gửi…" : partner ? "Gửi lại lời mời" : "Gửi thư mời"}
    </button>
  </form>;
}

export function AdminResetPartnerForm({ partner }: { partner: Partner }) {
  const [state, action, pending] = useActionState(adminSendPartnerResetAction, {});
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={partner.user_id} />
    <Feedback state={state} />
    <button className="button outline" disabled={pending}
      onClick={(event) => { if (!window.confirm(`Gửi email đặt lại mật khẩu cho "${partner.display_name}" (${partner.email})?`)) event.preventDefault(); }}>
      {pending ? "Đang gửi…" : "Gửi đặt lại mật khẩu"}
    </button>
  </form>;
}

export function PartnerStatusForm({ partner }: { partner: Partner }) {
  const [state, action, pending] = useActionState(partnerAccessAction, {});
  const disabling = partner.status === "active";
  return <form className="form compact-form" action={action}>
    <input type="hidden" name="id" value={partner.user_id} />
    <input type="hidden" name="active" value={disabling ? "off" : "on"} />
    <Feedback state={state} />
    <button className="button outline" disabled={pending}
      onClick={(event) => {
        if (disabling && !window.confirm(`Tắt quyền đăng bài của "${partner.display_name}"? Đối tác sẽ không thể đăng nhập hay gửi bài mới.`)) {
          event.preventDefault();
        }
      }}>
      {disabling ? "Tắt quyền đăng" : "Bật quyền đăng"}
    </button>
  </form>;
}

export function ModeratePostForm({ post, hasUnsavedAIEdit = false }: { post: CommunityPost; hasUnsavedAIEdit?: boolean }) {
  const [state, action, pending] = useActionState(postDecisionAction, {});
  const [reason, setReason] = useState("");
  useEffect(() => { if (state.message) setReason(""); }, [state]);
  return <form action={action} className="form">
    <input type="hidden" name="id" value={post.id} />
    <input type="hidden" name="revision" value={post.revision} />
    {post.review_state === "pending" && <label className="field">Lý do cần sửa<textarea name="reason" rows={2} maxLength={500}
      value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Điền khi trả bài cho đối tác" /></label>}
    <Feedback state={state} />
    <div className="product-actions">
      {post.review_state === "pending" && <>
        <button className="button" name="decision" value="approve" disabled={pending}
          onClick={(event) => {
            if (hasUnsavedAIEdit && !window.confirm("Bạn đang có nội dung sửa bài AI chưa lưu. Nếu bấm Duyệt ngay, hệ thống sẽ đăng bản chưa sửa. Vẫn tiếp tục?")) {
              event.preventDefault();
            }
          }}>Duyệt bài</button>
        <button className="button outline" name="decision" value="return" disabled={pending}>Trả bài</button>
      </>}
      {post.approved && !post.hidden && <button className="button outline" name="decision" value={post.pinned ? "unpin" : "pin"} disabled={pending}>
        {post.pinned ? "Bỏ ghim" : "Ghim bài"}
      </button>}
      {post.approved && <button className="button outline" name="decision" value={post.hidden ? "restore" : "hide"} disabled={pending}
        onClick={(event) => {
          if (!post.hidden && !window.confirm("Ẩn bài viết này khỏi Cộng đồng công khai?")) event.preventDefault();
        }}>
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
    <input type="hidden" name="revision" value={comment.revision ?? 0} />
    <Feedback state={state} />
    <div className="product-actions">
      {comment.status !== "approved" && <button className="button" name="decision" value="approved" disabled={pending}>Duyệt bình luận</button>}
      {comment.status !== "hidden" && <button className="button outline" name="decision" value="hidden" disabled={pending}
        onClick={(event) => { if (!window.confirm("Ẩn bình luận này khỏi bài viết?")) event.preventDefault(); }}>Ẩn</button>}
      <button className="button outline" name="decision" value="deleted" disabled={pending}
        onClick={(event) => { if (!window.confirm("Xóa bình luận này khỏi bài viết?")) event.preventDefault(); }}>Xóa</button>
    </div>
  </form>;
}
