"use client";

import { useActionState, useState } from "react";
import { editAIPendingPostAction, previewAIPostAction, retryAIPostAction, saveAIPostSettingsAction } from "@/app/ai-post-actions";
import { fluxModel, imageModels, type AIConnection } from "@/lib/ai-connections";
import { aiPostModes, type AIPostSettings } from "@/lib/ai-post-config";
import { communityTitleLimit, topics, type PostContent } from "@/lib/community";
import { AIModelPicker } from "./ai-model-picker";

function Feedback({ state }: { state: { error?: string; message?: string } }) {
  return state.error ? <p className="form-message error-message" role="alert">{state.error}</p> :
    state.message ? <p className="form-message success-message" role="status">{state.message}</p> : null;
}

export function AIPostSettingsForm({ settings, connections }: { settings: AIPostSettings; connections: AIConnection[] }) {
  const [state, save, pending] = useActionState(saveAIPostSettingsAction, {});
  const [mode, setMode] = useState(settings.mode);
  const [runTime, setRunTime] = useState(settings.run_time);
  const [topic, setTopic] = useState(settings.topic);
  const [subjects, setSubjects] = useState(settings.subjects.join("\n"));
  const [writer, setWriter] = useState(settings.writer_id ?? "");
  const [writerModel, setWriterModel] = useState(settings.writer_model);
  const [image, setImage] = useState(settings.image_id ?? "");
  const [imageModel, setImageModel] = useState(settings.image_model);
  return <form action={save} className="form">
    <input type="hidden" name="revision" value={settings.revision} />
    <div className="fields-grid">
      <label className="field">Chế độ<select name="mode" value={mode} onChange={event => setMode(event.target.value as AIPostSettings["mode"])}>
        {Object.entries(aiPostModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Giờ chạy tại Việt Nam<input name="run_time" type="time" value={runTime} onChange={event => setRunTime(event.target.value)} required /></label>
      <label className="field">Chuyên mục<select name="topic" value={topic} onChange={event => setTopic(event.target.value as AIPostSettings["topic"])}>
        {Object.entries(topics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </div>
    <label className="field">Chủ đề được phép, mỗi dòng một chủ đề
      <textarea name="subjects" rows={5} required maxLength={3400} value={subjects} onChange={event => setSubjects(event.target.value)} />
    </label>
    <div className="fields-grid">
      <fieldset className="ai-settings-group form">
        <legend>Viết bài</legend>
        <label className="field">Kết nối viết bài<select name="writer_id" value={writer} onChange={event => {
          setWriter(event.target.value); setWriterModel("");
        }}>
          <option value="">Dùng cấu hình chat hiện tại</option>
          {connections.filter(item => item.provider !== "cloudflare").map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        {writer && <AIModelPicker key={writer} label="Model viết bài" name="writer_model" kind="text" connectionId={writer}
          value={writerModel} onChange={setWriterModel} />}
      </fieldset>
      <fieldset className="ai-settings-group form">
        <legend>Tạo ảnh</legend>
        <label className="field">Kết nối tạo ảnh<select name="image_id" value={image} onChange={event => {
          const id = event.target.value;
          setImage(id);
          setImageModel(connections.find(item => item.id === id)?.provider === "cloudflare" ? fluxModel : "");
        }}>
          <option value="">Chọn kết nối tạo ảnh</option>
          {connections.filter(item => Object.hasOwn(imageModels, item.provider)).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        {image && <AIModelPicker key={image} label="Model tạo ảnh" name="image_model" kind="image" connectionId={image}
          value={imageModel} onChange={setImageModel} manualAllowed={false} />}
      </fieldset>
    </div>
    <Feedback state={state} />
    <div className="product-actions"><button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cấu hình bài viết AI"}</button></div>
  </form>;
}

export function AIPostPreview() {
  const [state, generate, pending] = useActionState(previewAIPostAction, {});
  return <section className="detail-panel admin-panel">
    <h2>Xem trước bài viết</h2>
    <p className="dim">Tạo một bài mẫu bằng cấu hình đã lưu. Lượt thử dùng hạn mức của nhà cung cấp.</p>
    <form action={generate} className="product-actions">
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

export function AIPostRetry({ date }: { date: string }) {
  const [state, retry, pending] = useActionState(retryAIPostAction, {});
  return <form action={retry}>
    <input type="hidden" name="date" value={date} />
    <button className="button outline" disabled={pending}>{pending ? "Đang chạy…" : "Thử lại"}</button>
    <Feedback state={state} />
  </form>;
}

export function AIReviewEditor({ id, revision, content }: { id: string; revision: number; content: PostContent }) {
  const [state, save, pending] = useActionState(editAIPendingPostAction, {});
  const [title, setTitle] = useState(content.title);
  const [body, setBody] = useState(content.body);
  return <form action={save} className="form">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="revision" value={revision} />
    <label className="field">Tiêu đề<input name="title" value={title} onChange={event => setTitle(event.target.value)} maxLength={communityTitleLimit} required /></label>
    <label className="field">Nội dung<textarea name="body" rows={6} value={body} onChange={event => setBody(event.target.value)} maxLength={6000} required /></label>
    <Feedback state={state} />
    <div className="product-actions"><button className="button outline" disabled={pending}>{pending ? "Đang lưu…" : "Lưu bản chờ duyệt"}</button></div>
  </form>;
}
