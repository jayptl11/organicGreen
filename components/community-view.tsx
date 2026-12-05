import Link from "next/link";
import { dateInVietnam } from "@/lib/catalog";
import { partnerProfilePath, postExcerpt, postImagePath, postLabel, postPath, postVideoPath, topics, type PostContent, type PublicPost } from "@/lib/community";

export function PostPhotos({ id, content, cover = false }: { id: string; content: PostContent; cover?: boolean }) {
  const images = cover ? content.images.slice(0, 1) : content.images;
  if (!images.length) return null;
  return <div className={"post-photos" + (images.length > 1 ? " multiple" : "")}>
    {images.map((file, index) => <figure key={file}>
      <img src={postImagePath(id, file)} alt={`${postLabel(content)} – ảnh ${index + 1}`} loading="lazy" />
      {file === "minh-hoa.webp" && <figcaption className="photo-label">Ảnh minh họa</figcaption>}
    </figure>)}
  </div>;
}

export function PostAuthor({ author, published, profile }: { author: string; published: string; profile?: string | null }) {
  return <div className="community-author"><span className="author-avatar" aria-hidden="true">
    {author.trim().split(/\s+/).slice(-2).map((name) => name[0]?.toUpperCase()).join("") || "ĐT"}
  </span>
    <div><strong>{profile ? <Link className="inline-link" href={partnerProfilePath(profile)}>{author}</Link> : author}</strong>
      <span className="dim">Đối tác · {dateInVietnam(published)}</span></div>
  </div>;
}

export function PublicPostCard({ post, featured = false, linkProfile = false }: { post: PublicPost; featured?: boolean; linkProfile?: boolean }) {
  const url = postPath(post.slug);
  const { content } = post;
  const hasMedia = content.images.length > 0 || content.video_file || content.video;
  const excerpt = postExcerpt(content.body, 430);
  return <article className={`feed-post ${featured ? "pinned-post" : "post-panel"}`} aria-label={postLabel(content)}>
    <div className="feed-copy">
      <PostAuthor author={post.author_name} published={post.published_at} profile={linkProfile ? post.author_id : null} />
      <span className={featured ? "kicker" : "tag"}>{post.content.images.includes("minh-hoa.webp") ? "Bài minh họa"
        : featured && post.pinned ? "Bài được ghim" : topics[post.content.topic]}</span>
      {content.title && <h2><Link href={url}>{content.title}</Link></h2>}
      {excerpt && <p className="feed-text">{content.body.length <= 430 ? content.body : excerpt}</p>}
    </div>
    {hasMedia && <div className="feed-media"><PostPhotos id={post.id} content={content} /><PostVideo id={post.id} content={content} /></div>}
    <div className="feed-actions"><Link className="inline-link" href={url}>Xem bài viết</Link></div>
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
