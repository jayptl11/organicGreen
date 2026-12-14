import type { Metadata } from "next";
import Link from "next/link";
import { AIKnowledgePanel } from "@/components/ai-knowledge-panel";
import { AISettingsForm } from "@/components/ai-settings-form";
import { aiProviders, moderationModes } from "@/lib/ai-config";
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
    <h1>Cấu hình AI</h1>
    <section className="detail-panel admin-panel ai-settings-panel">
      <p className="dim">{config.hasKey ? `${aiProviders[config.provider]} · ${config.model} · Đã lưu key` : "Chưa gắn API key."}</p>
      <p className="dim">Chatbox {config.chat_enabled ? "đang bật" : "đang tắt"} · Kiểm duyệt {moderationModes[config.moderation_mode].toLowerCase()}</p>
      <p className="dim">Hôm nay dùng {usage.chat}/{config.chat_daily_limit} lượt gọi AI cho chatbox và {usage.moderation}/{config.moderation_daily_limit} lượt duyệt.</p>
      <AISettingsForm config={config} connections={connections ?? []} />
    </section>
    <AIConnectionPanel connections={connections} />
    <AIKnowledgePanel documents={documents} demo={admin.demo} />
    <p className="product-actions"><Link className="inline-link" href="/quan-tri/lich-su-chat?muc=chua-tra-loi">Xem câu hỏi chưa trả lời được</Link></p>
  </>;
}
