import type { Metadata } from "next";
import { AISettingsForm } from "@/components/ai-settings-form";
import { aiProviders, moderationModes } from "@/lib/ai-config";
import { aiSettingsView, aiUsageToday, readAISettings } from "@/lib/ai-store";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Cấu hình AI" };
export const maxDuration = 180;

export default async function AISettingsPage() {
  await requireAdmin();
  const [stored, usage] = await Promise.all([readAISettings(), aiUsageToday()]);
  const config = aiSettingsView(stored);
  return <>
    <h1>Cấu hình AI</h1>
    <section className="detail-panel admin-panel ai-settings-panel">
      <p className="dim">{config.hasKey ? `${aiProviders[config.provider]} · ${config.model} · Đã lưu key` : "Chưa gắn API key."}</p>
      <p className="dim">Chatbox {config.chat_enabled ? "đang bật" : "đang tắt"} · Kiểm duyệt {moderationModes[config.moderation_mode].toLowerCase()}</p>
      <p className="dim">Hôm nay dùng {usage.chat}/{config.chat_daily_limit} lượt chat và {usage.moderation}/{config.moderation_daily_limit} lượt duyệt.</p>
      <AISettingsForm config={config} />
    </section>
  </>;
}
