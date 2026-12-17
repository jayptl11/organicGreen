"use client";

import { useEffect, useId, useState } from "react";
import { MessageCircle } from "lucide-react";
import { loadFeedComments } from "@/app/community-actions";
import { dateInVietnam } from "@/lib/catalog";
import type { PublicComment } from "@/lib/community";
import { CommentForm, CommentLoginPrompt, LikeArticle } from "./community-forms";

export function FeedText({ body }: { body: string }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = body.length > 430;
  const excerpt = body.slice(0, 430).trimEnd();
  return <div className="feed-text">
    <p>{canExpand && !expanded ? `${excerpt}…` : body}</p>
    {canExpand && <button type="button" className="link-button feed-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Thu gọn" : "Xem thêm"}
    </button>}
  </div>;
}

export function FeedInteractions({ id, slug, likes, liked, canComment = false }: {
  id: string; slug: string; likes: number; liked: boolean; canComment?: boolean;
}) {
  const panelId = useId();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setReady(true), []);

  async function load(offset: number) {
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await loadFeedComments(id, offset);
      if (result.error || !result.comments) {
        setError(result.error || "Chưa tải được bình luận. Vui lòng thử lại.");
        return;
      }
      const page = result.comments;
      setComments((existing) => {
        if (!offset) return page;
        const visible = new Set(existing.map(({ id }) => id));
        return [...existing, ...page.filter(({ id }) => !visible.has(id))];
      });
      setNextOffset(offset + page.length);
      setHasMore(result.hasMore);
    } catch {
      setError("Chưa tải được bình luận. Vui lòng thử lại.");
    } finally { setLoading(false); }
  }

  return <>
    <div className="feed-actions">
      <LikeArticle id={id} slug={slug} liked={liked} count={likes} compact />
      <button className="feed-action" type="button" disabled={!ready} aria-expanded={open} aria-controls={panelId} onClick={() => {
        setOpen(!open);
        if (!open && !loading) {
          setNextOffset(0);
          void load(0);
        }
      }}><MessageCircle size={19} aria-hidden="true" /> Bình luận</button>
    </div>
    <section className="feed-comments" id={panelId} hidden={!open} aria-label="Bình luận của bài viết">
        {comments.length > 0 && <ul className="feed-comments-list">
          {comments.map((comment) => <li key={comment.id}>
            <span className="comment-initial" aria-hidden="true">{comment.display_name.trim().slice(0, 1).toUpperCase()}</span>
            <div><div className="comment-bubble"><strong>{comment.display_name}</strong><p>{comment.body}</p></div>
              <time className="dim" dateTime={comment.created_at}>{dateInVietnam(comment.created_at)}</time></div>
          </li>)}
        </ul>}
        {!comments.length && !loading && !error && <p className="dim">Chưa có bình luận công khai.</p>}
        {loading && <p className="dim" role="status">Đang tải bình luận…</p>}
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        {(hasMore || error) && <button type="button" className="link-button feed-more" disabled={loading}
          onClick={() => void load(nextOffset)}>{error ? "Thử lại" : "Xem thêm bình luận"}</button>}
        {canComment ? <CommentForm id={id} compact /> : <CommentLoginPrompt slug={slug} />}
    </section>
  </>;
}
