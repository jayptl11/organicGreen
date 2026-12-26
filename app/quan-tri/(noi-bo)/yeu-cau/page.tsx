import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { LeadEmailSettingsForm, LeadNotesEditor, QuickLeadStatusForm } from "@/components/admin-forms";
import { AdminFilterForm } from "@/components/admin-navigation";
import { adminDetailHref } from "@/lib/admin-list-links";
import { dateInVietnam, leadStatuses, param, type LeadStatus, type Query } from "@/lib/catalog";
import { leadsPageForAdmin } from "@/lib/data";
import { readLeadEmailRecipients } from "@/lib/lead-email-settings";
import { leadEmailTransportConfigured } from "@/lib/lead-notify";
import { requireAdmin } from "@/lib/auth";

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
  const admin = await requireAdmin();
  const query = await searchParams;
  const rawStatus = param(query, "trangthai");
  const status = Object.hasOwn(leadStatuses, rawStatus) ? rawStatus as LeadStatus : undefined;
  const q = param(query, "q").trim().slice(0, 120);
  const parsedPage = Number.parseInt(param(query, "trang") || "1", 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const [{ items: leads, total, page, totalPages }, recipients] = await Promise.all([
    leadsPageForAdmin({ status, search: q, page: requestedPage, size: pageSize }),
    readLeadEmailRecipients().catch(() => null),
  ]);
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = total ? start + leads.length - 1 : 0;

  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <div className="admin-heading-title-row">
          <h1>Yêu cầu tư vấn</h1>
          <span className="admin-count-pill" role="status">{total} yêu cầu</span>
        </div>
        <p className="dim">Theo dõi yêu cầu, cập nhật trạng thái và ghi chú chăm sóc khách hàng.</p>
      </div>
    </div>
    <details className="admin-form-section">
      <summary>Email nhận thông báo <small>{recipients === null ? "Chưa tải được" : recipients.length ? "Đã đặt email" : "Chưa đặt email"}</small></summary>
      {recipients === null ? <p className="dim">Chưa tải được cấu hình email. Vui lòng thử lại.</p> :
        <LeadEmailSettingsForm recipient={recipients[0] ?? ""} configured={leadEmailTransportConfigured()} demo={admin.demo} />}
    </details>
    <nav className="filters" aria-label="Trạng thái yêu cầu">
      <Link className={"chip" + (!status ? " active" : "")} href={leadsHref({ q })}>Tất cả</Link>
      {Object.entries(leadStatuses).map(([key, label]) => <Link className={"chip" + (key === status ? " active" : "")}
        key={key} href={leadsHref({ status: key as LeadStatus, q })}>{label}</Link>)}
    </nav>
    <AdminFilterForm key={leadsHref({status, q})} className="catalog-filter admin-filter leads-filter" action="/quan-tri/yeu-cau">
      {status && <input type="hidden" name="trangthai" value={status} />}
      <label className="field search-field">Tìm khách hàng, SĐT hoặc sản phẩm
        <input name="q" type="search" defaultValue={q} placeholder="Họ tên, SĐT hoặc mã sản phẩm" maxLength={120} />
      </label>
      <button className="button">Lọc</button>
    </AdminFilterForm>
    <div className="admin-list-meta">
      <p className="dim">
        {leads.length ? <>Hiển thị <strong>{start}–{end}</strong> trong tổng số <strong>{total}</strong> yêu cầu</> : "Không có yêu cầu phù hợp"}
      </p>
      <div className="admin-list-meta-right">
        {(status || q) && <Link className="admin-reset-filter" href="/quan-tri/yeu-cau"><RotateCcw size={14} aria-hidden="true" /> Xóa bộ lọc</Link>}
        {totalPages > 1 && <span className="admin-page-indicator">Trang {page} / {totalPages}</span>}
      </div>
    </div>
    {leads.length ? <>
      <div className="table-wrap admin-mobile-list"><table role="table" aria-label="Danh sách yêu cầu tư vấn">
        <thead><tr><th scope="col">Khách hàng</th><th scope="col">Điện thoại</th><th scope="col">Sản phẩm quan tâm</th>
          <th scope="col">Thời gian gửi</th><th scope="col">Trạng thái</th></tr></thead>
        <tbody role="rowgroup">{leads.map((lead) => <tr key={lead.id} role="row">
          <td role="cell" className="admin-mobile-primary">
            <Link className="inline-link" href={adminDetailHref("/quan-tri/yeu-cau/" + lead.id, leadsHref({status, q, page}))}><strong>{lead.name}</strong></Link>
            {lead.notes && <p className="dim moderation-excerpt">Ghi chú: {lead.notes.slice(0, 90)}{lead.notes.length > 90 ? "…" : ""}</p>}
            <LeadNotesEditor lead={{ id: lead.id, notes: lead.notes }} />
          </td>
          <td role="cell" data-label="Gọi điện"><a className="inline-link" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a></td>
          <td role="cell" data-label="Sản phẩm quan tâm">{lead.product_id ? <Link className="inline-link" href={`/quan-tri/san-pham/${lead.product_id}`}>{lead.product_label || "Xem sản phẩm"}</Link> : (lead.product_label || "—")}</td>
          <td role="cell" data-label="Thời gian gửi">{dateInVietnam(lead.created_at)}</td>
          <td role="cell" className="admin-mobile-actions" data-label="Trạng thái"><QuickLeadStatusForm key={`${lead.id}-${lead.status}`} lead={{ id: lead.id, status: lead.status }} /></td>
        </tr>)}</tbody>
      </table></div>
      {totalPages > 1 && <nav className="pager filters admin-pager" aria-label="Phân trang yêu cầu tư vấn">
        {page > 1 && <Link className="chip" href={leadsHref({ status, q, page: page - 1 })}>← Trang trước</Link>}
        <span className="og-page-count">Trang {page} / {totalPages}</span>
        {page < totalPages && <Link className="chip" href={leadsHref({ status, q, page: page + 1 })}>Trang sau →</Link>}
      </nav>}
    </> : <div className="empty admin-panel"><p>{q ? "Không tìm thấy yêu cầu khớp từ khóa." : "Chưa có yêu cầu ở trạng thái này."}</p></div>}
  </>;
}
