"use client";

import { useActionState, useState } from "react";
import { saveAIConnectionAction, testAIModelAction } from "@/app/ai-connection-actions";
import { aiProviders } from "@/lib/ai-config";
import { supportsImageGeneration, type AIConnection, type ConnectionProvider } from "@/lib/ai-connections";
import { AIModelPicker } from "./ai-model-picker";

export const connectionProviderLabels = { ...aiProviders, cloudflare: "Cloudflare Workers AI" } as const;

function ConnectionEditor({ connection }: { connection?: AIConnection }) {
  const [state, save, saving] = useActionState(saveAIConnectionAction, {});
  const [provider, setProvider] = useState<ConnectionProvider>(connection?.provider ?? "cloudflare");
  const [baseUrl, setBaseUrl] = useState(connection?.base_url ?? "");
  const [mode, setMode] = useState<"text" | "image">(provider === "cloudflare" ? "image" : "text");
  const [model, setModel] = useState("");
  const [credentialsRevision, setCredentialsRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof testAIModelAction>>>();
  const [testing, setTesting] = useState(false);

  async function test(form: HTMLFormElement | null) {
    if (!form) return;
    setTesting(true);
    setResult(undefined);
    const data = new FormData(form);
    data.set("kind", mode);
    try { setResult(await testAIModelAction(data)); }
    catch { setResult({ error: "Chưa thử được model. Vui lòng thử lại." }); }
    finally { setTesting(false); }
  }

  return <form action={save} className="form">
    <input type="hidden" name="connection_id" value={connection?.id ?? ""} />
    <input type="hidden" name="revision" value={connection?.revision ?? 0} />
    <div className="fields-grid">
      <label className="field">Tên kết nối<input name="label" required maxLength={80} defaultValue={connection?.label} placeholder="Ví dụ: Cloudflare tạo ảnh" /></label>
      {connection ? <label className="field">Nhà cung cấp<input readOnly value={connectionProviderLabels[provider]} /></label> :
        <label className="field">Nhà cung cấp<select name="provider" value={provider} onChange={event => {
          const next = event.target.value as ConnectionProvider;
          setProvider(next);
          setMode(next === "cloudflare" ? "image" : "text");
          setModel("");
          setResult(undefined);
        }}>{Object.entries(connectionProviderLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
      {provider === "cloudflare" && <label className="field">Account ID
        <input name="account_id" required pattern="[a-fA-F0-9]{32}" maxLength={32} readOnly={Boolean(connection)}
          defaultValue={connection?.account_id} onChange={() => setCredentialsRevision(value => value + 1)} />
      </label>}
      {provider === "compatible" && <label className="field">Địa chỉ API
        <input name="base_url" type="url" required maxLength={400} readOnly={Boolean(connection)}
          value={baseUrl} onChange={event => {
            const address = event.target.value;
            setBaseUrl(address);
            setCredentialsRevision(value => value + 1);
            if (!supportsImageGeneration({ provider, base_url: address })) setMode("text");
            setModel("");
            setResult(undefined);
          }} />
      </label>}
      <label className="field">{provider === "cloudflare" ? "API Token" : "API key"}
        <input key={state.id ?? provider} name="api_key" type="password" autoComplete="new-password" maxLength={1600}
          onChange={() => { setCredentialsRevision(value => value + 1); setResult(undefined); }}
          placeholder={connection ? "Đã lưu. Chỉ nhập khi muốn thay." : "Nhập key của nhà cung cấp"} />
      </label>
    </div>
    <div className="product-actions">
      <button className="button" disabled={saving || testing}>{saving ? "Đang lưu…" : "Lưu kết nối"}</button>
    </div>
    {state.message && <p role="status" className="success-message">{state.message}</p>}
    {state.error && <p role="alert" className="error-message">{state.error}</p>}
    <fieldset className="ai-settings-group">
      <legend>Thử model</legend>
      {provider !== "cloudflare" && supportsImageGeneration({ provider, base_url: baseUrl }) && <label className="field">Tác vụ thử
        <select value={mode} onChange={event => { setMode(event.target.value as typeof mode); setModel(""); setResult(undefined); }}>
          <option value="text">Tạo chữ</option><option value="image">Tạo ảnh</option>
        </select>
      </label>}
      <AIModelPicker key={`${provider}-${mode}-${credentialsRevision}`} kind={mode} value={model} onChange={setModel} manualAllowed={mode === "text"} />
      <button type="button" className="button outline" disabled={!model || testing || saving} onClick={event => void test(event.currentTarget.form)}>
        {testing ? "Đang thử…" : mode === "image" ? "Tạo ảnh thử" : "Thử kết nối"}
      </button>
      {result?.error && <p role="alert" className="error-message">{result.error}</p>}
      {result?.message && <p role="status" className="success-message">{result.message}</p>}
      {result?.image && <img className="ai-post-preview" src={result.image} alt="Ảnh thử từ nhà cung cấp AI" />}
    </fieldset>
  </form>;
}

export function AIConnectionPanel({ connections }: { connections: AIConnection[] | null }) {
  const [selected, setSelected] = useState("");
  const connection = connections?.find(item => item.id === selected);
  return <section className="detail-panel admin-panel ai-settings-panel">
    <h2>Kết nối AI</h2>
    {connections ? <>
      <label className="field">Kết nối
        <select value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">Thêm kết nối</option>
          {connections.map(item => <option key={item.id} value={item.id}>{item.label} · {connectionProviderLabels[item.provider]}</option>)}
        </select>
      </label>
      <ConnectionEditor key={connection?.id ?? "new"} connection={connection} />
    </> : <p className="dim">Kho kết nối AI chưa sẵn sàng.</p>}
  </section>;
}
