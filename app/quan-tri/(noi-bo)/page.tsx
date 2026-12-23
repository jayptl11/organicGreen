import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  LayoutTemplate,
  MessageSquareText,
  Package,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import { readAdminCounts } from "@/lib/admin-dashboard";
import { aiPostSchedules } from "@/lib/ai-post-config";
import { readAIPostSettings } from "@/lib/ai-post-store";

export const metadata: Metadata = { title: "Tổng quan quản trị" };

export default async function AdminOverviewPage() {
  const [counts, aiSettings] = await Promise.all([readAdminCounts(), readAIPostSettings().catch(() => null)]);
  const aiPostsEnabled = aiSettings ? aiPostSchedules(aiSettings).some(schedule => schedule.mode !== "off") : null;
  const urgentTotal = counts.newLeads + counts.pendingApplications + counts.pendingPosts + counts.pendingComments + counts.failedAIRuns;

  const urgentCards = [
    {
      href: "/quan-tri/yeu-cau?trangthai=new",
      label: "Yêu cầu tư vấn mới",
      count: counts.newLeads,
      hint: "Khách để lại SĐT chờ gọi lại",
      icon: MessageSquareText,
    },
    {
      href: "/quan-tri/doi-tac?don=pending",
      label: "Đơn đăng ký đối tác",
      count: counts.pendingApplications,
      hint: "Đơn mới đang chờ xét duyệt",
      icon: Users,
    },
    {
      href: "/quan-tri/kiem-duyet",
      label: "Bài cộng đồng chờ duyệt",
      count: counts.pendingPosts,
      hint: "Bài mới hoặc bản chỉnh sửa",
      icon: ShieldCheck,
    },
    {
      href: "/quan-tri/kiem-duyet?muc=binh-luan",
      label: "Bình luận chờ duyệt",
      count: counts.pendingComments,
      hint: "Bình luận mới trên Cộng đồng",
      icon: MessageSquareText,
    },
  ];

  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Tổng quan vận hành</h1>
        <p className="dim">
          {urgentTotal > 0
            ? `Hiện có ${urgentTotal} mục cần kiểm tra và xử lý.`
            : "Tất cả hàng chờ đều đã gọn gàng. Chúc bạn một ngày làm việc hiệu quả."}
        </p>
      </div>
      <div className="product-actions">
        <Link className="button outline" href="/quan-tri/san-pham/them"><Plus size={16} aria-hidden="true" /> Thêm sản phẩm</Link>
        <Link className="button" href="/quan-tri/bai-viet/them"><Plus size={16} aria-hidden="true" /> Thêm bài viết</Link>
      </div>
    </div>

    <section className="admin-panel" aria-labelledby="admin-urgent-heading">
      <h2 id="admin-urgent-heading" className="admin-section-title">Cần xử lý ngay</h2>
      <div className="admin-kpi-grid">
        {urgentCards.map(({ href, label, count, hint, icon: Icon }) => (
          <Link key={href} href={href} className={"detail-panel admin-kpi-card" + (count > 0 ? " has-pending" : "")}>
            <div className="admin-kpi-top">
              <span className="admin-kpi-icon" aria-hidden="true"><Icon size={19} strokeWidth={1.9} /></span>
              <span className="admin-kpi-value">{count}</span>
            </div>
            <strong>{label}</strong>
            <span className="dim">{hint}</span>
          </Link>
        ))}
      </div>
    </section>

    <section className="admin-panel" aria-labelledby="admin-monitor-heading">
      <h2 id="admin-monitor-heading" className="admin-section-title">Theo dõi nội dung & Trợ lý AI</h2>
      <div className="admin-kpi-grid admin-kpi-grid-secondary">
        <Link href="/quan-tri/san-pham?trangthai=draft" className="detail-panel admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-icon" aria-hidden="true"><Package size={18} strokeWidth={1.9} /></span>
            <span className="admin-kpi-value">{counts.draftProducts}</span>
          </div>
          <strong>Sản phẩm đang nháp</strong>
          <span className="dim">Kiểm tra trước khi bật công khai</span>
        </Link>
        <Link href="/quan-tri/bai-viet?trangthai=draft" className="detail-panel admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-icon" aria-hidden="true"><FileText size={18} strokeWidth={1.9} /></span>
            <span className="admin-kpi-value">{counts.draftArticles}</span>
          </div>
          <strong>Bài viết website nháp</strong>
          <span className="dim">Tin thị trường, kiến thức, tuyển dụng</span>
        </Link>
        <Link href="/quan-tri/lich-su-chat?muc=chua-tra-loi" className="detail-panel admin-kpi-card">
          <div className="admin-kpi-top">
            <span className="admin-kpi-icon" aria-hidden="true"><AlertTriangle size={18} strokeWidth={1.9} /></span>
            <span className="admin-kpi-value">{counts.unansweredQuestions}</span>
          </div>
          <strong>Câu hỏi AI chưa trả lời</strong>
          <span className="dim">Xem để bổ sung tài liệu cho chatbox</span>
        </Link>
        <Link href="/quan-tri/bai-viet-ai?muc=nhat-ky" className={"detail-panel admin-kpi-card" + (counts.failedAIRuns > 0 ? " has-pending" : "")}>
          <div className="admin-kpi-top">
            <span className="admin-kpi-icon" aria-hidden="true"><AlertTriangle size={18} strokeWidth={1.9} /></span>
            <span className="admin-kpi-value">{counts.failedAIRuns}</span>
          </div>
          <strong>Lượt Bài AI Cộng đồng lỗi</strong>
          <span className="dim">{counts.failedAIRuns > 0 ? "Xem lý do và thử lại trong nhật ký" :
            aiPostsEnabled === null ? "Chưa đọc được cấu hình lịch" :
              aiPostsEnabled ? "Có lịch đang bật · Nhật ký chưa ghi nhận lỗi" : "Chưa bật lịch tự động"}</span>
        </Link>
      </div>
    </section>

    <section className="detail-panel admin-panel" aria-labelledby="admin-shortcuts-heading">
      <h2 id="admin-shortcuts-heading" className="admin-section-title">Lối tắt thao tác nhanh</h2>
      <div className="product-actions">
        <Link className="button outline" href="/quan-tri/san-pham/nhap-excel"><FileSpreadsheet size={16} aria-hidden="true" /> Nhập sản phẩm từ Excel</Link>
        <Link className="button outline" href="/quan-tri/noi-dung"><LayoutTemplate size={16} aria-hidden="true" /> Sửa Trang chủ / Giới thiệu / Liên hệ</Link>
        <Link className="button outline" href="/quan-tri/ai">Quản lý tài liệu & Chatbox AI</Link>
      </div>
    </section>
  </>;
}
