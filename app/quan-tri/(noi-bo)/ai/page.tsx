import type { Metadata } from "next";
import { AIKnowledgePanel } from "@/components/ai-knowledge-panel";
import { AISettingsForm } from "@/components/ai-settings-form";
import { aiProviders, moderationModes } from "@/lib/ai-config";
import { aiSettingsView, aiUsageToday, listUnanswered, readAISettings } from "@/lib/ai-store";
import { listAIDocuments } from "@/lib/ai-documents";
import { requireAdmin } from "@/lib/auth";
import { dateInVietnam } from "@/lib/catalog";
import { listAIConnections } from "@/lib/ai-connection-store";
import { AIConnectionPanel } from "@/components/ai-connection-panel";
import "@/app/ai-admin.css";

const reasons = { missing_data: "Thiếu dữ liệu", missing_feed: "Chưa có thức ăn phù hợp", bad_evidence: "Nguồn chưa đủ căn cứ",
  invalid_reply: "Phản hồi AI chưa hợp lệ", unavailable: "Dịch vụ gián đoạn" };

export const metadata: Metadata = { title: "Cấu hình AI" };
export const maxDuration = 180;

export default async function AISettingsPage() {
  const admin = await requireAdmin();
  const [stored, usage, documents, unanswered, connections] = await Promise.all([
    readAISettings(), aiUsageToday(), listAIDocuments().catch(() => null), listUnanswered().catch(() => null),
    listAIConnections().catch(() => null),
  ]);
  const config = aiSettingsView(stored);
  return <>
    <h1>Cấu hình AI</h1>
    <section className="detail-panel admin-panel ai-settings-panel">
      <p className="dim">{config.hasKey ? `${aiProviders[config.provider]} · ${config.model} · Đã lưu key` : "Chưa gắn API key."}</p>
      <p className="dim">Chatbox {config.chat_enabled ? "đang bật" : "đang tắt"} · Kiểm duyệt {moderationModes[config.moderation_mode].toLowerCase()}</p>
      <p className="dim">Hôm nay dùng {usage.chat}/{config.chat_daily_limit} lượt gọi AI cho chatbox và {usage.moderation}/{config.moderation_daily_limit} lượt duyệt.</p>
      <AISettingsForm config={config} connections={connections ?? []} />
    </section>
    <AIConnectionPanel connections={connections} />
    <AIKnowledgePanel documents={documents} demo={admin.demo} />
    <section className="detail-panel admin-panel ai-settings-panel">
      <h2>Câu hỏi chưa trả lời được</h2>
      <p className="dim">Hiển thị tối đa 50 câu gần nhất trong 30 ngày. Số điện thoại, email và đường dẫn được che trước khi lưu.</p>
      {unanswered === null ? <p>Chưa đọc được nhật ký chatbox.</p> : unanswered.length === 0 ? <p>Chưa có câu hỏi nào.</p> :
        <ul className="ai-unanswered-list">{unanswered.map(({ id, question, reason, created_at }) => <li key={id}>
          <p>{question}</p><small className="dim">{reasons[reason]} · {dateInVietnam(created_at)}</small>
        </li>)}</ul>}
    </section>
  </>;
}
