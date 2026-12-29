import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadStatusForm } from "@/components/admin-forms";
import { dateInVietnam, param, type Query } from "@/lib/catalog";
import { adminListReturn } from "@/lib/admin-list-links";
import { leadForAdmin, uuid } from "@/lib/data";

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const lead = await leadForAdmin(id);
  if (!lead) notFound();
  const cleanTel = lead.phone.replace(/[^\d+]/g, "");
  return <>
    <Link href={adminListReturn(param(await searchParams, "ve"), "/quan-tri/yeu-cau")} className="inline-link">← Yêu cầu tư vấn</Link>
    <h1>{lead.name}</h1>
    <div className="contact-layout">
      <section className="detail-panel">
        <h2>Thông tin yêu cầu</h2>
        <dl className="lead-facts">
          <div><dt>Điện thoại</dt><dd><a className="inline-link" href={`tel:${cleanTel}`}>{lead.phone}</a></dd></div>
          <div><dt>Thời gian gửi</dt><dd>{dateInVietnam(lead.created_at)}</dd></div>
          <div>
            <dt>Sản phẩm quan tâm</dt>
            <dd>
              {lead.product_id
                ? <Link className="inline-link" href={`/quan-tri/san-pham/${lead.product_id}`}>{lead.product_label || "Xem sản phẩm"}</Link>
                : (lead.product_label || "—")}
            </dd>
          </div>
          {Boolean(lead.from_chat) && <div><dt>Nguồn</dt><dd>{lead.chat_session_id ? <Link className="inline-link" href={"/quan-tri/lich-su-chat?phien="+lead.chat_session_id}>Mở cuộc chat</Link> : "Chatbox"}</dd></div>}
          <div><dt>Lời nhắn</dt><dd style={{whiteSpace:"pre-line"}}>{lead.message || "—"}</dd></div>
        </dl>
      </section>
      <section className="detail-panel">
        <h2>Xử lý yêu cầu</h2>
        <LeadStatusForm lead={{ id: lead.id, status: lead.status, notes: lead.notes }} />
      </section>
    </div>
  </>;
}
