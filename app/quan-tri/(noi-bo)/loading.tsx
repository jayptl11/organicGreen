export default function AdminLoading() {
  return <div className="admin-page-loading" role="status">
    <p className="admin-page-loading-label"><span className="admin-nav-spinner" aria-hidden="true" />Đang tải dữ liệu…</p>
    <div className="admin-page-loading-cards" aria-hidden="true"><span /><span /><span /></div>
    <div className="admin-page-loading-rows" aria-hidden="true"><span /><span /><span /><span /></div>
  </div>;
}
