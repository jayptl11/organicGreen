import Link from "next/link";
import { Suspense } from "react";
import { dateInVietnam } from "@/lib/catalog";
import { partnerProfilePath, postImagePath, postLabel, postPath, postVideoPath, topics, type PostContent, type PublicPost } from "@/lib/community";
import { FeedInteractions, FeedText } from "./feed-interactions";

export function PostPhotos({ id, content, cover = false }: { id: string; content: PostContent; cover?: boolean }) {
  const images = cover ? content.images.slice(0, 1) : content.images;
  if (!images.length) return null;
  return <div className={"post-photos" + (images.length > 1 ? " multiple" : "")}>
    {images.map((file, index) => <figure key={file}>
      <img src={postImagePath(id, file)} alt={`${postLabel(content)} – ảnh ${index + 1}`} loading="lazy" />
    </figure>)}
  </div>;
}

export function PostAuthor({ author, published, profile, permalink, generated }: {
  author: string; published: string; profile?: string | null; permalink?: string; generated?: boolean;
}) {
  const date = dateInVietnam(published);
  return <div className="community-author"><span className="author-avatar" aria-hidden="true">
    {author.trim().split(/\s+/).slice(-2).map((name) => name[0]?.toUpperCase()).join("") || "ĐT"}
  </span>
    <div><strong>{profile ? <Link className="inline-link" href={partnerProfilePath(profile)}>{author}</Link> : author}</strong>
      <span className="dim">{generated ? "Có AI hỗ trợ" : "Đối tác"} · {permalink ? <Link className="post-permalink" href={permalink}><time dateTime={published}>{date}</time></Link> : date}</span></div>
  </div>;
}

type FeedViewer = { likes: Set<string>; canComment: boolean };

async function ViewerAuthor({ post, viewer }: { post: PublicPost; viewer: Promise<string | undefined> }) {
  return <PostAuthor author={post.author_name} published={post.published_at} profile={await viewer ? post.author_id : null}
    permalink={postPath(post.slug)} generated={post.content.ai_generated} />;
}

async function ViewerInteractions({ post, viewer }: { post: PublicPost; viewer: Promise<FeedViewer> }) {
  const { likes, canComment } = await viewer;
  return <FeedInteractions id={post.id} slug={post.slug} likes={post.likes} liked={likes.has(post.id)} canComment={canComment} />;
}

export function PublicPostCard({ post, featured = false, liked = false, displayName, viewer, viewerName }: {
  post: PublicPost; featured?: boolean; liked?: boolean; displayName?: string;
  viewer?: Promise<FeedViewer>; viewerName?: Promise<string | undefined>;
}) {
  const url = postPath(post.slug);
  const { content } = post;
  const hasMedia = content.images.length > 0 || content.video_file || content.video;
  return <article className="feed-post" aria-label={postLabel(content)}>
    <div className="feed-copy">
      {viewerName ? <Suspense fallback={<PostAuthor author={post.author_name} published={post.published_at} permalink={url} generated={content.ai_generated} />}>
        <ViewerAuthor post={post} viewer={viewerName} />
      </Suspense> : <PostAuthor author={post.author_name} published={post.published_at} profile={displayName ? post.author_id : null}
        permalink={url} generated={content.ai_generated} />}
      <span className="tag">{post.content.images.includes("minh-hoa.webp") ? "Bài minh họa"
        : featured && post.pinned ? "Bài được ghim" : topics[post.content.topic]}</span>
      {content.title && <h2><Link href={url}>{content.title}</Link></h2>}
      {content.body && <FeedText body={content.body} />}
    </div>
    {hasMedia && <div className="feed-media"><PostPhotos id={post.id} content={content} /><PostVideo id={post.id} content={content} /></div>}
    {viewer ? <Suspense fallback={<div className="feed-actions" aria-hidden="true"><span className="feed-action">Thả tim</span><span className="feed-action">Bình luận</span></div>}>
      <ViewerInteractions post={post} viewer={viewer} />
    </Suspense> : <FeedInteractions id={post.id} slug={post.slug} likes={post.likes} liked={liked} canComment={Boolean(displayName)} />}
  </article>;
}

export function PostVideo({ id, content, preview = false }: { id: string; content: PostContent; preview?: boolean }) {
  if (content.video_file) return <video className="post-video-player" src={postVideoPath(id, content.video_file)} controls playsInline
    preload={preview ? "metadata" : "none"} aria-label="Video đính kèm">Trình duyệt này chưa phát được video.</video>;
  const url = content.video;
  if (!url || !url.startsWith("https://")) return null;
  return <p className="post-video"><a href={url} className="inline-link" rel="noopener noreferrer" target="_blank">
    Xem video gốc <span aria-hidden="true">↗</span>
  </a></p>;
}
