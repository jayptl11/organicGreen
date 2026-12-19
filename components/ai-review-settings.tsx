"use client";

import { useActionState, useState } from "react";
import { saveAIReviewAction } from "@/app/ai-actions";
import { moderationModeFor, moderationModes, type AISettingsView, type ModerationMode, type ReviewKind } from "@/lib/ai-config";
import type { AIConnectionView } from "@/lib/ai-connections";
import { AIKeyStatus, connectionOptionLabel } from "./ai-connection-panel";
import { AIModelPicker } from "./ai-model-picker";

export function AIReviewSettings({ kind, config, connections }: { kind: ReviewKind; config: AISettingsView; connections: AIConnectionView[] }) {
  const assignment = config[`${kind}_review`];
  const currentId = config[`${kind}_review_connection_id`] ?? (assignment ? "" : config.connection_id ?? "");
  const [connectionId, setConnectionId] = useState(currentId);
  const [model, setModel] = useState(assignment?.model ?? (currentId ? config.model : ""));
  const [mode, setMode] = useState(moderationModeFor(config, kind));
  const [state, action, pending] = useActionState(saveAIReviewAction, {});
  const connection = connections.find(item => item.id === connectionId);
  const post = kind === "post";

  return <form action={action} className="form ai-task-form">
    <input type="hidden" name="kind" value={kind} />
    <input type="hidden" name="revision" value={config.revision} />
    <div className="fields-grid">
      <label className="field">Kết nối<select name="connection_id" value={connectionId} onChange={event => {
        setConnectionId(event.target.value);
        setModel(event.target.value === currentId ? assignment?.model ?? config.model : "");
      }}>
        <option value="">Chọn kết nối đã lưu</option>
        {connections.filter(item => item.provider !== "cloudflare").map(item =>
          <option key={item.id} value={item.id}>{connectionOptionLabel(item)}</option>)}
      </select>{connection && <AIKeyStatus {...connection} />}</label>
      <label className="field">Chế độ duyệt<select name="review_mode" value={mode} onChange={event => setMode(event.target.value as ModerationMode)}>
        {Object.entries(moderationModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    {connectionId && <AIModelPicker key={connectionId} label={post ? "Model đọc nội dung và ảnh" : "Model đọc bình luận"}
      kind={post ? "vision" : "text"} connectionId={connectionId} value={model} onChange={setModel} />}
    {post && <p className="dim">Bài có tệp chưa kiểm tra được sẽ chờ quản trị viên duyệt.</p>}
    {post && <label className="field">Lượt duyệt mỗi ngày, dùng chung cho bài và bình luận
      <input type="number" name="shared_moderation_limit" min={1} max={10000} required defaultValue={config.moderation_daily_limit} />
    </label>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="product-actions">
      <button type="submit" className="button outline" name="intent" value="test" disabled={pending || !connectionId || !model}>{post ? "Thử đọc ảnh" : "Thử model"}</button>
      <button type="submit" className="button" name="intent" value="save" disabled={pending || (mode !== "off" && (!connectionId || !model))}>
        {pending ? "Đang xử lý…" : post ? "Lưu duyệt bài viết" : "Lưu duyệt bình luận"}
      </button>
    </div>
  </form>;
}
