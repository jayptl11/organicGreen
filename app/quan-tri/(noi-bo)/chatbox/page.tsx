import {
  MessagesSquare,
  Bot,
  ArrowUpRight,
  ThumbsUp,
  ThumbsDown,
  BadgeCheck,
  PhoneCall,
  Handshake,
  ShoppingBag,
  CircleHelp,
  Tag,
} from "lucide-react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { readAISettings } from "@/lib/ai-store";
import { chatMetrics } from "@/lib/chat-metrics";
import { listAIDocuments } from "@/lib/ai-documents";
import { param, type Query } from "@/lib/catalog";
import { AIKnowledgePanel } from "@/components/ai-knowledge-panel";
import { ChatGuidePanel } from "@/components/chat-guide-panel";
import { ChatReport } from "@/components/chat-report";
import { ChatNav } from "@/components/chat-admin-nav";
import { ChatPreview } from "@/components/chat-preview";
import "@/app/ai-admin.css";

export const metadata = { title: "Quản lý Chatbox" };
export const maxDuration = 180;
const labels = {
  opened: "Lượt mở chat",
  asked: "Câu hỏi",
  product: "Hỏi sản phẩm",
  price: "Hỏi giá",
  missing: "Chưa trả lời được",
  leads: "Yêu cầu tư vấn",
  contacted: "Đã liên hệ hoặc chốt",
  won: "Đã chốt",
  positive: "Hữu ích",
  negative: "Chưa hữu ích",
};
const metrics = {
  opened: [MessagesSquare, "lich-su"],
  asked: [Bot, "lich-su"],
  product: [ShoppingBag, ""],
  price: [Tag, ""],
  missing: [CircleHelp, "chua-tra-loi"],
  leads: [PhoneCall, "yeu-cau"],
  contacted: [Handshake, ""],
  won: [BadgeCheck, "yeu-cau?trangthai=won"],
  positive: [ThumbsUp, ""],
  negative: [ThumbsDown, ""],
} as const;
async function Overview() {
  const counts = await chatMetrics().catch(() => null);
  return (
    <section className="detail-panel admin-panel">
      <h2>Hiệu quả Chatbox · 30 ngày qua</h2>
      <p className="dim">
        Các lượt hỏi và yêu cầu được tính riêng. Kết quả liên hệ và chốt đơn dựa trên trạng thái hiện tại của yêu cầu
        gửi từ chat.
      </p>
      {counts ? (
        <div className="chat-kpis">
          {Object.entries(labels).map(([key, label]) => {
            const [Icon, destination] = metrics[key as keyof typeof metrics];
            const content = (
              <>
                <Icon size={20} aria-hidden />
                <strong>{counts[key as keyof typeof counts]}</strong>
                <span>{label}</span>
              </>
            );
            if (!destination) return <div key={key}>{content}</div>;
            const href =
              destination === "lich-su"
                ? "/quan-tri/lich-su-chat"
                : destination === "chua-tra-loi"
                  ? "/quan-tri/lich-su-chat?muc=chua-tra-loi"
                  : "/quan-tri/" + destination;
            return (
              <Link key={key} href={href}>
                {content}
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            );
          })}
        </div>
      ) : (
        <p role="alert">Chưa tải được thống kê. Kiểm tra cấu hình dữ liệu Chatbox.</p>
      )}
      <Link className="inline-link" href="/quan-tri/yeu-cau">
        Xử lý yêu cầu tư vấn →
      </Link>
    </section>
  );
}
export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requireAdmin();
  const query=await searchParams;
  const tab=param(query,"muc");
  const n=Number(param(query,"ngay"));const days=[1,7,30].includes(n)?n:30;
  const settings = tab === "cau-hinh" || tab === "hoi-dap" ? await readAISettings() : null;
  return (
    <div className="ai-console">
      <div className="section-heading">
        <h1>Quản lý Chatbox</h1>
        <Link className="button outline" href="/quan-tri/ai">
          Cấu hình API
        </Link>
      </div>
      <ChatNav active={tab} days={days} />
      {tab === "thu" ? (
        <ChatPreview />
      ) : tab === "tai-lieu" ? (
        <div id="tai-lieu-ai">
          <AIKnowledgePanel documents={await listAIDocuments().catch(() => null)} demo={admin.demo} />
        </div>
      ) : tab === "hoi-dap" || tab === "cau-hinh" ? (
        <ChatGuidePanel
          key={tab}
          settingsOnly={tab === "cau-hinh"}
          revision={settings?.revision ?? 0}
          initial={settings?.chat_guide}
        />
      ) : (
        <> <ChatReport days={days} tab={tab} filter={param(query,"loc").trim().slice(0,80)}/> {!tab && <Overview/>} </>
      )}
    </div>
  );
}
