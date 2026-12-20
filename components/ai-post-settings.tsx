"use client";

import { useActionState, useState } from "react";
import { testAIModelAction } from "@/app/ai-connection-actions";
import { editAIPendingPostAction, previewAIPostAction, retryAIPostAction, saveAIPostSettingsAction } from "@/app/ai-post-actions";
import { fluxModel, supportsImageGeneration, type AIConnectionView } from "@/lib/ai-connections";
import { aiPostModes, aiPostScheduleLimit, aiPostSchedules, mainAIPostSlot, type AIPostSchedule, type AIPostSettings } from "@/lib/ai-post-config";
import { communityTitleLimit, topics, type PostContent } from "@/lib/community";
import { AIModelPicker } from "./ai-model-picker";
import { AIKeyStatus, connectionOptionLabel } from "./ai-connection-panel";

function Feedback({ state }: { state: { error?: string; message?: string } }) {
  return state.error ? <p className="form-message error-message" role="alert">{state.error}</p> :
    state.message ? <p className="form-message success-message" role="status">{state.message}</p> : null;
}

function TestPostModel({ id, model, kind }: { id: string; model: string; kind: "text" | "image" }) {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof testAIModelAction>>>({});
  async function test() {
    const data = new FormData();
    data.set("connection_id", id);
    data.set("model", model);
    data.set("kind", kind);
    setPending(true);
    setResult({});
    try { setResult(await testAIModelAction(data)); }
    catch { setResult({ error: "Chưa thử được model. Vui lòng thử lại." }); }
    finally { setPending(false); }
  }
  return <>
    <div className="product-actions"><button type="button" className="button outline" onClick={() => void test()} disabled={!model || pending}>
      {pending ? "Đang thử…" : kind === "image" ? "Tạo ảnh thử" : "Thử viết chữ"}
    </button></div>
    <Feedback state={result} />
    {result.image && <img className="ai-post-preview" src={result.image} alt="Ảnh thử từ model đã chọn" />}
  </>;
}

export function AIPostSettingsForm({ settings, connections, assignmentsOnly = false }: {
  settings: AIPostSettings; connections: AIConnectionView[]; assignmentsOnly?: boolean;
}) {
  const [state, save, pending] = useActionState(saveAIPostSettingsAction, {});
  const [schedules, setSchedules] = useState(() => aiPostSchedules(settings).map(schedule => ({
    ...schedule, subjects: schedule.subjects.join("\n"),
  })));
  const [writer, setWriter] = useState(settings.writer_id ?? "");
  const [writerModel, setWriterModel] = useState(settings.writer_model);
  const [image, setImage] = useState(settings.image_id ?? "");
  const [imageModel, setImageModel] = useState(settings.image_model);
  const writerConnection = connections.find(item => item.id === writer);
  const imageConnection = connections.find(item => item.id === image);
  function updateSchedule(id: string, patch: Partial<(typeof schedules)[number]>) {
    setSchedules(current => current.map(schedule => schedule.id === id ? { ...schedule, ...patch } : schedule));
  }
  function addSchedule() {
    const used = new Set(schedules.map(schedule => schedule.run_time));
    const hour = Array.from({ length: 24 }, (_, index) => `${String((index + 8) % 24).padStart(2, "0")}:00`)
      .find(time => !used.has(time)) ?? "08:00";
    setSchedules([...schedules, { id: crypto.randomUUID(), mode: "off", run_time: hour, topic: "kinh-nghiem", subjects: "" }]);
  }
  const modelFields = <div className="fields-grid">
      <fieldset className="ai-settings-group form">
        <legend>Viết bài</legend>
        <label className="field">Kết nối viết bài<select name="writer_id" value={writer} onChange={event => {
          setWriter(event.target.value); setWriterModel("");
        }}>
          <option value="">Dùng cấu hình chat hiện tại</option>
          {connections.filter(item => item.provider !== "cloudflare").map(item => <option key={item.id} value={item.id}>{connectionOptionLabel(item)}</option>)}
        </select></label>
        {writerConnection && <AIKeyStatus {...writerConnection} />}
        {writer && <AIModelPicker key={writer} label="Model viết bài" name="writer_model" kind="text" connectionId={writer}
          value={writerModel} onChange={setWriterModel} />}
        {writer && <TestPostModel key={`${writer}-${writerModel}`} id={writer} model={writerModel} kind="text" />}
      </fieldset>
      <fieldset className="ai-settings-group form">
        <legend>Tạo ảnh</legend>
        <label className="field">Kết nối tạo ảnh<select name="image_id" value={image} onChange={event => {
          const id = event.target.value;
          setImage(id);
          setImageModel(connections.find(item => item.id === id)?.provider === "cloudflare" ? fluxModel : "");
        }}>
          <option value="">Chọn kết nối tạo ảnh</option>
          {connections.filter(supportsImageGeneration).map(item => <option key={item.id} value={item.id}>{connectionOptionLabel(item)}</option>)}
        </select></label>
        {imageConnection && <AIKeyStatus {...imageConnection} />}
        {image && <AIModelPicker key={image} label="Model tạo ảnh" name="image_model" kind="image" connectionId={image}
          value={imageModel} onChange={setImageModel} manualAllowed={false} />}
        {image && <TestPostModel key={`${image}-${imageModel}`} id={image} model={imageModel} kind="image" />}
      </fieldset>
    </div>;

  return <form action={save} className="form ai-task-form">
    <input type="hidden" name="revision" value={settings.revision} />
    {assignmentsOnly ? modelFields : <>
      <input type="hidden" name="schedules" value={JSON.stringify(schedules)} />
      <p className="dim">Mỗi khung giờ đang bật tạo tối đa một bài mỗi ngày theo giờ Việt Nam. Nhập một đề tài cố định hoặc nhiều đề tài, mỗi dòng một đề tài.</p>
      {schedules.map((schedule, index) => <fieldset key={schedule.id} className="ai-settings-group form">
        <legend>{index === 0 ? "Lịch chính" : `Lịch ${index + 1}`}</legend>
        <div className="fields-grid">
          <label className="field">Giờ chạy<input type="time" value={schedule.run_time}
            onChange={event => updateSchedule(schedule.id, { run_time: event.target.value })} required /></label>
          <label className="field">Chế độ<select value={schedule.mode}
            onChange={event => updateSchedule(schedule.id, { mode: event.target.value as AIPostSchedule["mode"] })}>
            {Object.entries(aiPostModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label className="field">Chuyên mục Cộng đồng<select value={schedule.topic}
            onChange={event => updateSchedule(schedule.id, { topic: event.target.value as AIPostSchedule["topic"] })}>
            {Object.entries(topics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
        </div>
        <label className="field">Đề tài
          <textarea rows={3} required maxLength={3400} value={schedule.subjects}
            onChange={event => updateSchedule(schedule.id, { subjects: event.target.value })} />
        </label>
        {schedule.id !== mainAIPostSlot && <div className="product-actions"><button type="button" className="button outline"
          onClick={() => setSchedules(current => current.filter(entry => entry.id !== schedule.id))}>Gỡ lịch {index + 1}</button></div>}
      </fieldset>)}
      <div className="product-actions"><button type="button" className="button outline" onClick={addSchedule}
        disabled={schedules.length >= aiPostScheduleLimit}>Thêm khung giờ</button></div>
      <details className="ai-assignment ai-post-configuration">
        <summary><strong>Cấu hình AI</strong><span className="dim">Model viết bài và tạo ảnh</span></summary>
        <div className="ai-assignment-body">{modelFields}</div>
      </details>
    </>}
    <Feedback state={state} />
    <div className="product-actions"><button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cấu hình bài viết AI"}</button></div>
  </form>;
}

export function AIPostPreview({ schedules }: { schedules: AIPostSchedule[] }) {
  const [state, generate, pending] = useActionState(previewAIPostAction, {});
  return <section className="detail-panel admin-panel">
    <h2>Xem trước bài viết</h2>
    <p className="dim">Tạo một bài mẫu bằng cấu hình đã lưu. Lượt thử dùng hạn mức của nhà cung cấp.</p>
    <form action={generate} className="product-actions">
      <label className="field">Lịch dùng để tạo thử<select name="slot" disabled={pending}>
        {schedules.map(schedule => <option key={schedule.id} value={schedule.id}>{schedule.run_time} · {schedule.subjects[0]}</option>)}
      </select></label>
      <button className="button outline" disabled={pending}>{pending ? "Đang viết và tạo ảnh…" : "Tạo thử"}</button>
    </form>
    <Feedback state={state} />
    {state.draft && <article className="ai-post-draft">
      <h3>{state.draft.title}</h3><p className="post-body">{state.draft.body}</p>
      <p className="dim">Nguồn tham chiếu · {state.draft.sources.join(", ")}</p>
      {state.image && <img className="ai-post-preview" src={state.image} alt="Ảnh minh họa do AI tạo" />}
    </article>}
  </section>;
}

export function AIPostRetry({ date, slot }: { date: string; slot: string }) {
  const [state, retry, pending] = useActionState(retryAIPostAction, {});
  return <form action={retry}>
    <input type="hidden" name="date" value={date} />
    <input type="hidden" name="slot" value={slot} />
    <button className="button outline" disabled={pending}>{pending ? "Đang chạy…" : "Thử lại"}</button>
    <Feedback state={state} />
  </form>;
}

export function AIReviewEditor({ id, revision, content, onDirtyChange }: {
  id: string; revision: number; content: PostContent; onDirtyChange?: (dirty: boolean) => void;
}) {
  const [state, save, pending] = useActionState(editAIPendingPostAction, {});
  const [title, setTitle] = useState(content.title ?? "");
  const [body, setBody] = useState(content.body);
  const dirty = title !== (content.title ?? "") || body !== content.body;
  return <form action={save} className="form">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="revision" value={revision} />
    <label className="field">Tiêu đề<input name="title" value={title} onChange={event => {
      const next = event.target.value;
      setTitle(next);
      onDirtyChange?.(next !== (content.title ?? "") || body !== content.body);
    }} maxLength={communityTitleLimit} required /></label>
    <label className="field">Nội dung<textarea name="body" rows={6} value={body} onChange={event => {
      const next = event.target.value;
      setBody(next);
      onDirtyChange?.(title !== (content.title ?? "") || next !== content.body);
    }} maxLength={6000} required /></label>
    {dirty && <p className="form-message warning-message" role="status">Bạn vừa sửa nội dung AI — hãy bấm “Lưu bản chờ duyệt” trước khi bấm “Duyệt bài”.</p>}
    <Feedback state={state} />
    <div className="product-actions"><button className="button outline" disabled={pending}>{pending ? "Đang lưu…" : "Lưu bản chờ duyệt"}</button></div>
  </form>;
}
