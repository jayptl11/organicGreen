import Link from "next/link";
import { dateInVietnam } from "@/lib/catalog";
import { postExcerpt, postImagePath, postPath, topics, type PostContent, type PublicPost } from "@/lib/community";

export function PostPhotos({ id, content, cover = false }: { id: string; content: PostContent; cover?: boolean }) {
  const images = cover ? content.images.slice(0, 1) : content.images;
  if (!images.length) return null;
  return <div className={"post-photos" + (images.length > 1 ? " multiple" : "")}>
    {images.map((file, index) => <figure key={file}>
      <img src={postImagePath(id, file)} alt={content.title + " — ảnh " + (index + 1)} loading="lazy" />
      {file === "minh-hoa.webp" && <figcaption className="photo-label">Ảnh minh họa</figcaption>}
    </figure>)}
  </div>;
}

export function PostAuthor({ author, published }: { author: string; published: string }) {
  return <div className="community-author"><span className="author-avatar" aria-hidden="true">
    {author.trim().split(/\s+/).slice(-2).map((name) => name[0]?.toUpperCase()).join("") || "ĐT"}
  </span>
    <div><strong>{author}</strong><span className="dim">Đối tác · {dateInVietnam(published)}</span></div>
  </div>;
}

export function PublicPostCard({ post, featured = false }: { post: PublicPost; featured?: boolean }) {
  const url = postPath(post.slug);
  return <article className={featured ? "pinned-post" : "post-panel"}>
    <div className="feed-copy">
      <span className={featured ? "kicker" : "tag"}>{post.content.images.includes("minh-hoa.webp") ? "Bài minh họa"
        : featured && post.pinned ? "Bài được ghim" : topics[post.content.topic]}</span>
      <h2><Link href={url}>{post.content.title}</Link></h2>
      <p className="dim">{postExcerpt(post.content.body)}</p>
      <PostAuthor author={post.author_name} published={post.published_at} />
      <Link className="inline-link" href={url}>Đọc bài</Link>
    </div>
    <PostPhotos id={post.id} content={post.content} cover />
  </article>;
}

export function PostVideo({ url }: { url: string | null }) {
  if (!url || !url.startsWith("https://")) return null;
  return <p className="post-video"><a href={url} className="inline-link" rel="noopener noreferrer" target="_blank">
    Xem video gốc <span aria-hidden="true">↗</span>
  </a></p>;
}
