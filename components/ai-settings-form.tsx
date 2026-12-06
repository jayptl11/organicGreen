"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { saveAIAction } from "@/app/ai-actions";
import { aiProviders, deepSeekModels, moderationModes, type AISettingsView } from "@/lib/ai-config";

export function AISettingsForm({ config }: { config: AISettingsView }) {
  const [state, action, pending] = useActionState(saveAIAction, {});
  const [provider, setProvider] = useState(config.provider);
  const [model, setModel] = useState(config.model);
  const [apiKey, setApiKey] = useState("");
  const [video, setVideo] = useState(config.capabilities.video);
  useEffect(() => { if (state.saved) setApiKey(""); }, [state]);
  const deepSeek = provider === "deepseek";
  const supportsImages = !deepSeek || model !== deepSeekModels.pro;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (!data.has("intent")) data.set("intent", "save");
    startTransition(() => action(data));
  }

  return <form action={action} onSubmit={submit} className="form">
    <input type="hidden" name="revision" value={config.revision} />
    <div className="fields-grid">
      <label className="field">Nhà cung cấp
        <select name="provider" value={provider} onChange={(event) => {
          const next = event.target.value as AISettingsView["provider"];
          setProvider(next);
          setModel(next === config.provider ? config.model : next === "deepseek" ? deepSeekModels.flash : "");
          setApiKey("");
          if (next !== "gemini") setVideo(false);
        }}>{Object.entries(aiProviders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <label className="field">Mã model
        <input name="model" value={model} onChange={(event) => setModel(event.target.value)} list={deepSeek ? "deepseek-models" : undefined}
          placeholder="Mã model do nhà cung cấp công bố" required maxLength={160} />
        {deepSeek && <datalist id="deepseek-models">
          <option value={deepSeekModels.flash} />
          <option value={deepSeekModels.pro} />
        </datalist>}
      </label>
    </div>
    {provider === "compatible" && <label className="field">Địa chỉ API
      <input name="base_url" type="url" defaultValue={config.base_url} placeholder="https://api.example.com/v1" required maxLength={400} />
      <small>Nhập địa chỉ gốc trước phần /chat/completions.</small>
    </label>}
    <label className="field">API key
      <input name="api_key" type="password" autoComplete="off" value={apiKey} onChange={(event) => setApiKey(event.target.value)}
        placeholder={config.hasKey && provider === config.provider ? "Đã lưu key. Bỏ trống để dùng lại." : "Nhập API key mới"} maxLength={1600} />
    </label>
    <fieldset className="ai-settings-group">
      <legend>Khả năng cần kiểm tra</legend>
      <p className="dim">{supportsImages
        ? "Kết nối luôn được kiểm tra bằng câu hỏi chữ. Thử ảnh và video dùng nội dung mẫu của Organic Green."
        : "Thử kết nối bằng câu hỏi chữ. Chọn DeepSeek Flash nếu cần kiểm tra ảnh."}</p>
      {supportsImages && <label className="profile-check"><input type="checkbox" name="images" value="1" defaultChecked={config.capabilities.images} /> Đọc ảnh</label>}
      {provider === "gemini" && <label className="profile-check"><input type="checkbox" name="video" value="1" checked={video} onChange={(event) => setVideo(event.target.checked)} /> Đọc video MP4</label>}
    </fieldset>
    <fieldset className="ai-settings-group">
      <legend>Trạng thái và hạn mức</legend>
      <label className="profile-check"><input type="checkbox" name="chat_enabled" value="1" defaultChecked={config.chat_enabled} /> Bật chatbox AI</label>
      <label className="field">Kiểm duyệt bằng AI
        <select name="moderation_mode" defaultValue={config.moderation_mode}>{Object.entries(moderationModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      <div className="fields-grid">
        <label className="field">Lượt chat mỗi ngày<input name="chat_daily_limit" type="number" min={1} max={10000} required defaultValue={config.chat_daily_limit} /></label>
        <label className="field">Lượt duyệt mỗi ngày<input name="moderation_daily_limit" type="number" min={1} max={10000} required defaultValue={config.moderation_daily_limit} /></label>
      </div>
    </fieldset>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="product-actions">
      <button className="button outline" name="intent" value="test" disabled={pending}>Thử kết nối</button>
      <button className="button" name="intent" value="save" disabled={pending}>{pending ? "Đang xử lý…" : "Lưu cấu hình"}</button>
    </div>
  </form>;
}
