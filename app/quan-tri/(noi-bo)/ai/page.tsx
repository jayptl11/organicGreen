import type { Metadata } from "next";
import Link from "next/link";
import { AIKnowledgePanel } from "@/components/ai-knowledge-panel";
import { AISettingsForm } from "@/components/ai-settings-form";
import { AIReviewSettings } from "@/components/ai-review-settings";
import { AIPostSettingsForm } from "@/components/ai-post-settings";
import { aiProviders, moderationModeFor, moderationModes } from "@/lib/ai-config";
import { aiSettingsView, aiUsageToday, readAISettings } from "@/lib/ai-store";
import { listAIDocuments } from "@/lib/ai-documents";
import { requireAdmin } from "@/lib/auth";
import { listAIConnectionViews } from "@/lib/ai-connection-store";
import { AIConnectionPanel, AIKeyStatus } from "@/components/ai-connection-panel";
import { aiPostModes } from "@/lib/ai-post-config";
import { readAIPostSettings } from "@/lib/ai-post-store";
import { param, type Query } from "@/lib/catalog";
import "@/app/ai-admin.css";

export const metadata: Metadata = { title: "Cấu hình AI" };
export const maxDuration = 180;

const tabs = [["", "Phân công AI"], ["ket-noi", "Kết nối API"], ["tai-lieu", "Tài liệu Chatbox"]] as const;

export default async function AISettingsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const admin = await requireAdmin();
  const requested = param(await searchParams, "muc");
  const tab = tabs.some(([value]) => value === requested) ? requested : "";
  const [stored, usage, documents, connections, posting] = await Promise.all([
    readAISettings(), tab === "" ? aiUsageToday() : null,
    tab === "tai-lieu" ? listAIDocuments().catch(() => null) : null,
    tab !== "tai-lieu" ? listAIConnectionViews().catch(() => null) : null,
    tab === "" ? readAIPostSettings().catch(() => null) : null,
  ]);
  const config = aiSettingsView(stored);
  const saved = new Map(connections?.map(connection => [connection.id, connection]));
  const chat = config.connection_id ? saved.get(config.connection_id) : undefined;
  return <div className="ai-console">
    <div className="section-heading">
      <div className="admin-page-heading-copy">
        <h1>Cấu hình AI</h1>
        <p className="dim">Chọn kết nối và model cho từng chức năng.</p>
      </div>
      <Link className="button outline" href="/quan-tri/lich-su-chat?muc=chua-tra-loi">Câu hỏi chưa trả lời được</Link>
    </div>

    <nav className="filters ai-console-nav" aria-label="Cấu hình AI">
      {tabs.map(([value, label]) => <Link key={value} href={value ? `/quan-tri/ai?muc=${value}` : "/quan-tri/ai"}
        className={"chip" + (tab === value ? " active" : "")} aria-current={tab === value ? "page" : undefined}>{label}</Link>)}
    </nav>
    {tab === "ket-noi" ? <AIConnectionPanel connections={connections} /> : tab === "tai-lieu" ?
      <div id="tai-lieu-ai"><AIKnowledgePanel documents={documents} demo={admin.demo} /></div> : <>
      {usage && <p className="ai-usage dim">Hôm nay · Chatbox {usage.chat}/{config.chat_daily_limit} · Kiểm duyệt {usage.moderation}/{config.moderation_daily_limit}</p>}
      <div className="ai-assignment-list">
        <details className="detail-panel admin-panel ai-assignment">
          <summary><strong>Chatbox</strong><span>{chat?.label ?? (config.hasKey ? aiProviders[config.provider] : "Chưa gán kết nối")}
            {config.model && <> · <code>{config.model}</code></>}</span><span className="tag">{config.chat_enabled ? "Bật" : "Tắt"}</span></summary>
          <div className="ai-assignment-body"><AISettingsForm key={`chat-${config.revision}`} config={config} connections={connections ?? []} /></div>
        </details>
        {(["comment", "post"] as const).map(kind => {
          const review = config[`${kind}_review`];
          const id = config[`${kind}_review_connection_id`];
          const connection = id ? saved.get(id) : null;
          const label = connection?.label ?? (!review && config.hasKey ? chat?.label ?? aiProviders[config.provider] : "Chưa gán kết nối");
          const model = review?.model ?? (!review && config.hasKey ? config.model : "");
          return <details key={kind} className="detail-panel admin-panel ai-assignment">
            <summary><strong>{kind === "post" ? "Duyệt bài Cộng đồng" : "Duyệt bình luận"}</strong>
              <span>{label}{model && <> · <code>{model}</code></>}</span><span className="tag">{moderationModes[moderationModeFor(config, kind)]}</span></summary>
            <div className="ai-assignment-body"><AIReviewSettings key={`${kind}-${config.revision}`} kind={kind} config={config} connections={connections ?? []} /></div>
          </details>;
        })}
        {posting && <details className="detail-panel admin-panel ai-assignment">
          <summary><strong>Viết bài và tạo ảnh</strong><span>{posting.writer_id ? (saved.get(posting.writer_id)?.label ?? "Viết bài") + " · " + posting.writer_model : "Viết bài dùng Chatbox"}{posting.image_id && <><br />{saved.get(posting.image_id)?.label ?? "Tạo ảnh"} · {posting.image_model}</>}</span>
            <span className="tag">{aiPostModes[posting.mode]}</span></summary>
          <div className="ai-assignment-body">
            <AIPostSettingsForm key={posting.revision} settings={posting} connections={connections ?? []} assignmentsOnly />
            <Link className="inline-link" href="/quan-tri/bai-viet-ai">Lịch và chủ đề bài AI →</Link>
          </div>
        </details>}
      </div>
      {!connections?.length && config.hasKey && <p className="dim">Key Chatbox hiện tại <AIKeyStatus {...config} /></p>}
    </>}
  </div>;
}
