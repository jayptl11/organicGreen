import type { Metadata } from "next";
import { InvitePartnerForm, PartnerStatusForm } from "@/components/community-forms";
import { partnersForAdmin } from "@/lib/community-auth";
import { partnerLabels } from "@/lib/community";

export const metadata: Metadata = { title: "Quản lý đối tác" };

export default async function PartnersPage() {
  const partners = await partnersForAdmin();
  return <>
    <h1>Quản lý đối tác</h1>
    <section className="detail-panel admin-panel">
      <h2>Mời đối tác</h2>
      <p>Đối tác dùng lời mời để đặt mật khẩu và kích hoạt quyền gửi bài.</p>
      <InvitePartnerForm />
    </section>
    <section className="admin-panel">
      <h2 className="community-subtitle">Danh sách đối tác</h2>
      {partners.length ? <div className="table-wrap"><table>
        <thead><tr><th scope="col">Tên hiển thị</th><th scope="col">Email</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
        <tbody>{partners.map((partner) => <tr key={partner.user_id}>
          <td>{partner.display_name}</td><td>{partner.email}</td><td><span className="tag">{partnerLabels[partner.status]}</span></td>
          <td>{partner.status === "invited" ? <InvitePartnerForm partner={partner} /> : <PartnerStatusForm partner={partner} />}</td>
        </tr>)}</tbody>
      </table></div> : <p className="dim">Chưa có tài khoản đối tác.</p>}
    </section>
  </>;
}
