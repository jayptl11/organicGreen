import type { Metadata } from "next";
import Link from "next/link";
import { InvitePartnerForm, PartnerApplicationReviewForm, PartnerStatusForm } from "@/components/community-forms";
import { partnersForAdmin } from "@/lib/community-auth";
import { dupeKey, param, type Query } from "@/lib/catalog";
import { applicationLabels, partnerLabels, type PartnerStatus } from "@/lib/community";
import { partnerApplicationsForAdmin } from "@/lib/partner-applications";

export const metadata: Metadata = { title: "Quản lý đối tác" };
const receivedDate = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default async function PartnersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [partners, applications, query] = await Promise.all([partnersForAdmin(), partnerApplicationsForAdmin(), searchParams]);
  const partnerByEmail = new Map(partners.map((partner) => [partner.email, partner]));
  const search = param(query, "q").slice(0, 160);
  const rawStatus = param(query, "trangthai");
  const status = Object.hasOwn(partnerLabels, rawStatus) ? rawStatus as PartnerStatus : "";
  const filtered = partners.filter((partner) => (!status || partner.status === status) &&
    (!search || dupeKey(`${partner.display_name} ${partner.email}`).includes(dupeKey(search))));
  return <>
    <h1>Quản lý đối tác</h1>
    <section className="admin-panel" aria-labelledby="partner-applications-heading">
      <h2 id="partner-applications-heading" className="community-subtitle">Đăng ký đối tác</h2>
      {applications === null ? <p className="dim">Tính năng đăng ký chưa được thiết lập trên cơ sở dữ liệu.</p>
        : applications.length ? <div className="table-wrap"><table>
          <thead><tr><th scope="col">Người đăng ký</th><th scope="col">Liên hệ</th><th scope="col">Ngày gửi</th>
            <th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{applications.map((application) => {
            const partner = partnerByEmail.get(application.email);
            return <tr key={application.id}>
              <td><strong>{application.display_name}</strong>{application.farm_name && <div className="dim">{application.farm_name}</div>}</td>
              <td><div>{application.email}</div><a className="inline-link" href={`tel:${application.phone}`}>{application.phone}</a></td>
              <td><time dateTime={application.created_at}>{receivedDate.format(new Date(application.created_at))}</time></td>
              <td><span className="tag">{applicationLabels[application.status]}</span></td>
              <td>
                {partner && application.status === "approved" && <Link className="inline-link" href={`/quan-tri/doi-tac/${partner.user_id}`}>Quản lý tài khoản</Link>}
                <PartnerApplicationReviewForm id={application.id} status={application.status} hasPartner={Boolean(partner)} />
              </td>
            </tr>;
          })}</tbody>
        </table></div> : <p className="dim">Chưa có đơn đăng ký.</p>}
    </section>
    <section className="detail-panel admin-panel">
      <h2>Mời đối tác</h2>
      <p>Đối tác dùng lời mời để đặt mật khẩu và kích hoạt quyền gửi bài.</p>
      <InvitePartnerForm />
    </section>
    <section className="admin-panel">
      <h2 className="community-subtitle">Danh sách đối tác</h2>
      <form method="get" className="catalog-filter partner-admin-filter">
        <label className="field">Tên hoặc email<input name="q" type="search" maxLength={160} defaultValue={search} /></label>
        <label className="field">Trạng thái<select name="trangthai" defaultValue={status}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(partnerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button">Tìm đối tác</button>
      </form>
      {filtered.length ? <div className="table-wrap"><table>
        <thead><tr><th scope="col">Tên hiển thị</th><th scope="col">Email</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
        <tbody>{filtered.map((partner) => <tr key={partner.user_id}>
          <td>{partner.display_name}</td><td>{partner.email}</td><td><span className="tag">{partnerLabels[partner.status]}</span></td>
          <td><div className="partner-admin-actions">
            <Link className="inline-link" href={`/quan-tri/doi-tac/${partner.user_id}`}>Quản lý hồ sơ</Link>
            {partner.status === "invited" ? <InvitePartnerForm partner={partner} /> : <PartnerStatusForm partner={partner} />}
          </div></td>
        </tr>)}</tbody>
      </table></div> : <p className="dim">{search || status ? "Không tìm thấy đối tác phù hợp." : "Chưa có tài khoản đối tác."}</p>}
    </section>
  </>;
}
