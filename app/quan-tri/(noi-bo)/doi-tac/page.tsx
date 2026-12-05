import type { Metadata } from "next";
import Link from "next/link";
import { InvitePartnerForm, PartnerStatusForm } from "@/components/community-forms";
import { partnersForAdmin } from "@/lib/community-auth";
import { dupeKey, param, type Query } from "@/lib/catalog";
import { partnerLabels, type PartnerStatus } from "@/lib/community";

export const metadata: Metadata = { title: "Quản lý đối tác" };

export default async function PartnersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [partners, query] = await Promise.all([partnersForAdmin(), searchParams]);
  const search = param(query, "q").slice(0, 160);
  const rawStatus = param(query, "trangthai");
  const status = Object.hasOwn(partnerLabels, rawStatus) ? rawStatus as PartnerStatus : "";
  const filtered = partners.filter((partner) => (!status || partner.status === status) &&
    (!search || dupeKey(`${partner.display_name} ${partner.email}`).includes(dupeKey(search))));
  return <>
    <h1>Quản lý đối tác</h1>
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
