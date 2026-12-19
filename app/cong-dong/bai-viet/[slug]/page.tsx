import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MessageCircle } from "lucide-react";
import { Breadcrumb } from "@/components/public";
import { CommentForm, LikeArticle } from "@/components/community-forms";
import { CommunityCommentThreads } from "@/components/community-comment-threads";
import { PostAuthor, PostPhotos, PostVideo } from "@/components/community-view";
import { ShareButton } from "@/components/share-button";
import { communityPost, likedByVisitor, publishedComments, withOwnComments } from "@/lib/community-data";
import { communityMemberSession } from "@/lib/community-auth";
import { postExcerpt, postImagePath, postLabel, postPath, topics } from "@/lib/community";
import { param, type Query } from "@/lib/catalog";

const getPost = cache(communityPost);
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return { title: "Bài viết không có sẵn", robots: { index: false } };
  const title = postLabel(post.content);
  const description = postExcerpt(post.content.body, 150) || title;
  return {
    title,
    description,
    alternates: { canonical: postPath(post.slug) },
    openGraph: { title, description, type: "article", publishedTime: post.published_at,
      images: post.content.images.length ? [postImagePath(post.id, post.content.images[0])] : ["/assets/trang-trai.webp"] },
  };
}

export default async function CommunityArticle({ params, searchParams }: Props) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const query = await searchParams;
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "binh-luan"), 10) || 1));
  const [liked, comments, member] = await Promise.all([
    likedByVisitor(post.id).catch(() => false),
    publishedComments(post.id, (page - 1) * 20, 21),
    communityMemberSession().catch(() => null),
  ]);
  const content = post.content;
  const title = postLabel(content);
  const profileId = !content.ai_generated && post.author_id && post.author_id !== "organic-green-ai" ? post.author_id : null;
  const totalComments = post.comments ?? comments.slice(0, 20).reduce((total, comment) => total + 1 + comment.reply_count, 0);
  const visibleComments = await withOwnComments(post.id, comments.slice(0, 20), member?.id);
  return <article className="og-public og-article">
    <header className="og-article-heading">
      <div className="og-public-wrap">
        <Breadcrumb items={[["/cong-dong", "Cộng đồng"], [null, topics[content.topic]]]} />
        <span className="tag">{topics[content.topic]}</span>
        <h1 className={!content.title ? "skip-visual" : undefined}>{title}</h1>
        <PostAuthor author={post.author_name} published={post.published_at} profile={profileId}
          avatar={post.author_avatar} generated={content.ai_generated} />
      </div>
    </header>
    {content.images.length > 0 && <div className="og-public-wrap og-article-media"><PostPhotos id={post.id} content={content} /></div>}
    <div className="og-public-wrap community-article og-article-body">
      {content.body && <p className="post-body">{content.body}</p>}
      <PostVideo id={post.id} content={content} preview />
      <div className="product-actions article-actions">
        <LikeArticle id={post.id} slug={post.slug} liked={liked} count={post.likes} signedIn={Boolean(member)} />
        <a className="button outline" href="#binh-luan" aria-label={totalComments > 0 ? `Bình luận, ${totalComments} lượt` : "Bình luận"}>
          <MessageCircle size={19} aria-hidden="true" />
          {totalComments > 0 && <span className="reaction-count">{totalComments}</span>}
        </a>
        <ShareButton title={title} publicUrl={postPath(post.slug)} iconOnly />
      </div>
      <section className="detail-panel comments-panel" id="binh-luan">
        <h2>Bình luận{totalComments > 0 ? ` (${totalComments})` : ""}</h2>
        <CommentForm id={post.id} slug={post.slug} displayName={member?.displayName} />
        {comments.length ? <CommunityCommentThreads postId={post.id} slug={post.slug} comments={visibleComments}
          displayName={member?.displayName} returnPath={postPath(post.slug) + (page > 1 ? `?binh-luan=${page}` : "")} /> :
          <p className="dim">Chưa có bình luận công khai.</p>}
        {(page > 1 || comments.length > 20) && <nav className="filters pager" aria-label="Trang bình luận">
          {page > 1 && <Link className="chip" href={postPath(post.slug) + "?binh-luan=" + (page - 1) + "#binh-luan"}>← Trang trước</Link>}
          <span className="og-page-count">Trang {page}</span>
          {comments.length > 20 && <Link className="chip" href={postPath(post.slug) + "?binh-luan=" + (page + 1) + "#binh-luan"}>Trang sau →</Link>}
        </nav>}
      </section>
    </div>
  </article>;
}
