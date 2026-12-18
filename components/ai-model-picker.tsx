"use client";

import { useEffect, useId, useRef, useState } from "react";
import { loadAIModelsAction } from "@/app/ai-connection-actions";
import type { AvailableModel } from "@/lib/ai-connections";

export function AIModelPicker({ name = "model", label = "Model", kind, connectionId, value, onChange, manualAllowed = true }: {
  name?: string; label?: string; kind: "text" | "image" | "vision"; connectionId?: string;
  value: string; onChange: (value: string) => void; manualAllowed?: boolean;
}) {
  const id = useId();
  const [models, setModels] = useState<AvailableModel[]>();
  const [search, setSearch] = useState("");
  const [manual, setManual] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  useEffect(() => () => { request.current++; }, []);
  const visible = models?.filter(model => model.id === value || `${model.name} ${model.id}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim()));

  async function load(form: HTMLFormElement | null) {
    if (!form) return;
    const latest = ++request.current;
    setLoading(true);
    setMessage("");
    const data = new FormData(form);
    if (connectionId) data.set("connection_id", connectionId);
    try {
      const result = await loadAIModelsAction(data);
      if (latest !== request.current) return;
      if (result.error) {
        setModels(undefined);
        setMessage(result.error);
      } else {
        const options = (result.models ?? []).filter(model => model[kind]);
        setModels(options);
        setSearch("");
        setManual(false);
        if (options.length && !options.some(model => model.id === value)) onChange(options[0].id);
        setMessage(options.length ? `Đã tải ${options.length} model.` : "Không tìm thấy model phù hợp.");
      }
    } catch {
      if (latest === request.current) setMessage("Chưa tải được model. Vui lòng thử lại.");
    } finally {
      if (latest === request.current) setLoading(false);
    }
  }

  return <div className="form ai-model-picker">
    {visible && !manual && <label className="field">Tìm model
      <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Tên hoặc mã model" />
    </label>}
    <label className="field" htmlFor={id}>{label}
      {manual || (!models && manualAllowed) ?
        <input id={id} name={name} value={value} maxLength={160} onChange={event => onChange(event.target.value)} aria-describedby={id + "-status"} /> :
        <select id={id} name={name} value={value} onChange={event => onChange(event.target.value)} aria-describedby={id + "-status"}>
          <option value="">Chọn model</option>
          {value && !models?.some(model => model.id === value) && <option value={value}>{value}</option>}
          {visible?.map(model => <option key={model.id} value={model.id}>
            {model.name === model.id ? model.id : `${model.name} · ${model.id}`}
          </option>)}
        </select>}
    </label>
    <div className="product-actions">
      <button type="button" className="button outline" disabled={loading} onClick={event => void load(event.currentTarget.form)}>
        {loading ? "Đang tải…" : "Tải model"}
      </button>
      {manualAllowed && models && <button type="button" className="inline-link link-button" onClick={() => setManual(!manual)}>
        {manual ? "Chọn trong danh sách" : "Nhập mã thủ công"}
      </button>}
    </div>
    <small id={id + "-status"} className="dim" role="status">{message}</small>
  </div>;
}
