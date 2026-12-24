import Link from "next/link";
import { Suspense } from "react";
import { Heart, MessageCircle, Share2 } from "lucide-react";
import { dateInVietnam } from "@/lib/catalog";
import {
  partnerAvatarPath, partnerProfilePath, postImagePath, postLabel, postPath, postVideoPath, topics,
  type PostContent, type PublicPost,
} from "@/lib/community";
import { FeedInteractions, FeedText } from "./feed-interactions";
import { PhotoGallery } from "./photo-gallery";

export function PostPhotos({ id, content, cover = false, eager = false }: { id: string; content: PostContent; cover?: boolean; eager?: boolean }) {
  const images = cover ? content.images.slice(0, 1) : content.images;
  if (!images.length) return null;
  const label = postLabel(content);
  return <PhotoGallery eager={eager} photos={images.map((file, index) => ({
    src: postImagePath(id, file),
    alt: `${label} – ảnh ${index + 1}`,
  }))} />;
}

export function PostAuthor({ author, published, profile, avatar, permalink, generated, official }: {
  author: string; published: string; profile?: string | null; avatar?: string | null; permalink?: string; generated?: boolean; official?: boolean;
}) {
  const date = dateInVietnam(published);
  const avatarSrc = profile && avatar ? partnerAvatarPath(profile, avatar) : "";
  const initials = author.trim().split(/\s+/).slice(-2).map((name) => name[0]?.toUpperCase()).join("") || "ĐT";
  return <div className="community-author">
    {avatarSrc ? (
      <img className="author-avatar author-avatar-img" src={avatarSrc} alt="" width={35} height={35} loading="lazy" />
    ) : (
      <span className="author-avatar" aria-hidden="true">{initials}</span>
    )}
    <div>
      <strong>{profile ? <Link className="inline-link" href={partnerProfilePath(profile)}>{author}</Link> : author}</strong>
      <span className="dim">
        {official ? "Bài chính thức" : generated ? "Có AI hỗ trợ" : "Thành viên"} · {permalink ? <Link className="post-permalink" href={permalink}><time dateTime={published}>{date}</time></Link> : date}
      </span>
    </div>
  </div>;
}

type FeedViewer = { likes: Set<string>; displayName?: string };

async function ViewerInteractions({ post, viewer }: { post: PublicPost; viewer: Promise<FeedViewer> }) {
  const { likes, displayName } = await viewer;
  return <FeedInteractions id={post.id} slug={post.slug} title={postLabel(post.content)} likes={post.likes}
    commentsCount={post.comments ?? 0} liked={likes.has(post.id)} displayName={displayName} />;
}

export function PublicPostCard({ post, featured = false, liked = false, displayName, viewer }: {
  post: PublicPost; featured?: boolean; liked?: boolean; displayName?: string;
  viewer?: Promise<FeedViewer>; viewerName?: Promise<string | undefined>;
}) {
  const url = postPath(post.slug);
  const { content } = post;
  const hasMedia = content.images.length > 0 || content.video_file || content.video;
  const profileId = !content.ai_generated && post.author_id && post.author_id !== "organic-green-ai" ? post.author_id : null;
  return <article className="feed-post" aria-label={postLabel(content)}>
    <div className="feed-copy">
      <PostAuthor author={post.author_name} published={post.published_at} profile={profileId}
        avatar={post.author_avatar} permalink={url} generated={content.ai_generated} official={content.official} />
      <div className="feed-tags">
        {featured && post.pinned && <span className="tag status-pinned">Bài được ghim</span>}
        <span className="tag">{post.content.images.includes("minh-hoa.webp") ? "Bài minh họa" : topics[post.content.topic]}</span>
      </div>
      {content.title ? (
        <h2><Link href={url}>{content.title}</Link></h2>
      ) : null}
      {content.body && <FeedText body={content.body} />}
      {!content.title && <p className="feed-detail-link-row"><Link className="inline-link feed-detail-link" href={url}>Xem chi tiết bài viết</Link></p>}
    </div>
    {hasMedia && <div className="feed-media"><PostPhotos id={post.id} content={content} /><PostVideo id={post.id} content={content} /></div>}
    {viewer ? <Suspense fallback={<div className="feed-actions" aria-hidden="true">
      <span className="feed-action"><Heart size={19} /></span>
      <span className="feed-action"><MessageCircle size={19} /></span>
      <span className="feed-action"><Share2 size={18} /></span>
    </div>}>
      <ViewerInteractions post={post} viewer={viewer} />
    </Suspense> : <FeedInteractions id={post.id} slug={post.slug} title={postLabel(content)} likes={post.likes}
      commentsCount={post.comments ?? 0} liked={liked} displayName={displayName} />}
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
