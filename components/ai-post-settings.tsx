"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { testAIModelAction } from "@/app/ai-connection-actions";
import { editAIPendingPostAction, previewAIPostAction, retryAIPostAction, saveAIPostSettingsAction } from "@/app/ai-post-actions";
import { fluxModel, supportsImageGeneration, type AIConnectionView } from "@/lib/ai-connections";
import { aiPostModes, aiPostScheduleLimit, aiPostSchedules, aiPostWeekdays, mainAIPostSlot, vietnamDate,
  type AIPostRecurrence, type AIPostSchedule, type AIPostSettings } from "@/lib/ai-post-config";
import { communityTitleLimit, topics, type PostContent } from "@/lib/community";
import { AIModelPicker } from "./ai-model-picker";
import { useAdminDraft, useAdminUnsavedChanges } from "./admin-navigation";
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

export function AIPostSettingsForm({ settings, connections }: {
  settings: AIPostSettings; connections: AIConnectionView[];
}) {
  const [state, save, pending] = useActionState(saveAIPostSettingsAction, {});
  const [writer, setWriter] = useState(settings.writer_id ?? "");
  const [writerModel, setWriterModel] = useState(settings.writer_model);
  const [image, setImage] = useState(settings.image_id ?? "");
  const [imageModel, setImageModel] = useState(settings.image_model);
  useAdminUnsavedChanges(pending || writer !== (settings.writer_id ?? "") || writerModel !== settings.writer_model ||
    image !== (settings.image_id ?? "") || imageModel !== settings.image_model);
  const writerConnection = connections.find(item => item.id === writer);
  const imageConnection = connections.find(item => item.id === image);
  return <form action={save} className="form ai-task-form">
    <input type="hidden" name="revision" value={settings.revision} />
    <div className="fields-grid">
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
    </div>
    <Feedback state={state} />
    <div className="product-actions"><button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu cấu hình AI"}</button></div>
  </form>;
}

function recurrenceLabel(recurrence?: AIPostRecurrence) {
  if (!recurrence || recurrence.kind === "daily") return "Mỗi ngày";
  if (recurrence.kind === "once") return recurrence.date.split("-").reverse().join("/");
  return aiPostWeekdays.filter(([day]) => recurrence.weekdays.includes(day)).map(([, label]) => label).join(", ") || "Chưa chọn thứ";
}

type ScheduleFields = Omit<AIPostSchedule, "subjects"> & { subjects: string };

function AIPostScheduleCard({ schedule, number, revision, isNew = false, onCancel }: {
  schedule: AIPostSchedule; number: number; revision: number; isNew?: boolean; onCancel: () => void;
}) {
  const [edited, setEdited] = useAdminDraft<ScheduleFields>(`ai-schedule:${schedule.id}`);
  const [expanded, setExpanded] = useState(isNew || Boolean(edited));
  const values = edited ?? { ...schedule, subjects: schedule.subjects.join("\n") };
  const recurrence = values.recurrence ?? { kind: "daily" };
  const timeField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (isNew) timeField.current?.focus(); }, [isNew]);
  const [state, save, pending] = useActionState(async (previous: Awaited<ReturnType<typeof saveAIPostSettingsAction>>, form: FormData) => {
    const result = await saveAIPostSettingsAction(previous, form);
    if (result.message) setEdited(undefined);
    return result;
  }, {});
  useAdminUnsavedChanges(Boolean(edited) || isNew || pending, pending ? undefined : "/quan-tri/bai-viet-ai");
  function change(fields: Partial<ScheduleFields>) {
    setEdited(previous => ({ ...(previous ?? values), ...fields }));
  }
  function changeRepeat(kind: string) {
    const next: AIPostRecurrence = kind === "weekly" ? { kind, weekdays: [] } :
      kind === "once" ? { kind, date: vietnamDate() } : { kind: "daily" };
    change({ recurrence: next });
  }
  return <details className="ai-assignment ai-post-schedule" open={expanded}
    onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>
      <strong>Lịch {number}<span className="ai-post-schedule-time">
        {" · "}{recurrence.kind === "once" ? "Ngày " : ""}{recurrenceLabel(recurrence)}{" · "}{values.run_time || "Chọn giờ"}
      </span></strong>
      <span className="tag ai-post-schedule-state">{aiPostModes[values.mode]}</span>
    </summary>
    <form action={save} className="ai-assignment-body form ai-task-form">
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="schedule" value={JSON.stringify(values)} />
      <div className="fields-grid">
        <label className="field">Giờ chạy<input ref={timeField} type="time" value={values.run_time}
          onChange={event => change({ run_time: event.target.value })} required /></label>
        <label className="field">Ngày chạy<select value={recurrence.kind} onChange={event => changeRepeat(event.target.value)}>
          <option value="daily">Mỗi ngày</option>
          <option value="weekly">Theo thứ trong tuần</option>
          <option value="once">Một ngày cụ thể</option>
        </select></label>
        <label className="field">Chuyên mục Cộng đồng<select value={values.topic}
          onChange={event => change({ topic: event.target.value as AIPostSchedule["topic"] })}>
          {Object.entries(topics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="field">Chế độ<select value={values.mode}
          onChange={event => change({ mode: event.target.value as AIPostSchedule["mode"] })}>
          {Object.entries(aiPostModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      {recurrence.kind === "weekly" && <fieldset className="ai-settings-group">
        <legend>Chọn các thứ chạy bài</legend>
        <div className="ai-schedule-weekdays">
          {aiPostWeekdays.map(([day, label]) => <label key={day}>
            <input type="checkbox" checked={recurrence.weekdays.includes(day)} onChange={event => {
              const weekdays = event.target.checked ? [...recurrence.weekdays, day] : recurrence.weekdays.filter(value => value !== day);
              change({ recurrence: { kind: "weekly", weekdays } });
            }} />{label}
          </label>)}
        </div>
      </fieldset>}
      {recurrence.kind === "once" && <label className="field">Ngày cụ thể<input type="date" value={recurrence.date} required
        onChange={event => change({ recurrence: { kind: "once", date: event.target.value } })} /></label>}
      <label className="field">Đề tài
        <textarea rows={3} required maxLength={3400} value={values.subjects}
          onChange={event => change({ subjects: event.target.value })} />
        <small>Mỗi dòng một đề tài.</small>
      </label>
      <Feedback state={state} />
      <div className="product-actions">
        <button className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu khung giờ"}</button>
        {isNew ? <button type="button" className="button outline" disabled={pending} onClick={() => { setEdited(undefined); onCancel(); }}>Hủy</button> :
          schedule.id !== mainAIPostSlot && <button type="submit" className="button outline" name="remove_slot" value={schedule.id} formNoValidate
            disabled={pending}>Gỡ khung giờ</button>}
      </div>
    </form>
  </details>;
}

export function AIPostSchedulesPanel({ settings, connections }: { settings: AIPostSettings; connections: AIConnectionView[] }) {
  const [draft, setDraft] = useAdminDraft<AIPostSchedule>("ai-new-schedule");
  const schedules = aiPostSchedules(settings);
  const savedDraft = Boolean(draft && schedules.some(schedule => schedule.id === draft.id));
  useEffect(() => { if (savedDraft) setDraft(undefined); }, [savedDraft]);
  const newCard = draft && !savedDraft ? draft : undefined;
  const cards = newCard ? [...schedules, newCard] : schedules;
  return <>
    <section className="admin-panel ai-schedules-panel" aria-labelledby="ai-schedule-heading">
      <div className="ai-schedule-toolbar">
        <div>
          <h2 id="ai-schedule-heading">Lịch và chủ đề</h2>
          <p className="dim">Giờ Việt Nam</p>
        </div>
        <button type="button" className="button" disabled={Boolean(newCard) || schedules.length >= aiPostScheduleLimit}
          onClick={() => {
            const hour = Array.from({ length: 24 }, (_, index) => `${String((index + 8) % 24).padStart(2, "0")}:00`)
              .find(time => !schedules.some(schedule => schedule.run_time === time)) ?? "08:00";
            setDraft({ id: crypto.randomUUID(), run_time: hour, topic: "kinh-nghiem", mode: "off", subjects: [] });
          }}><Plus size={17} aria-hidden="true" />Thêm khung giờ</button>
      </div>
      <div className="detail-panel ai-assignment-list ai-schedule-list">
        {cards.map((schedule, index) => <AIPostScheduleCard key={schedule.id} schedule={schedule} number={index + 1}
          revision={settings.revision} isNew={schedule.id === newCard?.id} onCancel={() => setDraft(undefined)} />)}
      </div>
    </section>
    <div className="admin-panel ai-assignment-list">
      <details key={settings.revision} className="ai-assignment ai-post-configuration">
        <summary><strong>Cấu hình AI</strong><span className="dim">Model viết bài và tạo ảnh</span></summary>
        <div className="ai-assignment-body">
          <AIPostSettingsForm key={settings.revision} settings={settings} connections={connections} />
        </div>
      </details>
    </div>
  </>;
}

export function AIPostPreview({ schedules }: { schedules: AIPostSchedule[] }) {
  const [state, generate, pending] = useActionState(previewAIPostAction, {});
  return <section className="detail-panel admin-panel">
    <h2>Xem trước bài viết</h2>
    <p className="dim">Tạo một bài mẫu bằng cấu hình đã lưu. Lượt thử dùng hạn mức của nhà cung cấp.</p>
    <form action={generate} className="product-actions">
      <label className="field">Lịch dùng để tạo thử<select name="slot" disabled={pending}>
        {schedules.map(schedule => <option key={schedule.id} value={schedule.id}>{schedule.run_time} · {recurrenceLabel(schedule.recurrence)} · {schedule.subjects[0]}</option>)}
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
  useAdminUnsavedChanges(dirty || pending);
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
