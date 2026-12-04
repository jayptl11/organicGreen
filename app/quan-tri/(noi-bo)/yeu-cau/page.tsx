import type { Metadata } from "next";
import Link from "next/link";
import { dateInVietnam, leadStatuses, param, type LeadStatus, type Query } from "@/lib/catalog";
import { listLeads } from "@/lib/data";

export const metadata: Metadata = { title: "Yêu cầu tư vấn" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const rawStatus = param(await searchParams, "trangthai");
  const status = Object.hasOwn(leadStatuses, rawStatus) ? rawStatus as LeadStatus : undefined;
  const leads = await listLeads(status);
  return <>
    <h1>Yêu cầu tư vấn</h1>
    <nav className="filters" aria-label="Trạng thái yêu cầu">
      <Link className={"chip" + (!status ? " active" : "")} href="/quan-tri/yeu-cau">Tất cả</Link>
      {Object.entries(leadStatuses).map(([key, label]) => <Link className={"chip" + (key === status ? " active" : "")}
        key={key} href={"/quan-tri/yeu-cau?trangthai=" + key}>{label}</Link>)}
    </nav>
    {leads.length ? <div className="table-wrap"><table>
      <thead><tr><th scope="col">Họ tên</th><th scope="col">Điện thoại</th><th scope="col">Sản phẩm quan tâm</th>
        <th scope="col">Thời gian gửi</th><th scope="col">Trạng thái</th></tr></thead>
      <tbody>{leads.map((lead) => <tr key={lead.id}>
        <td><Link className="inline-link" href={"/quan-tri/yeu-cau/" + lead.id}>{lead.name}</Link></td>
        <td>{lead.phone}</td><td>{lead.product_label || "—"}</td>
        <td>{dateInVietnam(lead.created_at)}</td><td><span className="tag">{leadStatuses[lead.status]}</span></td>
      </tr>)}</tbody>
    </table></div> : <div className="empty admin-panel"><p>Chưa có yêu cầu ở trạng thái này.</p></div>}
  </>;
}
