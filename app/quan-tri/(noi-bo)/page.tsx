import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Bot,
  CalendarDays,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  LayoutTemplate,
  MessageCircleQuestion,
  MessageSquareText,
  Package,
  PackagePlus,
  PenLine,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { readAdminCounts } from "@/lib/admin-dashboard";
import { aiPostSchedules } from "@/lib/ai-post-config";
import { readAIPostSettings } from "@/lib/ai-post-store";
import { ExplodedGrid } from "@/components/admin-motion";

export const metadata: Metadata = { title: "Tổng quan quản trị" };

export default async function AdminOverviewPage() {
  const [counts, aiSettings] = await Promise.all([readAdminCounts(), readAIPostSettings().catch(() => null)]);
  const auto = aiSettings && aiPostSchedules(aiSettings).some((schedule) => schedule.mode !== "off");
  const today = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const queues = [
    { href: "/quan-tri/yeu-cau?trangthai=new", label: "Yêu cầu tư vấn", count: counts.newLeads, icon: PhoneCall },
    { href: "/quan-tri/doi-tac?don=pending", label: "Đăng ký đối tác", count: counts.pendingApplications, icon: Users },
    { href: "/quan-tri/kiem-duyet", label: "Bài Cộng đồng", count: counts.pendingPosts, icon: ShieldCheck },
    {
      href: "/quan-tri/kiem-duyet?muc=binh-luan",
      label: "Bình luận",
      count: counts.pendingComments,
      icon: MessageSquareText,
    },
  ];
  const total = queues.reduce((sum, item) => sum + item.count, counts.failedAIRuns);
  const monitor = [
    { href: "/quan-tri/san-pham?trangthai=draft", label: "Sản phẩm nháp", count: counts.draftProducts, icon: Package },
    {
      href: "/quan-tri/bai-viet?trangthai=draft",
      label: "Bài viết website nháp",
      count: counts.draftArticles,
      icon: FileText,
    },
    {
      href: "/quan-tri/lich-su-chat?muc=chua-tra-loi",
      label: "Câu hỏi chưa trả lời",
      count: counts.unansweredQuestions,
      icon: MessageCircleQuestion,
    },
    {
      href: "/quan-tri/bai-viet-ai?muc=nhat-ky",
      label: "Lượt đăng bài AI gặp lỗi",
      count: counts.failedAIRuns,
      icon: Sparkles,
      note: auto === null ? "Chưa đọc được lịch" : auto ? "Lịch đang bật" : "Lịch đang tắt",
    },
  ];
  const shortcuts = [
    { href: "/quan-tri/san-pham/nhap-excel", label: "Nhập sản phẩm từ Excel", icon: FileSpreadsheet },
    { href: "/quan-tri/noi-dung", label: "Chỉnh nội dung website", icon: LayoutTemplate },
    { href: "/quan-tri/chatbox", label: "Quản lý Chatbox", icon: Bot },
  ];

  return (
    <div className="ops-dashboard">
      <header className="ops-welcome">
        <div className="ops-date">
          <CalendarDays size={16} aria-hidden />
          {today}
        </div>
        <h1>Tổng quan vận hành</h1>
        <p>
          {total ? (
            <>
              Có <strong>{total} mục</strong> cần bạn xử lý.
            </>
          ) : (
            "Bạn đã xử lý hết các mục đang chờ."
          )}
        </p>
        <div className="product-actions">
          <Link className="button" href="/quan-tri/san-pham/them">
            <PackagePlus size={17} aria-hidden />
            Thêm sản phẩm
          </Link>
          <Link className="button outline" href="/quan-tri/bai-viet/them">
            <PenLine size={16} aria-hidden />
            Viết bài mới
          </Link>
        </div>
      </header>
      <section className="ops-queue" aria-labelledby="ops-queue-title">
        <h2 id="ops-queue-title">Đang chờ xử lý</h2>
        <ExplodedGrid>
          {queues.map(({ href, label, count, icon: Icon }) => (
            <Link className="ops-card" data-count={count} key={href} href={href}>
              <span className="ops-face" aria-hidden="true" />
              <span className="ops-icon">
                <Icon size={23} strokeWidth={1.8} aria-hidden />
              </span>
              <ArrowUpRight className="ops-open" size={20} aria-hidden />
              <strong>{count}</strong>
              <span className="ops-label">{label}</span>
            </Link>
          ))}
        </ExplodedGrid>
      </section>
      <div className="ops-bottom">
        <section className="ops-list">
          <h2>Nội dung và AI</h2>
          {monitor.map(({ href, label, count, icon: Icon, note }) => (
            <Link key={href} href={href}>
              <Icon size={19} aria-hidden />
              <span>
                {label}
                {note && <small>{note}</small>}
              </span>
              <b>{count}</b>
              <ChevronRight size={16} aria-hidden />
            </Link>
          ))}
        </section>
        <section className="ops-list ops-shortcuts">
          <h2>Thao tác nhanh</h2>
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}>
              <Icon size={20} aria-hidden />
              <span>{label}</span>
              <ArrowUpRight size={17} aria-hidden />
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
