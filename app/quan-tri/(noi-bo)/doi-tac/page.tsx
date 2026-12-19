import type { Metadata } from "next";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { AdminResetPartnerForm, InvitePartnerForm, PartnerApplicationReviewForm, PartnerStatusForm } from "@/components/community-forms";
import { partnersForAdmin } from "@/lib/community-auth";
import { dupeKey, param, type Query } from "@/lib/catalog";
import { applicationLabels, partnerLabels, type PartnerStatus } from "@/lib/community";
import { partnerApplicationsForAdmin } from "@/lib/partner-applications";

export const metadata: Metadata = { title: "Quản lý thành viên" };
const receivedDate = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export default async function PartnersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [partners, applications, query] = await Promise.all([partnersForAdmin(), partnerApplicationsForAdmin(), searchParams]);
  const partnerByEmail = new Map(partners.map((partner) => [partner.email, partner]));
  const search = param(query, "q").slice(0, 160);
  const rawStatus = param(query, "trangthai");
  const status = Object.hasOwn(partnerLabels, rawStatus) ? rawStatus as PartnerStatus : "";
  const rawAppTab = param(query, "don");
  const pendingAppCount = applications ? applications.filter((a) => a.status === "pending").length : 0;
  const appTab = ["pending", "approved", "declined", "all"].includes(rawAppTab)
    ? rawAppTab
    : (pendingAppCount > 0 ? "pending" : "all");

  const filteredApps = applications
    ? applications.filter((app) => appTab === "all" || app.status === appTab)
    : null;

  const filtered = partners.filter((partner) => (!status || partner.status === status) &&
    (!search || dupeKey(`${partner.display_name} ${partner.email}`).includes(dupeKey(search))));

  const appCounts = applications ? {
    pending: pendingAppCount,
    approved: applications.filter((a) => a.status === "approved").length,
    declined: applications.filter((a) => a.status === "declined").length,
    all: applications.length,
  } : { pending: 0, approved: 0, declined: 0, all: 0 };

  function appTabHref(tab: string) {
    const params = new URLSearchParams();
    if (tab) params.set("don", tab);
    if (search) params.set("q", search);
    if (status) params.set("trangthai", status);
    return "/quan-tri/doi-tac" + (params.size ? "?" + params : "");
  }

  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <div className="admin-heading-title-row">
          <h1>Quản lý thành viên</h1>
          <span className="admin-count-pill">{partners.length} tài khoản</span>
        </div>
        <p className="dim">Xét duyệt đơn đăng ký mới, mời đối tác và hỗ trợ tài khoản Cộng đồng.</p>
      </div>
    </div>

    <section className="admin-panel" aria-labelledby="partner-applications-heading">
      <h2 id="partner-applications-heading" className="community-subtitle">Đơn đăng ký đối tác</h2>
      {applications === null ? <p className="dim">Chức năng tiếp nhận đăng ký đối tác hiện chưa được bật.</p> : <>
        <nav className="filters" aria-label="Lọc đơn đăng ký đối tác">
          {([
            ["pending", `Chờ duyệt (${appCounts.pending})`],
            ["approved", `Đã duyệt (${appCounts.approved})`],
            ["declined", `Từ chối (${appCounts.declined})`],
            ["all", `Tất cả (${appCounts.all})`],
          ] as const).map(([key, label]) => (
            <Link key={key} href={appTabHref(key)} className={"chip" + (appTab === key ? " active" : "")}
              aria-current={appTab === key ? "true" : undefined}>{label}</Link>
          ))}
        </nav>
        {filteredApps && filteredApps.length ? <div className="table-wrap"><table className="admin-applications-table">
          <thead><tr><th scope="col">Người đăng ký</th><th scope="col">Liên hệ</th><th scope="col">Ngày gửi</th>
            <th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>{filteredApps.map((application) => {
            const partner = partnerByEmail.get(application.email);
            const cleanTel = application.phone.replace(/[^\d+]/g, "");
            return <tr key={application.id}>
              <td><strong>{application.display_name}</strong>{application.farm_name && <div className="dim">{application.farm_name}</div>}</td>
              <td><div>{application.email}</div><a className="inline-link" href={`tel:${cleanTel}`}>{application.phone}</a></td>
              <td><time dateTime={application.created_at}>{receivedDate.format(new Date(application.created_at))}</time></td>
              <td><span className="tag">{applicationLabels[application.status]}</span></td>
              <td>
                {partner && application.status === "approved" && <Link className="inline-link application-account-link" href={`/quan-tri/doi-tac/${partner.user_id}`}>Quản lý tài khoản</Link>}
                <PartnerApplicationReviewForm id={application.id} status={application.status} hasPartner={Boolean(partner)} displayName={application.display_name} />
              </td>
            </tr>;
          })}</tbody>
        </table></div> : <p className="dim">Chưa có đơn đăng ký ở mục này.</p>}
      </>}
    </section>

    <section className="detail-panel admin-panel">
      <h2>Mời đối tác mới</h2>
      <p className="dim">Gửi email lời mời trực tiếp để đối tác đặt mật khẩu và tham gia đăng bài trên Cộng đồng.</p>
      <InvitePartnerForm />
    </section>

    <section className="admin-panel">
      <h2 className="community-subtitle">Danh sách thành viên Cộng đồng</h2>
      <form method="get" className="catalog-filter partner-admin-filter">
        {rawAppTab && <input type="hidden" name="don" value={rawAppTab} />}
        <label className="field">Tên hoặc email<input name="q" type="search" maxLength={160} defaultValue={search} placeholder="Tìm theo tên hoặc email…" /></label>
        <label className="field">Trạng thái<select name="trangthai" defaultValue={status}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(partnerLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button className="button">Tìm thành viên</button>
      </form>
      <div className="admin-list-meta">
        <p className="dim">Hiển thị <strong>{filtered.length}</strong> / {partners.length} tài khoản</p>
        {(search || status) && <Link className="admin-reset-filter" href="/quan-tri/doi-tac"><RotateCcw size={14} aria-hidden="true" /> Xóa bộ lọc</Link>}
      </div>
      {filtered.length ? <div className="table-wrap"><table className="admin-member-table">
        <thead><tr><th scope="col">Tên hiển thị</th><th scope="col">Email</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
        <tbody>{filtered.map((partner) => <tr key={partner.user_id}>
          <td><strong>{partner.display_name}</strong></td>
          <td>{partner.email}</td>
          <td><span className="tag">{partnerLabels[partner.status]}</span></td>
          <td><details className="admin-product-menu"><summary aria-label={`Thao tác cho ${partner.display_name}`}>⋯</summary><div className="partner-admin-actions">
            <Link className="inline-link" href={`/quan-tri/doi-tac/${partner.user_id}`}>Quản lý hồ sơ</Link>
            {partner.status === "invited" ? <InvitePartnerForm partner={partner} /> : <>
              {partner.status === "active" && <AdminResetPartnerForm partner={partner} />}
              <PartnerStatusForm partner={partner} />
            </>}
          </div></details></td>
        </tr>)}</tbody>
      </table></div> : <p className="dim">{search || status ? "Không tìm thấy thành viên phù hợp." : "Chưa có thành viên."}</p>}
    </section>
  </>;
}
