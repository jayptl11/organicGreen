"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveSiteSection } from "@/app/site-content-actions";
import { contentLimits, contentLink, editableSectionFields, siteSections, type SectionContent, type SectionKey, type SectionValues } from "@/lib/site-content";

type Mode = {
  enabled: boolean;
  active: SectionKey | null;
  open: (key: SectionKey) => void;
  close: (message?: string) => void;
};
const SiteEditing = createContext<Mode | null>(null);

export function SiteEditor({ admin, children }: { admin: boolean; children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState<SectionKey | null>(null);
  const [notice, setNotice] = useState("");
  if (!admin) return children;

  return <SiteEditing.Provider value={{ enabled, active, open: (key) => { setNotice(""); setActive(key); },
    close: (message = "") => { setActive(null); setNotice(message); } }}>
    {children}
    <aside className="site-edit-toolbar" aria-label="Công cụ quản trị trang">
      <span role="status">{notice || (enabled ? "Chọn khối cần sửa" : "")}</span>
      <button type="button" className="button site-edit-toggle" aria-pressed={enabled} disabled={active !== null}
        onClick={() => { setEnabled(!enabled); setNotice(""); }}>{enabled ? "Thoát chỉnh sửa" : "Chỉnh sửa trang"}</button>
    </aside>
  </SiteEditing.Provider>;
}

export function EditableSection<K extends SectionKey>({ section, content, children }: {
  section: K;
  content: SectionContent<K>;
  children: (values: SectionValues<K>, editing: boolean) => ReactNode;
}) {
  const mode = useContext(SiteEditing);
  const [updated, setUpdated] = useState<SectionContent<K> | null>(null);
  const current = updated && updated.revision > content.revision ? updated : content;
  if (!mode?.enabled) return children(current.values, false);
  return <div className="site-edit-region" data-site-section={section}>
    <button className="site-edit-region-button" type="button" onClick={() => mode.open(section)} disabled={mode.active !== null}>
      Sửa <span>{siteSections[section].label}</span>
    </button>
    {mode.active === section ? <SectionDraft section={section} content={current} close={mode.close} onSaved={(saved) => {
      setUpdated(saved);
      mode.close("Đã cập nhật trang.");
    }}>{children}</SectionDraft> : children(current.values, true)}
  </div>;
}

function SectionDraft<K extends SectionKey>({ section, content, children, close, onSaved }: {
  section: K;
  content: SectionContent<K>;
  children: (values: SectionValues<K>, editing: boolean) => ReactNode;
  close: (notice?: string) => void;
  onSaved: (saved: SectionContent<K>) => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Record<string, string>>(content.values);
  const [uploads, setUploads] = useState<Record<string, File>>({});
  const [error, setError] = useState("");
  const [previewOnly, setPreviewOnly] = useState(false);
  const [pending, startTransition] = useTransition();
  const photoUrls = useRef<Record<string, string>>({});
  const panel = useRef<HTMLElement>(null);
  const fields = editableSectionFields(section);
  const heading = `site-editor-${section}`;

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const urls = photoUrls.current;
    return () => { Object.values(urls).forEach((url) => URL.revokeObjectURL(url)); };
  }, []);

  function chooseImage(name: string, file?: File) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError("Ảnh tối đa 2 MB."); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError("Chọn ảnh PNG, JPEG hoặc WebP."); return; }
    if (photoUrls.current[name]) URL.revokeObjectURL(photoUrls.current[name]);
    const url = URL.createObjectURL(file);
    photoUrls.current[name] = url;
    setError("");
    setUploads((current) => ({ ...current, [name]: file }));
    setDraft((current) => ({ ...current, [name]: url }));
  }

  function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Object.values(uploads).reduce((sum, file) => sum + file.size, 0) > 3 * 1024 * 1024) {
      setError("Tổng ảnh mới mỗi lần cập nhật tối đa 3 MB.");
      return;
    }
    const data = new FormData();
    fields.forEach(([name, field]) => {
      if (field.kind !== "image") data.set(name, draft[name] ?? "");
      else if (uploads[name]) data.set(name, uploads[name]);
    });
    setError("");
    startTransition(async () => {
      try {
        const result = await saveSiteSection(section, content.revision, data);
        if (result.values && result.revision) {
          onSaved({ values: result.values as SectionValues<K>, revision: result.revision });
          router.refresh();
        } else setError(result.error || "Chưa cập nhật được nội dung.");
      } catch { setError("Kết nối bị gián đoạn. Vui lòng thử lại."); }
    });
  }

  const original: Record<string, string> = content.values;
  const preview = { ...original, ...Object.fromEntries(fields.map(([name, field]) => {
    const value = draft[name] ?? "";
    const invalidLink = (field.kind === "https" || field.kind === "video") && value && !contentLink(value, field.kind === "https");
    const invalidVideo = field.kind === "video" && !/^(?:https:\/\/|\/[^/]).*\.mp4(?:[?#]|$)/i.test(value);
    return [name, invalidLink || invalidVideo ? original[name] : value];
  })) } as SectionValues<K>;

  return <>
    {children(preview, true)}
    <aside className="site-edit-panel" data-preview-only={previewOnly} aria-labelledby={heading} ref={panel} tabIndex={-1}>
      <header>
        <p>Chỉnh nội dung</p>
        <h2 id={heading}>{siteSections[section].label}</h2>
      </header>
      <form className="site-edit-form" onSubmit={publish} aria-busy={pending}>
        <div className="site-edit-fields" hidden={previewOnly && !error}>
          {fields.map(([name, field]) => <label className="field" key={name}>{field.label}
            {field.kind === "image" ? <>
              {draft[name] && <img className="site-edit-thumbnail" src={draft[name]} alt="" />}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(event) => chooseImage(name, event.currentTarget.files?.[0])} />
              {uploads[name] && <small>{uploads[name].name}</small>}
            </> : field.kind === "long" ? <textarea rows={3} value={draft[name] ?? ""} maxLength={contentLimits[field.kind]}
              required={!field.optional && !previewOnly} disabled={pending} onChange={(event) => setDraft({ ...draft, [name]: event.currentTarget.value })} /> :
              <input value={draft[name] ?? ""} maxLength={contentLimits[field.kind]} required={!field.optional && !previewOnly} disabled={pending}
                type={field.kind === "phone" ? "tel" : "text"} inputMode={field.kind === "year" ? "numeric" : undefined}
                onChange={(event) => setDraft({ ...draft, [name]: event.currentTarget.value })} />}
            {field.kind === "video" && <small>Dùng đường dẫn công khai tới tệp .mp4.</small>}
          </label>)}
        </div>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        <div className="site-edit-actions">
          <button type="button" className="button outline" disabled={pending} onClick={() => close()}>Hủy</button>
          <button type="button" className="button outline" disabled={pending} onClick={() => setPreviewOnly(!previewOnly)}>
            {previewOnly ? "Tiếp tục sửa" : "Xem trước"}
          </button>
          <button type="submit" className="button" disabled={pending}>{pending ? "Đang cập nhật…" : "Cập nhật trang"}</button>
        </div>
      </form>
    </aside>
  </>;
}
