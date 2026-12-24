import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { CommunityAccount } from "@/components/community-account";
import { CommunityComposer } from "@/components/community-composer";
import { PublicMasthead } from "@/components/public";
import { PublicPostCard } from "@/components/community-view";
import { adminWritePostPath, communityPageSize, topics, type Topic } from "@/lib/community";
import { likesByVisitor } from "@/lib/community-data";
import { readPublicCommunityFeed } from "@/lib/public-community-cache";
import { communityMemberSession } from "@/lib/community-auth";
import { param, type Query } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Cộng đồng",
  description: "Nhật ký trang trại, hỏi đáp và kinh nghiệm từ cộng đồng đối tác Organic Green.",
  alternates: { canonical: "/cong-dong" },
};

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const rawTopic = param(query, "chu-de");
  const topic = Object.hasOwn(topics, rawTopic) ? rawTopic as Topic : undefined;
  const searchTerm = param(query, "q").trim().slice(0, 120);
  const popular = param(query, "sap-xep") === "nhieu-tim";
  const page = Math.max(1, Math.min(10000, Number.parseInt(param(query, "trang"), 10) || 1));
  const member = communityMemberSession().catch(() => null);
  const url = (key = "", pageNumber = 1) => {
    const search = new URLSearchParams();
    if (key) search.set("chu-de", key);
    if (searchTerm) search.set("q", searchTerm);
    if (popular) search.set("sap-xep", "nhieu-tim");
    if (pageNumber > 1) search.set("trang", String(pageNumber));
    return "/cong-dong" + (search.size ? "?" + search : "");
  };
  return <div className="og-public og-community">
    <PublicMasthead title="Cộng đồng" crumbs={[[null, "Cộng đồng"]]}
      description="Nhật ký trang trại, hỏi đáp và kinh nghiệm từ thành viên Organic Green.">
      <Suspense fallback={null}><CommunityAccess member={member} /></Suspense>
    </PublicMasthead>
    <div className="og-public-wrap community-content">
      <section className="community-feed" aria-label="Bảng tin cộng đồng">
        {param(query, "quyen-dang") && <p className="form-message warning-message">Quyền đăng bài của tài khoản đang tạm dừng.</p>}
        {param(query, "ho-so") && <p className="form-message warning-message">Hồ sơ chưa sẵn sàng. Vui lòng thử lại sau.</p>}
        <Suspense fallback={null}><MemberComposer member={member} /></Suspense>
        <form className="community-search" action="/cong-dong">
          {topic && <input type="hidden" name="chu-de" value={topic} />}
          <label className="field">Tìm bài viết<input type="search" name="q" maxLength={120} defaultValue={searchTerm} /></label>
          <label className="field">Sắp xếp<select name="sap-xep" defaultValue={popular ? "nhieu-tim" : ""}>
            <option value="">Mới nhất</option><option value="nhieu-tim">Nhiều lượt thích</option>
          </select></label><button className="button outline">Áp dụng</button>
        </form>
        <nav className="filters og-public-segments" aria-label="Chủ đề cộng đồng">
          {[["", "Tất cả"], ...Object.entries(topics)].map(([key, label]) =>
            <Link className={"chip" + ((topic || "") === key ? " active" : "")} href={url(key)} key={key}
              aria-current={(topic || "") === key ? "true" : undefined}>{label}</Link>)}
        </nav>
        <Suspense fallback={<div className="empty" role="status">Đang tải bảng tin…</div>}>
          <CommunityPosts topic={topic} page={page} member={member} url={url} search={searchTerm} popular={popular} />
        </Suspense>
      </section>
      <aside className="community-side">
        <Suspense fallback={null}><MemberSidebar member={member} /></Suspense>
        <section className="sidebar-panel"><h2>Thức ăn chăn nuôi</h2><p>Tra cứu theo vật nuôi và giai đoạn nuôi.</p>
          <Link className="inline-link" href="/#chon-giai-phap">Tìm sản phẩm</Link></section>
      </aside>
    </div>
  </div>;
}

type MemberLookup = ReturnType<typeof communityMemberSession>;

async function CommunityAccess({ member }: { member: MemberLookup }) {
  const account = await member;
  if (account?.admin) return <>
    <Link className="button" href={adminWritePostPath}>Viết bài chính thức</Link>
    <CommunityAccount account={account} />
  </>;
  if (account) return <>{account.partner && <Link className="button" href="/cong-dong/viet-bai">Đăng bài mới</Link>}
    <CommunityAccount account={account} /></>;
  return <><Link className="button" href="/cong-dong/dang-nhap?next=/cong-dong">Đăng nhập</Link>
    <Link className="button outline" href="/cong-dong/dang-ky">Đăng ký</Link></>;
}

async function MemberComposer({ member }: { member: MemberLookup }) {
  return (await member)?.partner ? <CommunityComposer id={randomUUID()} /> : null;
}

async function MemberSidebar({ member }: { member: MemberLookup }) {
  const account = await member;
  return account ? <section className="sidebar-panel community-member-sidebar"><h2>Xin chào, {account.displayName}</h2>
    <div className="profile-links">
      {account.partner && <Link className="button" href="/cong-dong/viet-bai">Đăng bài mới</Link>}
      {account.admin ? <Link className="button outline" href="/quan-tri">Về Quản trị</Link> :
        <Link className="button outline" href="/cong-dong/ho-so">Hồ sơ của tôi</Link>}
    </div></section> :
    <section className="sidebar-panel"><h2>Tham gia cộng đồng</h2>
      <p>Đăng nhập hoặc đăng ký để bình luận và đăng bài chia sẻ.</p></section>;
}

async function CommunityPosts({ topic, page, member, url, search, popular }: {
  topic?: Topic; page: number; member: MemberLookup; url: (topic?: string, page?: number) => string; search: string; popular: boolean;
}) {
  const rows = await readPublicCommunityFeed(topic, page, search, popular).catch(() => null);
  if (!rows) return <div className="empty"><p>Chưa tải được bảng tin.</p><a className="inline-link" href={url(topic, page)}>Tải lại trang</a></div>;
  const posts = rows.slice(0, communityPageSize);
  const viewerName = member.then(account => account?.displayName);
  const viewer = Promise.all([viewerName, likesByVisitor(posts.map(({ id }) => id)).catch(() => new Set<string>())])
    .then(([displayName, likes]) => ({ displayName, likes }));
  return <>
    {posts.length ? posts.map(post => <PublicPostCard key={post.id} post={post} featured={post.pinned && !popular && !search && page === 1} viewer={viewer} />)
      : <div className="empty"><h2>Chưa có bài viết</h2><p>{topic || page > 1 ? "Xem các bài ở chủ đề khác." : "Bài viết sẽ xuất hiện sau khi được duyệt."}</p>
        {(topic || page > 1) && <Link className="inline-link" href="/cong-dong">Xem bảng tin</Link>}</div>}
    {(page > 1 || rows.length > communityPageSize) && <nav className="filters pager" aria-label="Trang bảng tin">
      {page > 1 && <Link className="chip" href={url(topic, page - 1)}>← Trang trước</Link>}
      <span className="og-page-count">Trang {page}</span>
      {rows.length > communityPageSize && <Link className="chip" href={url(topic, page + 1)}>Trang sau →</Link>}
    </nav>}
  </>;
}
