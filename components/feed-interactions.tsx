"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { loadFeedComments } from "@/app/community-actions";
import { dateInVietnam } from "@/lib/catalog";
import { postPath, type PublicComment } from "@/lib/community";
import { CommentForm, LikeArticle } from "./community-forms";
import { ShareButton } from "./share-button";

function clipByWord(body: string, max = 430) {
  const clipped = body.slice(0, max);
  const boundary = clipped.lastIndexOf(" ");
  return (boundary > max / 2 ? clipped.slice(0, boundary) : clipped).trimEnd();
}

function commentInitials(name: string) {
  return name.trim().split(/\s+/).slice(-2).map((word) => word[0]?.toUpperCase()).join("") || "TV";
}

export function FeedText({ body }: { body: string }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = body.length > 430;
  const excerpt = canExpand ? clipByWord(body, 430) : body;
  return <div className="feed-text">
    <p>{canExpand && !expanded ? `${excerpt}…` : body}</p>
    {canExpand && <button type="button" className="link-button feed-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Thu gọn" : "Xem thêm"}
    </button>}
  </div>;
}

export function FeedInteractions({ id, slug, title, likes, commentsCount = 0, liked, displayName }: {
  id: string; slug: string; title: string; likes: number; commentsCount?: number; liked: boolean; displayName?: string;
}) {
  const panelId = useId();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setReady(true);
    return () => { if (refreshTimer.current) clearTimeout(refreshTimer.current); };
  }, []);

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

  function scheduleRefresh() {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => { void load(0); }, 2500);
  }

  const displayedCount = Math.max(commentsCount, comments.length);

  return <>
    <div className="feed-actions">
      <LikeArticle id={id} slug={slug} liked={liked} count={likes} compact />
      <button className="feed-action" type="button" disabled={!ready}
        aria-label={displayedCount > 0 ? `Bình luận, ${displayedCount} lượt` : "Bình luận"}
        aria-expanded={open} aria-controls={panelId} onClick={() => {
        setOpen(!open);
        if (!open && !loading) {
          setNextOffset(0);
          void load(0);
        }
      }}>
        <MessageCircle size={19} aria-hidden="true" />
        {displayedCount > 0 && <span className="reaction-count">{displayedCount}</span>}
      </button>
      <ShareButton title={title} publicUrl={postPath(slug)} compact />
    </div>
    <section className="feed-comments" id={panelId} hidden={!open} aria-label="Bình luận của bài viết">
      <CommentForm id={id} slug={slug} displayName={displayName} compact onSubmitted={scheduleRefresh} />
      {comments.length > 0 && <ul className="feed-comments-list">
        {comments.map((comment) => <li key={comment.id}>
          <span className="comment-initial" aria-hidden="true">{commentInitials(comment.display_name)}</span>
          <div><div className="comment-bubble"><strong>{comment.display_name}</strong><p>{comment.body}</p></div>
            <time className="dim" dateTime={comment.created_at}>{dateInVietnam(comment.created_at)}</time></div>
        </li>)}
      </ul>}
      {!comments.length && !loading && !error && <p className="dim">Chưa có bình luận công khai.</p>}
      {loading && <p className="dim" role="status">Đang tải bình luận…</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {(hasMore || error) && <button type="button" className="link-button feed-more" disabled={loading}
        onClick={() => void load(nextOffset)}>{error ? "Thử lại" : "Xem thêm bình luận"}</button>}
    </section>
  </>;
}
