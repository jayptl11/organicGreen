import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  CommentDecision, CommunityComment, CommunityPost, Partner, PartnerApplication, PartnerApplicationInput, PartnerProfile,
  PostContent, PostDecision, ProfileFields, PublicComment, PublicCommentThread, PublicPost, Topic,
} from "./community";

const directory = join(process.cwd(), ".local", "community");
const demoPartner = "00000000-0000-4000-8000-000000000101";
const demoPost = "00000000-0000-4000-8000-000000000102";
export const demoPartnerEmail = "doitac@example.test";
export const demoIllustration = "minh-hoa.webp";
const state = globalThis as typeof globalThis & { ogCommunityLocal?: DatabaseSync };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const now = () => new Date().toISOString();

function passwordHash(password: string, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(password, salt, 48).toString("hex");
}

function equal(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function db() {
  if (state.ogCommunityLocal) return state.ogCommunityLocal;
  mkdirSync(directory, { recursive: true });
  const database = new DatabaseSync(join(directory, "community.sqlite"));
  database.exec(`
    pragma busy_timeout = 5000;
    pragma journal_mode = WAL;
    create table if not exists partners (
      user_id text primary key, email text not null unique, display_name text not null,
      status text not null, password text, invite_hash text, invite_expires integer
    );
    create table if not exists partner_applications (
      id text primary key, email text not null unique, display_name text not null,
      phone text not null, farm_name text not null, status text not null default 'pending',
      created_at text not null, reviewed_at text
    );
    create table if not exists posts (
      id text primary key, author_id text not null, slug text not null unique, approved text, pending text,
      review_state text not null default 'pending', review_reason text, revision integer not null default 1,
      hidden integer not null default 0, pinned integer not null default 0,
      published_at text, updated_at text not null, reviewed_at text, reviewed_by text
    );
    create unique index if not exists single_pin on posts (pinned) where pinned = 1;
    create table if not exists comments (
      id text primary key, post_id text not null, guest_key text not null, display_name text not null, body text not null,
      status text not null default 'pending', created_at text not null, reviewed_at text, reviewed_by text
    );
    create table if not exists likes (
      post_id text not null, guest_key text not null, primary key (post_id, guest_key)
    );
  `);
  const partnerColumns = new Set(database.prepare("pragma table_info(partners)").all().map(({ name }) => name));
  for (const [column, definition] of Object.entries({ farm_name: "text not null default ''", bio: "text not null default ''",
    avatar_file: "text", profile_hidden: "integer not null default 0" })) {
    if (!partnerColumns.has(column)) database.exec(`alter table partners add column ${column} ${definition}`);
  }
  if (!database.prepare("pragma table_info(comments)").all().some(({ name }) => name === "parent_id")) {
    database.exec("alter table comments add column parent_id text references comments(id)");
  }
  if (!database.prepare("pragma table_info(comments)").all().some(({ name }) => name === "revision")) {
    database.exec("alter table comments add column revision integer not null default 0");
  }
  if (!database.prepare("pragma table_info(posts)").all().some(({ name }) => name === "admin_author_id")) {
    database.exec("alter table posts add column admin_author_id text");
  }
  database.exec("create index if not exists comments_replies on comments(parent_id, status, created_at desc, id)");
  database.prepare(`insert into partners (user_id, email, display_name, status)
    values (?, ?, 'Đối tác minh họa', 'active') on conflict (user_id) do nothing`).run(demoPartner, demoPartnerEmail);
  const example: PostContent = {
    title: "Một buổi sáng ở khu úm gà", topic: "nhat-ky",
    body: "Sáng nay mình ghi lại vài góc trong khu úm để cuối tuần cả đội cùng xem. Mỗi lần đi một vòng, mình thường chụp cùng một góc và thêm ngày vào tên ảnh.\n\nMọi người dùng sổ giấy hay thư mục ảnh để bàn giao giữa các ca?",
    images: [demoIllustration], image_sizes: { [demoIllustration]: 233228 }, video: null,
  };
  // The fixture is initialized once and stays editable in subsequent demo runs.
  database.prepare(`insert into posts (id, author_id, slug, approved, review_state, published_at, updated_at, pinned)
    select ?, ?, 'mot-buoi-sang-o-khu-um', ?, 'approved', ?, ?, 1 where not exists (select 1 from posts)
    on conflict (id) do nothing`).run(demoPost, demoPartner, JSON.stringify(example), now(), now());
  state.ogCommunityLocal = database;
  return database;
}

function transaction<T>(operation: (database: DatabaseSync) => T) {
  const database = db();
  database.exec("begin immediate");
  try {
    const result = operation(database);
    database.exec("commit");
    return result;
  } catch (error) {
    database.exec("rollback");
    throw error;
  }
}

function unpack(row: Record<string, unknown>): CommunityPost {
  return {
    ...row,
    approved: row.approved ? JSON.parse(String(row.approved)) : null,
    pending: row.pending ? JSON.parse(String(row.pending)) : null,
    hidden: Boolean(row.hidden), pinned: Boolean(row.pinned),
  } as CommunityPost;
}

export function localPartners() {
  return db().prepare("select user_id, email, display_name, status from partners order by display_name").all()
    .map((row) => ({ ...row }) as Partner);
}

export function localApplyAsPartner(input: PartnerApplicationInput) {
  transaction((database) => {
    if (database.prepare("select 1 from partners where email = ?").get(input.email)) return;
    const existing = database.prepare("select id, status from partner_applications where email = ?").get(input.email) as { id: string; status: string } | undefined;
    if (existing) {
      if (existing.status === "declined") {
        database.prepare(`update partner_applications set display_name = ?, phone = ?, farm_name = ?, status = 'pending',
          created_at = ?, reviewed_at = null where id = ? and status = 'declined'`)
          .run(input.display_name, input.phone, input.farm_name, now(), existing.id);
      }
      return;
    }
    database.prepare(`insert into partner_applications (id, email, display_name, phone, farm_name, created_at)
      values (?, ?, ?, ?, ?, ?)`)
      .run(randomUUID(), input.email, input.display_name, input.phone, input.farm_name, now());
  });
}

export function localPartnerApplications() {
  return db().prepare(`select id, display_name, email, phone, farm_name, status, created_at from partner_applications
    order by reviewed_at is not null, created_at desc limit 100`).all() as PartnerApplication[];
}

export function localReviewPartnerApplication(id: string, status: "approved" | "declined", retry: boolean, allowDeclined = false) {
  if (retry) return db().prepare("select * from partner_applications where id = ? and status = 'approved'").get(id) as PartnerApplication | undefined;
  const fromStatus = allowDeclined ? "status in ('pending', 'declined')" : "status = 'pending'";
  return db().prepare(`update partner_applications set status = ?, reviewed_at = ? where id = ? and ${fromStatus}
    returning id, display_name, email, phone, farm_name, status, created_at`).get(status, now(), id) as PartnerApplication | undefined;
}

export function localPartner(id: string) {
  return (db().prepare("select user_id, email, display_name, status from partners where user_id = ?").get(id) as Partner | undefined) || null;
}

export function localPartnerProfile(id: string) {
  const row = db().prepare("select user_id, email, display_name, status, farm_name, bio, avatar_file, profile_hidden from partners where user_id = ?").get(id);
  return row ? { ...row, profile_hidden: Boolean(row.profile_hidden) } as PartnerProfile : null;
}

export function localSaveProfile(id: string, profile: ProfileFields, previous: string | null, admin: boolean, hidden?: boolean) {
  const change = db().prepare(`update partners set display_name = ?, farm_name = ?, bio = ?, avatar_file = ?,
    profile_hidden = coalesce(?, profile_hidden) where user_id = ? and avatar_file is ? and (? = 1 or status = 'active')`)
    .run(profile.display_name, profile.farm_name, profile.bio, profile.avatar_file, hidden === undefined ? null : Number(hidden), id, previous, Number(admin));
  return Boolean(change.changes);
}

export function localCommunityProfileImage(id: string, file: string) {
  return join(directory, "avatars", id, file);
}

export function localCommunityVideo(author: string, id: string, file: string) {
  return join(directory, "videos", author, id, file);
}

export function localInvite(email: string, name: string, farmName = "", resend = false) {
  const token = randomBytes(32).toString("hex");
  transaction((database) => {
    const current = database.prepare("select user_id, status from partners where email = ?").get(email);
    if (current && (!resend || current.status !== "invited")) throw new Error("PARTNER_EXISTS");
    const values = [digest(token), Date.now() + 24 * 60 * 60 * 1000] as const;
    if (current) database.prepare("update partners set invite_hash = ?, invite_expires = ? where user_id = ?").run(...values, String(current.user_id));
    else database.prepare(`insert into partners (user_id, email, display_name, farm_name, status, invite_hash, invite_expires)
      values (?, ?, ?, ?, 'invited', ?, ?)`).run(randomUUID(), email, name, farmName, ...values);
  });
  return token;
}

export function localAcceptInvite(token: string, password: string, type: "invite" | "recovery" = "invite") {
  return transaction((database) => {
    const hash = digest(token);
    const allowed = type === "recovery" ? "status in ('invited', 'active')" : "status = 'invited'";
    const row = database.prepare(`select user_id from partners where invite_hash = ? and invite_expires > ? and ${allowed}`).get(hash, Date.now());
    if (!row) return null;
    const id = String(row.user_id);
    database.prepare("update partners set status = 'active', password = ?, invite_hash = null, invite_expires = null where user_id = ?").run(passwordHash(password), id);
    return id;
  });
}

export function localPartnerResetToken(lookup: { email?: string; id?: string }) {
  const token = randomBytes(32).toString("hex");
  return transaction((database) => {
    const row = lookup.id
      ? database.prepare("select user_id, status from partners where user_id = ? and status = 'active'").get(lookup.id)
      : database.prepare("select user_id, status from partners where email = ? and status = 'active'").get(lookup.email || "");
    if (!row) return null;
    database.prepare("update partners set invite_hash = ?, invite_expires = ? where user_id = ?")
      .run(digest(token), Date.now() + 24 * 60 * 60 * 1000, String(row.user_id));
    return token;
  });
}

export function localChangePartnerPassword(id: string, currentPassword: string, newPassword: string) {
  return transaction((database) => {
    const row = database.prepare("select email, password from partners where user_id = ? and status = 'active'").get(id);
    if (!row) return false;
    const stored = typeof row.password === "string" ? row.password : null;
    const ok = stored ? equal(passwordHash(currentPassword, stored.split(":")[0]), stored)
      : String(row.email) === demoPartnerEmail && currentPassword === process.env.OG_DEMO_PASSWORD;
    if (!ok) return false;
    database.prepare("update partners set password = ? where user_id = ?").run(passwordHash(newPassword), id);
    return true;
  });
}

export function localPartnerLogin(email: string, password: string) {
  const row = db().prepare("select user_id, password from partners where email = ? and status = 'active'").get(email);
  if (!row) return null;
  const stored = typeof row.password === "string" ? row.password : null;
  const ok = stored ? equal(passwordHash(password, stored.split(":")[0]), stored)
    : email === demoPartnerEmail && password === process.env.OG_DEMO_PASSWORD;
  return ok ? String(row.user_id) : null;
}

export function localSetPartner(id: string, active: boolean) {
  const previous = active ? "disabled" : "active";
  const result = db().prepare("update partners set status = ? where user_id = ? and status = ?")
    .run(active ? "active" : "disabled", id, previous);
  if (!result.changes) throw new Error("PARTNER_CHANGED");
}

export function localPosts(author?: string) {
  const sql = "select * from posts where review_state <> 'deleted'";
  const rows = author
    ? db().prepare(sql + " and author_id = ? order by updated_at desc").all(author)
    : db().prepare(sql + " order by updated_at desc").all();
  return rows.map(unpack);
}

export function localPost(id: string) {
  const row = db().prepare("select * from posts where id = ?").get(id);
  return row ? unpack(row) : null;
}

const visible = "approved is not null and hidden = 0 and review_state <> 'deleted'";

export function localFeed({ slug, topic, author, offset, limit, search, popular }: {
  slug?: string; topic?: Topic; author?: string; offset: number; limit: number; search?: string; popular?: boolean;
}) {
  const filters = [visible];
  const args: (string | number)[] = [];
  if (slug) { filters.push("p.slug = ?"); args.push(slug); }
  if (topic) { filters.push("json_extract(p.approved, '$.topic') = ?"); args.push(topic); }
  if (author) { filters.push("p.author_id = ?"); args.push(author); }
  if (search) { filters.push("instr(lower(coalesce(json_extract(p.approved, '$.title'), '') || ' ' || coalesce(json_extract(p.approved, '$.body'), '')), lower(?)) > 0"); args.push(search); }
  const rows = db().prepare(`select p.id, p.slug, p.approved as content, p.published_at, p.pinned,
    coalesce(a.display_name,'Organic Green') as author_name,
    case when a.status = 'active' and not a.profile_hidden then a.user_id end as author_id,
    case when a.status = 'active' and not a.profile_hidden then a.avatar_file end as author_avatar,
    (select count(*) from likes l where l.post_id = p.id) as likes,
    (select count(*) from comments c where c.post_id = p.id and c.status = 'approved'
      and (c.parent_id is null or exists (select 1 from comments parent where parent.id=c.parent_id
        and parent.post_id=c.post_id and parent.status='approved' and parent.parent_id is null))) as comments
    from posts p left join partners a on a.user_id = p.author_id where ${filters.join(" and ")}
    order by ${popular ? "likes desc," : search ? "" : "p.pinned desc,"} p.published_at desc, p.id limit ? offset ?`).all(...args, limit, offset);
  return rows.map((row) => ({ ...row, content: JSON.parse(String(row.content)), pinned: Boolean(row.pinned) }) as PublicPost);
}

export function localPartnerDeletePost(id: string, author: string, revision: number) {
  return transaction((database) => {
    if (localPartner(author)?.status !== "active") throw new Error("PARTNER_INACTIVE");
    const result = database.prepare(`update posts set review_state = 'deleted', hidden = 1, pinned = 0, pending = null,
      revision = revision + 1, updated_at = ? where id = ? and author_id = ? and revision = ? and review_state <> 'deleted'`)
      .run(now(), id, author, revision);
    return Boolean(result.changes);
  });
}

export function localCommunityCounts() {
  const database = db();
  const pendingPosts = Number(database.prepare("select count(*) as total from posts where review_state = 'pending'").get()?.total ?? 0);
  const pendingComments = Number(database.prepare("select count(*) as total from comments where status = 'pending'").get()?.total ?? 0);
  const pendingApplications = Number(database.prepare("select count(*) as total from partner_applications where status = 'pending'").get()?.total ?? 0);
  return { pendingPosts, pendingComments, pendingApplications };
}

export function localSaveGeneratedPost(id: string, slug: string, content: PostContent, publish: boolean) {
  db().prepare(`insert or ignore into posts(id,author_id,slug,approved,pending,review_state,published_at,updated_at) values(?,?,?,?,?,?,?,?)`)
    .run(id, "organic-green-ai", slug, publish ? JSON.stringify(content) : null, publish ? null : JSON.stringify(content),
      publish ? "approved" : "pending", publish ? now() : null, now());
}

export function localSaveAdminPost(id: string, author: string, slug: string, content: PostContent, revision: number) {
  const time = now();
  const body = JSON.stringify(content);
  if (!revision) {
    db().prepare(`insert into posts(id,author_id,admin_author_id,slug,approved,review_state,published_at,updated_at,reviewed_at,reviewed_by)
      values(?,'organic-green-admin',?,?,?,'approved',?,?,?,?)`).run(id, author, slug, body, time, time, time, author);
    return true;
  }
  return Boolean(db().prepare(`update posts set approved=?,pending=null,review_state='approved',review_reason=null,revision=revision+1,
    updated_at=?,reviewed_at=?,reviewed_by=? where id=? and admin_author_id is not null and revision=? and review_state<>'deleted'`)
    .run(body, time, time, author, id, revision).changes);
}

export function localEditGeneratedPost(id: string, revision: number, title: string, body: string) {
  return Boolean(db().prepare(`update posts set pending=json_set(pending,'$.title',?,'$.body',?),
    review_state='pending',review_reason=null,revision=revision+1,updated_at=?
    where id=? and revision=? and author_id='organic-green-ai' and review_state in ('pending','changes')`).run(title, body, now(), id, revision).changes);
}

export function localSubmit(id: string, author: string, slug: string, content: PostContent, revision: number) {
  transaction((database) => {
    if (localPartner(author)?.status !== "active") throw new Error("PARTNER_INACTIVE");
    if (!revision) {
      database.prepare("insert into posts (id, author_id, slug, pending, updated_at) values (?, ?, ?, ?, ?)")
        .run(id, author, slug, JSON.stringify(content), now());
    } else {
      const result = database.prepare(`update posts set pending = ?, review_state = 'pending', review_reason = null,
        updated_at = ?, revision = revision + 1 where id = ? and author_id = ? and revision = ? and review_state in ('approved', 'changes')`)
        .run(JSON.stringify(content), now(), id, author, revision);
      if (!result.changes) throw new Error("POST_CHANGED");
    }
  });
}

export function localModerate(id: string, revision: number, admin: string | null, decision: PostDecision, reason: string) {
  transaction((database) => {
    const post = localPost(id);
    if (!post || post.revision !== revision || post.review_state === "deleted") throw new Error("POST_CHANGED");
    switch (decision) {
      case "approve":
        if (post.review_state !== "pending" || !post.pending) throw new Error("POST_CHANGED");
        post.approved = post.pending;
        post.pending = null;
        post.review_state = "approved";
        post.review_reason = null;
        post.published_at ??= now();
        break;
      case "return":
        if (post.review_state !== "pending" || !reason) throw new Error("POST_CHANGED");
        post.review_state = "changes";
        post.review_reason = reason;
        break;
      case "pin":
        if (!post.approved || post.hidden) throw new Error("POST_CHANGED");
        database.prepare("update posts set pinned = 0, revision = revision + 1 where pinned = 1 and id <> ?").run(id);
        post.pinned = true;
        break;
      case "unpin": post.pinned = false; break;
      case "hide":
        if (!post.approved) throw new Error("POST_CHANGED");
        post.hidden = true;
        post.pinned = false;
        break;
      case "restore":
        if (!post.approved) throw new Error("POST_CHANGED");
        post.hidden = false;
        break;
      case "delete":
        post.review_state = "deleted";
        post.hidden = true;
        post.pinned = false;
        post.pending = null;
        break;
    }
    database.prepare(`update posts set approved = ?, pending = ?, review_state = ?, review_reason = ?, published_at = ?,
      hidden = ?, pinned = ?, revision = revision + 1, updated_at = ?, reviewed_at = ?, reviewed_by = ? where id = ?`)
      .run(post.approved ? JSON.stringify(post.approved) : null, post.pending ? JSON.stringify(post.pending) : null,
        post.review_state, post.review_reason, post.published_at, Number(post.hidden), Number(post.pinned), now(), now(), admin, id);
  });
}

function readPublicComment(row: Record<string, unknown>): PublicComment {
  return { id: String(row.id), display_name: String(row.display_name), body: String(row.body), created_at: String(row.created_at) };
}

export function localPublicComments(id: string, offset: number, limit: number): PublicCommentThread[] {
  return db().prepare(`select c.id, c.display_name, c.body, c.created_at,
    (select count(*) from comments r where r.parent_id=c.id and r.post_id=c.post_id and r.status='approved') as reply_count
    from comments c where c.post_id = ? and c.status = 'approved' and c.parent_id is null
    and exists (select 1 from posts where id = c.post_id and ${visible})
    order by c.created_at desc, c.id limit ? offset ?`).all(id, limit, offset)
    .map(row => ({ ...readPublicComment(row), reply_count: Number(row.reply_count) }));
}

export function localPublicCommentReplies(id: string, parentId: string, offset: number, limit: number) {
  return db().prepare(`select r.id, r.display_name, r.body, r.created_at from comments r
    join comments c on c.id=r.parent_id and c.post_id=r.post_id
    where c.id=? and c.post_id=? and c.parent_id is null and c.status='approved' and r.status='approved'
    and exists (select 1 from posts where id=c.post_id and ${visible})
    order by r.created_at desc, r.id limit ? offset ?`).all(parentId, id, limit, offset).map(readPublicComment);
}

export function localCommentPublications(postId: string, ids: string[], memberKey: string) {
  return db().prepare(`select r.id, r.display_name, r.body, r.created_at, r.status, r.parent_id,
      coalesce(parent.status = 'approved', 0) as parent_public
    from comments r left join comments parent on parent.id=r.parent_id and parent.post_id=r.post_id
    where r.post_id=? and r.guest_key=? and r.id in (${ids.map(() => "?").join(",")})`).all(postId, memberKey, ...ids);
}

export function localOwnPendingComments(postId: string, memberKey: string, parentId: string | null) {
  return db().prepare(`select c.id,c.display_name,c.body,c.created_at from comments c
    where c.post_id=? and c.guest_key=? and c.status='pending' and c.parent_id is ?
      and exists (select 1 from posts where id=c.post_id and ${visible})
    order by c.created_at desc,c.id limit 20`).all(postId, memberKey, parentId).map(readPublicComment);
}

export function localComments(status: string, offset: number, limit: number) {
  return db().prepare(`select id, post_id, parent_id, revision, display_name, body, status, created_at, reviewed_at, reviewed_by
    from comments where status = ? order by created_at desc, id limit ? offset ?`).all(status, limit, offset)
    .map((row) => ({ ...row }) as CommunityComment);
}

export function localAddComment(id: string, guest: string, name: string, body: string, parentId?: string) {
  return transaction((database) => {
    if (!database.prepare("select 1 from posts where id = ? and " + visible).get(id)) throw new Error("POST_UNAVAILABLE");
    if (parentId && !database.prepare("select 1 from comments where id=? and post_id=? and status='approved' and parent_id is null").get(parentId, id)) {
      throw new Error("COMMENT_PARENT_UNAVAILABLE");
    }
    const commentId = randomUUID();
    database.prepare("insert into comments (id, post_id, parent_id, guest_key, display_name, body, created_at) values (?, ?, ?, ?, ?, ?, ?)")
      .run(commentId, id, parentId ?? null, guest, name, body, now());
    return commentId;
  });
}

export function localOwnCommentIds(postId: string, ids: string[], key: string) {
  return db().prepare(`select id from comments where post_id=? and guest_key=? and id in (${ids.map(() => "?").join(",")})`)
    .all(postId, key, ...ids).map(row => String(row.id));
}

export function localWriteOwnComment(postId: string, id: string, key: string, body: string | null) {
  const result = db().prepare(`update comments set body=coalesce(?,body), status=?, revision=revision+1, reviewed_at=null, reviewed_by=null
    where post_id=? and id=? and guest_key=? and status in ('pending','approved') returning revision`)
    .get(body, body === null ? "deleted" : "pending", postId, id, key);
  return result ? Number(result.revision) : null;
}

export function localPendingComment(id: string, revision: number) {
  return db().prepare("select body, post_id from comments where id=? and revision=? and status='pending'").get(id, revision);
}

export function localDecideAIComment(id: string, status: "approved" | "deleted", revision: number) {
  const result = db().prepare(`update comments set status=?,reviewed_at=?,reviewed_by=null where id=? and revision=? and status='pending'
    and exists (select 1 from posts where id=comments.post_id and ${visible})`).run(status, now(), id, revision);
  return Boolean(result.changes);
}

export function localModerateComment(id: string, status: CommentDecision, admin: string, revision: number) {
  const result = db().prepare("update comments set status = ?, reviewed_at = ?, reviewed_by = ? where id = ? and revision = ? and status <> 'deleted'")
    .run(status, now(), admin, id, revision);
  if (!result.changes) throw new Error("COMMENT_CHANGED");
}

export function localLiked(id: string, guest: string) {
  return Boolean(db().prepare("select 1 from likes where post_id = ? and guest_key = ?").get(id, guest));
}

export function localLike(id: string, guest: string, on: boolean) {
  transaction((database) => {
    if (!database.prepare("select 1 from posts where id = ? and " + visible).get(id)) throw new Error("POST_UNAVAILABLE");
    database.prepare(on ? "insert into likes values (?, ?) on conflict do nothing" : "delete from likes where post_id = ? and guest_key = ?")
      .run(id, guest);
  });
}

export function localCommunityImage(id: string, file: string) {
  return file === demoIllustration ? join(process.cwd(), "public", "assets", "khu-um.webp") : join(directory, "media", id, file);
}
