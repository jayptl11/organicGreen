import type { Metadata } from "next";
import Link from "next/link";
import { dateInVietnam, leadStatuses, param, type LeadStatus, type Query } from "@/lib/catalog";
import { leadsPageForAdmin } from "@/lib/data";

export const metadata: Metadata = { title: "Yêu cầu tư vấn" };
const pageSize = 25;

function leadsHref({ status, q, page }: { status?: LeadStatus; q?: string; page?: number }) {
  const params = new URLSearchParams();
  if (status) params.set("trangthai", status);
  if (q) params.set("q", q);
  if (page && page > 1) params.set("trang", String(page));
  const query = params.toString();
  return query ? `/quan-tri/yeu-cau?${query}` : "/quan-tri/yeu-cau";
}

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const rawStatus = param(query, "trangthai");
  const status = Object.hasOwn(leadStatuses, rawStatus) ? rawStatus as LeadStatus : undefined;
  const q = param(query, "q").trim().slice(0, 120);
  const parsedPage = Number.parseInt(param(query, "trang") || "1", 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const { items: leads, total, page, totalPages } = await leadsPageForAdmin({ status, search: q, page: requestedPage, size: pageSize });
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = total ? start + leads.length - 1 : 0;

  return <>
    <div className="section-heading">
      <h1>Yêu cầu tư vấn</h1>
      <span className="tag">{total} yêu cầu</span>
    </div>
    <nav className="filters" aria-label="Trạng thái yêu cầu">
      <Link className={"chip" + (!status ? " active" : "")} href={leadsHref({ q })}>Tất cả</Link>
      {Object.entries(leadStatuses).map(([key, label]) => <Link className={"chip" + (key === status ? " active" : "")}
        key={key} href={leadsHref({ status: key as LeadStatus, q })}>{label}</Link>)}
    </nav>
    <form className="catalog-filter admin-filter" method="get" action="/quan-tri/yeu-cau">
      {status && <input type="hidden" name="trangthai" value={status} />}
      <label className="field search-field">Tìm khách hàng, SĐT hoặc sản phẩm
        <input name="q" type="search" defaultValue={q} placeholder="Nhập họ tên, số điện thoại, mã sản phẩm…" maxLength={120} />
      </label>
      <button className="button">Lọc</button>
      {(status || q) && <Link className="inline-link" href="/quan-tri/yeu-cau">Xóa bộ lọc</Link>}
    </form>
    {leads.length ? <>
      <p className="dim">Hiển thị {start}–{end} trong tổng số {total} yêu cầu.</p>
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">Họ tên</th><th scope="col">Điện thoại</th><th scope="col">Sản phẩm quan tâm</th>
          <th scope="col">Thời gian gửi</th><th scope="col">Trạng thái</th></tr></thead>
        <tbody>{leads.map((lead) => <tr key={lead.id}>
          <td><Link className="inline-link" href={"/quan-tri/yeu-cau/" + lead.id}>{lead.name}</Link></td>
          <td><a className="inline-link" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a></td>
          <td>{lead.product_label || "—"}</td>
          <td>{dateInVietnam(lead.created_at)}</td><td><span className="tag">{leadStatuses[lead.status]}</span></td>
        </tr>)}</tbody>
      </table></div>
      {totalPages > 1 && <nav className="pagination" aria-label="Phân trang yêu cầu tư vấn">
        {page > 1 ? <Link className="button outline" href={leadsHref({ status, q, page: page - 1 })}>← Trang trước</Link> : <span />}
        <span className="dim">Trang {page} / {totalPages}</span>
        {page < totalPages ? <Link className="button outline" href={leadsHref({ status, q, page: page + 1 })}>Trang sau →</Link> : <span />}
      </nav>}
    </> : <div className="empty admin-panel"><p>{q ? "Không tìm thấy yêu cầu khớp từ khóa." : "Chưa có yêu cầu ở trạng thái này."}</p></div>}
  </>;
}
