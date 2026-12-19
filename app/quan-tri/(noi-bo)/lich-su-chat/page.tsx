import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { listUnanswered } from "@/lib/ai-store";
import { chatHistoryId } from "@/lib/ai-chat-session";
import { chatHistoryPage } from "@/lib/chat-history";
import { listChatSessions, readChatTurns } from "@/lib/chat-history-data";
import { dateInVietnam, param, type Query } from "@/lib/catalog";

export const metadata: Metadata = { title: "Lịch sử chat" };
const root = "/quan-tri/lich-su-chat";
const reasons = { missing_data: "Thiếu dữ liệu", missing_feed: "Chưa có thức ăn phù hợp", bad_evidence: "Nguồn chưa đủ căn cứ",
  invalid_reply: "Phản hồi AI chưa hợp lệ", unavailable: "Dịch vụ gián đoạn" };

const pageSize = 20;
type Filters = { query: string; after: string; date: string; reason: string; unanswered: boolean };

function historyUrl(filter: Filters, page: number, extra: Record<string, string> = {}) {
  const params = new URLSearchParams();
  if (filter.unanswered) params.set("muc", "chua-tra-loi");
  if (filter.query) params.set("q", filter.query);
  if (filter.date) params.set("tu-ngay", filter.date);
  if (filter.unanswered && filter.reason) params.set("ly-do", filter.reason);
  if (page > 1) params.set("trang", String(page));
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  return root + (params.size ? "?" + params : "");
}

function HistoryPagination({ page, filter, hasMore }: { page: number; filter: Filters; hasMore: boolean }) {
  if (page === 1 && !hasMore) return null;
  return <nav className="pager filters" aria-label="Trang lịch sử chat">
    {page > 1 && <Link className="chip" href={historyUrl(filter, page - 1)}>← Trang trước</Link>}
    <span className="og-page-count">Trang {page}</span>
    {hasMore && <Link className="chip" href={historyUrl(filter, page + 1)}>Trang sau →</Link>}
  </nav>;
}

async function Unanswered({ page, filter }: { page: number; filter: Filters }) {
  const questions = await listUnanswered({ ...filter, offset: (page - 1) * pageSize, size: pageSize + 1 }).catch(() => null);
  return <section className="detail-panel admin-panel">
    <div className="section-heading">
      <div>
        <h2>Câu hỏi chưa trả lời được</h2>
        <p className="dim">Câu hỏi trong 30 ngày gần nhất. Số điện thoại, email và đường dẫn được che trước khi lưu.</p>
      </div>
      <Link className="button outline" href="/quan-tri/ai?muc=tai-lieu#tai-lieu-ai">Bổ sung tài liệu cho chatbox →</Link>
    </div>
    {questions === null ? <p>Chưa tải được câu hỏi.</p> : questions.length === 0 ? <p>Chưa có câu hỏi nào.</p> :
      <ul className="ai-unanswered-list">{questions.slice(0, pageSize).map(({ id, question, reason, created_at }) => <li key={id}>
        <p>{question}</p><small className="dim">{reasons[reason]} · {dateInVietnam(created_at)}</small>
      </li>)}</ul>}
    {questions && <HistoryPagination page={page} filter={filter} hasMore={questions.length > pageSize} />}
  </section>;
}

async function Sessions({ page, filter }: { page: number; filter: Filters }) {
  const result = await listChatSessions(null, page, pageSize, filter).catch(() => null);
  if (!result) return <div className="empty">Chưa tải được lịch sử chat.</div>;
  return <section className="detail-panel admin-panel">
    <h2>Cuộc chat đã lưu</h2>
    <p className="dim">Mở cuộc chat để xem nội dung, số điện thoại, email và đường dẫn. Dữ liệu đã che trong các cuộc chat cũ vẫn hiển thị như lúc lưu.</p>
    {result.sessions.length === 0 ? <p>Chưa có cuộc chat nào trên trang này.</p> : <ul className="ai-unanswered-list">{result.sessions.map((item) => <li key={item.id}>
      <Link className="inline-link" href={historyUrl(filter, page, { phien: item.id })}>{item.title}</Link>
      <p className="dim"><small>{item.displayName || `Khách hàng #${item.user_id.slice(0, 6)}`} · {dateInVietnam(item.updated_at)}</small></p>
    </li>)}</ul>}
    <HistoryPagination page={page} filter={filter} hasMore={result.hasMore} />
  </section>;
}

async function Transcript({ id, page, before, filter }: { id: string; page: number; before?: number; filter: Filters }) {
  const result = await readChatTurns(null, id, 20, before).catch(() => undefined);
  return <section className="detail-panel admin-panel">
    <Link className="inline-link" href={historyUrl(filter, page)}>← Danh sách cuộc chat</Link>
    {result === undefined ? <p>Chưa mở được cuộc chat.</p> : !result ? <p>Không tìm thấy cuộc chat.</p> : <>
      <h2>{result.session.title}</h2>
      <p className="dim">Cập nhật {dateInVietnam(result.session.updated_at)}</p>
      {result.before && <Link className="chip" href={historyUrl(filter, page, { phien: id, truoc: String(result.before) })}>Xem tin nhắn cũ hơn</Link>}
      {before && <Link className="chip" href={historyUrl(filter, page, { phien: id })}>Tin nhắn gần nhất</Link>}
      <ul className="ai-unanswered-list">{result.turns.map(turn => <li key={turn.id}>
        <p><strong>Người dùng</strong> <small className="dim">{dateInVietnam(turn.created_at)}</small></p>
        <p className="admin-chat-history-text">{turn.question}</p>
        <p><strong>Trợ lý</strong></p>
        <p className="admin-chat-history-text">{turn.reply.content}</p>
      </li>)}</ul>
    </>}
  </section>;
}

export default async function ChatHistoryAdmin({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const unanswered = param(query, "muc") === "chua-tra-loi";
  const id = param(query, "phien");
  const page = chatHistoryPage(param(query, "trang"));
  const before = Number(param(query, "truoc"));
  const date = param(query, "tu-ngay");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + "T00:00:00+07:00") : NaN;
  const reason = param(query, "ly-do");
  const filter: Filters = { query: param(query, "q").trim().slice(0, 120), date: Number.isFinite(day) ? date : "",
    after: Number.isFinite(day) ? new Date(day).toISOString() : "", reason: Object.hasOwn(reasons, reason) ? reason : "", unanswered };

  return <>
    <h1>Lịch sử chat</h1>
    <nav className="filters" aria-label="Mục lịch sử chat">
      <Link href={root} className={`chip${unanswered ? "" : " active"}`} aria-current={unanswered ? undefined : "page"}>Cuộc chat đã lưu</Link>
      <Link href={`${root}?muc=chua-tra-loi`} className={`chip${unanswered ? " active" : ""}`} aria-current={unanswered ? "page" : undefined}>Câu hỏi chưa trả lời được</Link>
    </nav>
    {(unanswered || !chatHistoryId.test(id)) && <form action={root} className="catalog-filter admin-filter chat-history-filter">
      {unanswered && <input type="hidden" name="muc" value="chua-tra-loi" />}
      <label className="field search-field">{unanswered ? "Từ khóa" : "Từ khóa hoặc mã khách"}
        <input type="search" name="q" maxLength={120} defaultValue={filter.query} /></label>
      <label className="field">Từ ngày<input type="date" name="tu-ngay" defaultValue={filter.date} /></label>
      {unanswered && <label className="field">Lý do<select name="ly-do" defaultValue={filter.reason}>
        <option value="">Mọi lý do</option>{Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>}
      <button className="button outline">Lọc</button>
    </form>}
    {unanswered ? <Unanswered page={page} filter={filter} /> : chatHistoryId.test(id) ? <Transcript id={id} page={page} filter={filter}
      before={Number.isSafeInteger(before) && before > 0 ? before : undefined} /> : <Sessions page={page} filter={filter} />}
  </>;
}
