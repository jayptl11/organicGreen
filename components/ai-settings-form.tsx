"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { saveAIAction } from "@/app/ai-actions";
import { aiProviders, deepSeekModels, moderationModes, type AISettingsView } from "@/lib/ai-config";
import { supportsVideoInput, type AIConnection } from "@/lib/ai-connections";
import { AIModelPicker } from "./ai-model-picker";

export function AISettingsForm({ config, connections = [] }: { config: AISettingsView; connections?: AIConnection[] }) {
  const [state, action, pending] = useActionState(saveAIAction, {});
  const [provider, setProvider] = useState(config.provider);
  const [model, setModel] = useState(config.model);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(config.base_url);
  const [video, setVideo] = useState(config.capabilities.video);
  const [connectionId, setConnectionId] = useState(config.connection_id ?? "");
  const [credentialRevision, setCredentialRevision] = useState(0);
  useEffect(() => { if (state.saved) setApiKey(""); }, [state]);
  const deepSeek = provider === "deepseek";
  const supportsImages = !deepSeek || model !== deepSeekModels.pro;
  const supportsVideo = supportsVideoInput({ provider,
    base_url: connections.find(item => item.id === connectionId)?.base_url ?? baseUrl });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (!data.has("intent")) data.set("intent", "save");
    startTransition(() => action(data));
  }

  return <form action={action} onSubmit={submit} className="form">
    <input type="hidden" name="revision" value={config.revision} />
    <input type="hidden" name="use_existing_chat_key" value={!connectionId && config.hasKey && provider === config.provider ? "1" : ""} />
    {connections.length > 0 && <label className="field">Kết nối dùng cho chat và kiểm duyệt
      <select name="connection_id" value={connectionId} onChange={event => {
        const id = event.target.value;
        const next = connections.find(item => item.id === id);
        setConnectionId(id);
        if (next && next.provider !== "cloudflare") setProvider(next.provider);
        if (!id) setProvider(config.provider);
        setModel(id === config.connection_id || !id ? config.model : "");
        setVideo((id === config.connection_id || !id) && config.capabilities.video);
        setApiKey("");
      }}>
        <option value="">Kết nối nhập trực tiếp</option>
        {connections.filter(item => item.provider !== "cloudflare").map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
    </label>}
    <div className="fields-grid">
      <label className="field">Nhà cung cấp
        {connectionId && <input type="hidden" name="provider" value={provider} />}
        <select name={connectionId ? undefined : "provider"} value={provider} disabled={Boolean(connectionId)} onChange={(event) => {
          const next = event.target.value as AISettingsView["provider"];
          setProvider(next);
          setModel(next === config.provider ? config.model : next === "deepseek" ? deepSeekModels.flash : "");
          setApiKey("");
          if (!supportsVideoInput({ provider: next, base_url: baseUrl })) setVideo(false);
        }}>{Object.entries(aiProviders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <AIModelPicker key={`${provider}-${connectionId}-${credentialRevision}`} kind="text" label="Mã model" value={model}
        onChange={setModel} connectionId={connectionId || undefined} />
    </div>
    {!connectionId && provider === "compatible" && <label className="field">Địa chỉ API
      <input name="base_url" type="url" value={baseUrl} placeholder="https://api.example.com/v1" required maxLength={400}
        onChange={event => {
          const address = event.target.value;
          setBaseUrl(address);
          setCredentialRevision(value => value + 1);
          if (!supportsVideoInput({ provider, base_url: address })) setVideo(false);
        }} />
      <small>Nhập địa chỉ gốc trước phần /chat/completions.</small>
    </label>}
    {!connectionId && <label className="field">API key
      <input name="api_key" type="password" autoComplete="off" value={apiKey} onChange={(event) => {
        setApiKey(event.target.value); setCredentialRevision(value => value + 1);
      }}
        placeholder={config.hasKey && provider === config.provider ? "Đã lưu key. Bỏ trống để dùng lại." : "Nhập API key mới"} maxLength={1600} />
    </label>}
    <fieldset className="ai-settings-group">
      <legend>Khả năng cần kiểm tra</legend>
      <p className="dim">{supportsImages
        ? "Kết nối luôn được kiểm tra bằng câu hỏi chữ. Thử ảnh và video dùng nội dung mẫu của Organic Green."
        : "Thử kết nối bằng câu hỏi chữ. Chọn DeepSeek Flash nếu cần kiểm tra ảnh."}</p>
      {supportsImages && <label className="profile-check"><input type="checkbox" name="images" value="1" defaultChecked={config.capabilities.images} /> Đọc ảnh</label>}
      {supportsVideo && <label className="profile-check"><input type="checkbox" name="video" value="1" checked={video} onChange={(event) => setVideo(event.target.checked)} /> Đọc video MP4</label>}
    </fieldset>
    <fieldset className="ai-settings-group">
      <legend>Trạng thái và hạn mức</legend>
      <label className="profile-check"><input type="checkbox" name="chat_enabled" value="1" defaultChecked={config.chat_enabled} /> Bật chatbox AI</label>
      <label className="field">Kiểm duyệt bằng AI
        <select name="moderation_mode" defaultValue={config.moderation_mode}>{Object.entries(moderationModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      {deepSeek && <label className="profile-check"><input type="checkbox" name="comment_moderation" value="1"
        defaultChecked={config.capabilities.commentModeration} /> Tự duyệt riêng bình luận bằng DeepSeek</label>}
      <div className="fields-grid">
        <label className="field">Lượt chat mỗi ngày<input name="chat_daily_limit" type="number" min={1} max={10000} required defaultValue={config.chat_daily_limit} /></label>
        <label className="field">Lượt duyệt mỗi ngày<input name="moderation_daily_limit" type="number" min={1} max={10000} required defaultValue={config.moderation_daily_limit} /></label>
      </div>
    </fieldset>
    {pending && video && <p className="dim" role="status">Đang kiểm tra kết nối và khả năng đọc video mẫu — quá trình này có thể mất 30–90 giây, vui lòng giữ nguyên trang.</p>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="product-actions">
      <button className="button outline" name="intent" value="test" disabled={pending}>{pending ? "Đang kiểm tra…" : "Thử kết nối"}</button>
      <button className="button" name="intent" value="save" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cấu hình"}</button>
    </div>
  </form>;
}
