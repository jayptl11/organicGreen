"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { saveAIAction } from "@/app/ai-actions";
import { aiProviders, deepSeekModels, type AISettingsView } from "@/lib/ai-config";
import type { AIConnectionView } from "@/lib/ai-connections";
import { AIKeyStatus, connectionOptionLabel } from "./ai-connection-panel";
import { AIModelPicker } from "./ai-model-picker";

export function AISettingsForm({ config, connections = [] }: { config: AISettingsView; connections?: AIConnectionView[] }) {
  const [state, action, pending] = useActionState(saveAIAction, {});
  const [provider, setProvider] = useState(config.provider);
  const [model, setModel] = useState(config.model);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(config.base_url);
  const [connectionId, setConnectionId] = useState(config.connection_id ?? "");
  const [credentialRevision, setCredentialRevision] = useState(0);
  useEffect(() => { if (state.saved) setApiKey(""); }, [state]);
  const connection = connections.find(item => item.id === connectionId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    if (!data.has("intent")) data.set("intent", "save");
    startTransition(() => action(data));
  }

  return <form action={action} onSubmit={submit} className="form ai-task-form">
    <input type="hidden" name="revision" value={config.revision} />
    <input type="hidden" name="chat_only" value="1" />
    <input type="hidden" name="moderation_daily_limit" value={config.moderation_daily_limit} />
    <input type="hidden" name="use_existing_chat_key" value={!connectionId && config.hasKey && provider === config.provider ? "1" : ""} />
    {connections.length > 0 && <label className="field">Kết nối cho Chatbox
      <select name="connection_id" value={connectionId} onChange={event => {
        const id = event.target.value;
        const next = connections.find(item => item.id === id);
        setConnectionId(id);
        if (next && next.provider !== "cloudflare") setProvider(next.provider);
        if (!id) setProvider(config.provider);
        setModel(id === config.connection_id || !id ? config.model : "");
        setApiKey("");
      }}>
        <option value="">Kết nối nhập trực tiếp</option>
        {connections.filter(item => item.provider !== "cloudflare").map(item => <option key={item.id} value={item.id}>{connectionOptionLabel(item)}</option>)}
      </select>
      {connection && <AIKeyStatus {...connection} />}
    </label>}
    <div className="fields-grid">
      <label className="field">Nhà cung cấp
        {connectionId && <input type="hidden" name="provider" value={provider} />}
        <select name={connectionId ? undefined : "provider"} value={provider} disabled={Boolean(connectionId)} onChange={(event) => {
          const next = event.target.value as AISettingsView["provider"];
          setProvider(next);
          setModel(next === config.provider ? config.model : next === "deepseek" ? deepSeekModels.flash : "");
          setApiKey("");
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
        }} />
      <small>Nhập địa chỉ gốc trước phần /chat/completions.</small>
    </label>}
    {!connectionId && <label className="field">API key
      <input name="api_key" type="password" autoComplete="off" value={apiKey} onChange={(event) => {
        setApiKey(event.target.value); setCredentialRevision(value => value + 1);
      }}
        placeholder={config.hasKey && provider === config.provider ? "Đã lưu key. Bỏ trống để dùng lại." : "Nhập API key mới"} maxLength={1600} />
      {provider === config.provider && <AIKeyStatus {...config} />}
    </label>}
    <div className="fields-grid">
      <label className="profile-check"><input type="checkbox" name="chat_enabled" value="1" defaultChecked={config.chat_enabled} /> Bật Chatbox</label>
      <label className="field">Lượt chat mỗi ngày<input name="chat_daily_limit" type="number" min={1} max={10000} required defaultValue={config.chat_daily_limit} /></label>
    </div>
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="product-actions">
      <button className="button outline" name="intent" value="test" disabled={pending}>{pending ? "Đang kiểm tra…" : "Thử kết nối"}</button>
      <button className="button" name="intent" value="save" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cấu hình"}</button>
    </div>
  </form>;
}
