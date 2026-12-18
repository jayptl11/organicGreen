import type { Metadata } from "next";
import Link from "next/link";
import { AIKnowledgePanel } from "@/components/ai-knowledge-panel";
import { AISettingsForm } from "@/components/ai-settings-form";
import { aiProviders, deepSeekCommentModeration, moderationModes } from "@/lib/ai-config";
import { aiSettingsView, aiUsageToday, readAISettings } from "@/lib/ai-store";
import { listAIDocuments } from "@/lib/ai-documents";
import { requireAdmin } from "@/lib/auth";
import { listAIConnections } from "@/lib/ai-connection-store";
import { AIConnectionPanel } from "@/components/ai-connection-panel";
import "@/app/ai-admin.css";

export const metadata: Metadata = { title: "Cấu hình AI" };
export const maxDuration = 180;

export default async function AISettingsPage() {
  const admin = await requireAdmin();
  const [stored, usage, documents, connections] = await Promise.all([
    readAISettings(), aiUsageToday(), listAIDocuments().catch(() => null), listAIConnections().catch(() => null),
  ]);
  const config = aiSettingsView(stored);
  return <>
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Cấu hình AI</h1>
        <p className="dim">Cập nhật tài liệu tư vấn cho chatbox, bật/tắt trợ lý AI và quản lý kết nối nhà cung cấp.</p>
      </div>
      <Link className="button outline" href="/quan-tri/lich-su-chat?muc=chua-tra-loi">Câu hỏi chưa trả lời được</Link>
    </div>

    <section className="detail-panel admin-panel ai-settings-panel" aria-label="Tóm tắt trạng thái AI">
      <p><strong>Trạng thái hiện tại:</strong> Chatbox {config.chat_enabled ? "đang bật" : "đang tắt"} · Kiểm duyệt cộng đồng: {moderationModes[config.moderation_mode].toLowerCase()}</p>
      {deepSeekCommentModeration(config) && <p className="dim">DeepSeek đang tự duyệt riêng bình luận.</p>}
      <p className="dim">{config.hasKey ? `Đang kết nối: ${aiProviders[config.provider]} (${config.model})` : "Chưa gắn khóa kết nối AI."}</p>
      <p className="dim">Hôm nay đã dùng {usage.chat}/{config.chat_daily_limit} lượt chatbox và {usage.moderation}/{config.moderation_daily_limit} lượt kiểm duyệt.</p>
    </section>

    <div id="tai-lieu-ai">
      <AIKnowledgePanel documents={documents} demo={admin.demo} />
    </div>

    <section className="detail-panel admin-panel ai-settings-panel">
      <h2>Bật/tắt Chatbox, Kiểm duyệt & Hạn mức</h2>
      <p className="dim">Phần cấu hình kỹ thuật. Chỉ cần chỉnh khi muốn bật/tắt tính năng, thay hạn mức ngày hoặc đổi mô hình AI.</p>
      <AISettingsForm config={config} connections={connections ?? []} />
    </section>

    <AIConnectionPanel connections={connections} />
  </>;
}
