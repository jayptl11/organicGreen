"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { loadCommentReplies, ownCommentAction } from "@/app/community-actions";
import { dateInVietnam } from "@/lib/catalog";
import { postPath, type PublicComment, type PublicCommentThread } from "@/lib/community";
import { CommentForm } from "./community-forms";

function CommentBody({ comment }: { comment: PublicComment }) {
  return <>
    <div className="comment-bubble"><strong>{comment.display_name}</strong><p>{comment.body}</p></div>
    <time className="dim" dateTime={comment.created_at}>{dateInVietnam(comment.created_at)}</time>
  </>;
}

function CommentAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(-2).map(word => word[0]?.toUpperCase()).join("") || "TV";
  return <span className="comment-initial" aria-hidden="true">{initials}</span>;
}

function OwnCommentControls({ postId, comment, onChange }: { postId: string; comment: PublicComment; onChange: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(comment.body);
  const [state, action, pending] = useActionState(ownCommentAction, {});
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => { if (state.message) callback.current(state.message); }, [state]);
  return <form action={action} className="own-comment-controls" onSubmit={event => {
    if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "delete" &&
      !window.confirm("Xóa bình luận của bạn?")) event.preventDefault();
  }}>
    <input type="hidden" name="post_id" value={postId} /><input type="hidden" name="comment_id" value={comment.id} />
    {editing && <label className="field">Sửa bình luận<textarea name="body" required maxLength={800} value={body}
      onChange={event => setBody(event.target.value)} /></label>}
    <div className="comment-thread-actions">
      {editing && <button type="submit" name="intent" value="edit" className="link-button" disabled={pending || !body.trim()}>Gửi bản sửa</button>}
      <button type="button" className="link-button" onClick={() => setEditing(!editing)} disabled={pending}>{editing ? "Hủy" : "Sửa"}</button>
      {!editing && <button type="submit" name="intent" value="delete" className="link-button danger-link" disabled={pending}>Xóa</button>}
    </div>
    {state.error && <p role="alert">{state.error}</p>}
  </form>;
}

function ReplyItem({ postId, reply }: { postId: string; reply: PublicComment }) {
  const [notice, setNotice] = useState("");
  return notice ? <li className="comment-change-notice" role="status">{notice}</li> :
    <li><CommentAvatar name={reply.display_name} /><div><CommentBody comment={reply} />
      {reply.owned && <OwnCommentControls postId={postId} comment={reply} onChange={setNotice} />}</div></li>;
}

function CommentThread({ postId, slug, comment, displayName, returnPath }: {
  postId: string; slug: string; comment: PublicCommentThread; displayName?: string; returnPath?: string;
}) {
  const [composing, setComposing] = useState(false);
  const [composerOpened, setComposerOpened] = useState(false);
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState<PublicComment[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const attemptedOffset = useRef(0);
  const anchor = `binh-luan-${comment.id}`;
  const repliesId = `${anchor}-phan-hoi`;

  async function load(start: number) {
    if (busy.current) return;
    busy.current = true;
    attemptedOffset.current = start;
    setLoading(true);
    setError("");
    try {
      const result = await loadCommentReplies(postId, comment.id, start);
      if (!result.replies) { setError(result.error || "Chưa tải được phản hồi."); return; }
      const incoming = result.replies;
      setReplies(current => {
        if (!start) return incoming;
        const seen = new Set(current.map(({ id }) => id));
        return [...current, ...incoming.filter(({ id }) => !seen.has(id))];
      });
      setOffset(start + incoming.length);
      setHasMore(result.hasMore);
    } catch { setError("Chưa tải được phản hồi. Vui lòng thử lại."); }
    finally { busy.current = false; setLoading(false); }
  }

  function afterReply() {
    setOpen(true);
    setSubmitted(true);
    void load(0);
  }

  const count = Math.max(comment.reply_count, replies.length);
  if (notice) return <li id={anchor} className="comment-change-notice" role="status">{notice}</li>;
  return <li id={anchor} className="comment-thread">
    <CommentAvatar name={comment.display_name} />
    <div className="comment-thread-main">
      <CommentBody comment={comment} />
      <div className="comment-thread-actions">
        {displayName ? <button type="button" className="link-button" aria-expanded={composing}
          onClick={() => { setComposerOpened(true); setComposing(current => !current); }}>{composing ? "Đóng ô trả lời" : "Trả lời"}</button> :
          <Link className="inline-link" href={{ pathname: "/cong-dong/dang-nhap",
            query: { next: (returnPath ?? postPath(slug)) + `#${anchor}` } }}>Trả lời</Link>}
        {(count > 0 || submitted || open) && <button type="button" className="link-button" aria-expanded={open}
          aria-controls={repliesId} onClick={() => { setOpen(!open); if (!open) void load(0); }}>
          {open ? "Ẩn phản hồi" : count ? `Xem ${count} phản hồi` : "Xem phản hồi"}
        </button>}
      </div>
      {comment.owned && <OwnCommentControls postId={postId} comment={comment} onChange={setNotice} />}
      {displayName && (composerOpened || open) && <div hidden={!composing && !open}>
        <CommentForm id={postId} slug={slug} displayName={displayName} parentId={comment.id} compact
          active={composing || open} composerVisible={composing} onSubmitted={afterReply}
          onPublished={reply => setReplies(current => current.some(item => item.id === reply.id) ? current : [reply, ...current])} />
      </div>}
      <div id={repliesId} hidden={!open}>
        {replies.length > 0 && <ul className="feed-comments-list comment-replies">
          {replies.map(reply => <ReplyItem key={reply.id} postId={postId} reply={reply} />)}
        </ul>}
        {loading && <p className="dim" role="status">Đang tải phản hồi…</p>}
        {error && <p role="alert" className="dim">{error}</p>}
        {error && <button className="link-button" type="button" disabled={loading} onClick={() => void load(attemptedOffset.current)}>Thử lại</button>}
        {!error && hasMore && <button className="link-button" type="button" disabled={loading} onClick={() => void load(offset)}>Xem thêm phản hồi</button>}
        {!error && submitted && !loading && <button className="link-button" type="button" onClick={() => void load(0)}>Cập nhật phản hồi</button>}
        {!error && !loading && !replies.length && <p className="dim">Chưa có phản hồi công khai.</p>}
      </div>
    </div>
  </li>;
}

export function ArticleCommentList({ postId, slug, comments, displayName, returnPath }: {
  postId: string; slug: string; comments: PublicCommentThread[]; displayName?: string; returnPath: string;
}) {
  const [arrived, setArrived] = useState<PublicCommentThread[]>([]);
  const ids = new Set(comments.map(comment => comment.id));
  const visible = [...arrived.filter(comment => !ids.has(comment.id)), ...comments];
  return <>
    <CommentForm id={postId} slug={slug} displayName={displayName}
      onPublished={comment => setArrived(current => current.some(item => item.id === comment.id) ? current : [comment, ...current])} />
    {visible.length ? <CommunityCommentThreads postId={postId} slug={slug} comments={visible}
      displayName={displayName} returnPath={returnPath} /> : <p className="dim">Chưa có bình luận công khai.</p>}
  </>;
}

export function CommunityCommentThreads({ postId, slug, comments, displayName, returnPath }: {
  postId: string; slug: string; comments: PublicCommentThread[]; displayName?: string; returnPath?: string;
}) {
  return <ul className="feed-comments-list community-comment-threads">
    {comments.map(comment => <CommentThread key={comment.id} postId={postId} slug={slug} comment={comment}
      displayName={displayName} returnPath={returnPath} />)}
  </ul>;
}
