"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Pencil, X } from "lucide-react";
import { journeyGalleries } from "@/lib/site-content";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { prepareSiteVideoUpload, saveSiteSection } from "@/app/site-content-actions";
import { contentLimits, contentLink, editableSectionFields, siteSections, type SectionContent, type SectionKey, type SectionValues } from "@/lib/site-content";
import { hasMp4Header, siteVideoMaxMb, siteVideoMime, validSiteVideoSize } from "@/lib/site-video";

type Mode = {
  enabled: boolean;
  active: SectionKey | null;
  open: (key: SectionKey) => void;
  close: (message?: string) => void;
};
const SiteEditing = createContext<Mode | null>(null);

export function SiteEditor({ admin, children }: { admin: boolean; children: ReactNode }) {
  const search = useSearchParams();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [enabled, setEnabled] = useState(() => admin && search.get("chinh-sua") === "1");
  const [active, setActive] = useState<SectionKey | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { setMounted(true); }, []);
  const sections: SectionKey[] = pathname === "/" ? ["home-hero", "home-intro", "home-journey", "home-cta"] :
    pathname === "/gioi-thieu" ? ["about-hero", "about-story", "about-cta"] : ["contact-hero", "contact-details"];
  function open(key: SectionKey) {
    document.querySelector(`[data-site-section="${key}"]`)?.scrollIntoView({ block: "start", behavior: "instant" });
    setNotice("");
    setActive(key);
  }
  if (!admin) return children;

  return <SiteEditing.Provider value={{ enabled, active, open,
    close: (message = "") => { setActive(null); setNotice(message); } }}>
    {mounted && createPortal(<aside className="site-edit-toolbar" data-editing={enabled} data-panel-open={active !== null} aria-label="Công cụ quản trị trang">
      <span className="site-edit-status" role="status">{notice || (enabled ? "Chọn phần nội dung cần chỉnh sửa" : "Bạn đang xem trang với quyền quản trị")}</span>
      {enabled && <label className="site-edit-section-select"><span className="sr-only">Phần cần chỉnh sửa</span>
        <select value={active ?? ""} disabled={active !== null} onChange={event => { if (event.target.value) open(event.target.value as SectionKey); }}>
          <option value="">Chọn phần cần sửa</option>
          {sections.map(key => <option key={key} value={key}>{siteSections[key].label}</option>)}
        </select>
      </label>}
      <Link className="button outline site-edit-return" href="/quan-tri/noi-dung">Về quản trị</Link>
      <button type="button" className="button site-edit-toggle" aria-pressed={enabled} disabled={active !== null}
        onClick={() => { setEnabled(!enabled); setNotice(""); }}><Pencil size={16} aria-hidden="true" />{enabled ? "Kết thúc" : "Chỉnh sửa trang"}</button>
    </aside>, document.body)}
    {children}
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
  const [albumIndex, setAlbumIndex] = useState(0);
  const album = section === "home-journey" ? journeyGalleries[albumIndex] : null;
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [pending, startTransition] = useTransition();
  const previewUrls = useRef<Record<string, string>>({});
  const uploadedVideo = useRef<{ file: File; filename: string } | null>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const fields = editableSectionFields(section);
  const heading = `site-editor-${section}`;

  useEffect(() => {
    const dialog = panel.current;
    if (!dialog) return;
    if (previewOnly) {
      dialog.close();
      if (album) document.getElementById(album.id)?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    else if (!dialog.open) dialog.showModal();
  }, [previewOnly, album]);

  useEffect(() => {
    const urls = previewUrls.current;
    return () => { Object.values(urls).forEach((url) => URL.revokeObjectURL(url)); };
  }, []);

  useEffect(() => { if (error) setPreviewOnly(false); }, [error]);

  function chooseMedia(name: string, video: boolean, file?: File) {
    if (!file) return;
    if (video) {
      if (!validSiteVideoSize(file.size) || !/\.mp4$/i.test(file.name)) { setError(`Chọn video MP4 tối đa ${siteVideoMaxMb} MB.`); return; }
    } else {
      if (file.size > 2 * 1024 * 1024) { setError("Ảnh tối đa 2 MB."); return; }
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setError("Chọn ảnh PNG, JPEG hoặc WebP."); return; }
    }
    if (previewUrls.current[name]) URL.revokeObjectURL(previewUrls.current[name]);
    const url = URL.createObjectURL(file);
    previewUrls.current[name] = url;
    setError("");
    setUploads((current) => ({ ...current, [name]: file }));
    setDraft((current) => ({ ...current, [name]: url }));
  }

  async function chooseGalleryImage(name: string, file?: File) {
    if (!file || processingPhoto) return;
    setProcessingPhoto(true);
    try {
      const { prepareProductImage } = await import("@/lib/product-image-upload");
      const prepared = await prepareProductImage(file, { targetBytes: 330 * 1024 });
      chooseMedia(name, false, prepared.file);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Chưa xử lý được ảnh. Vui lòng thử lại.");
    } finally {
      setProcessingPhoto(false);
    }
  }

  function moveImage(position: number, offset: number) {
    if (!album) return;
    const order = [...draft[album.order]];
    const [moved] = order.splice(position, 1);
    order.splice(position + offset, 0, moved);
    setDraft({ ...draft, [album.order]: order.join("") });
  }

  function validateAlbums() {
    if (!album) return true;
    const incomplete = journeyGalleries.findIndex(group =>
      !draft[group.title].trim() || !draft[group.copy].trim() ||
      group.photos.some(photo => !draft[photo.alt].trim()));
    if (incomplete < 0) return true;
    setAlbumIndex(incomplete);
    setError("Vui lòng điền đủ tiêu đề, nội dung và mô tả ảnh của phần này.");
    setPreviewOnly(false);
    return false;
  }

  function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (processingPhoto || !validateAlbums()) return;
    const imageBytes = fields.reduce((sum, [name, field]) => sum + (field.kind === "image" ? uploads[name]?.size ?? 0 : 0), 0);
    if (imageBytes > 3 * 1024 * 1024) {
      setError("Tổng ảnh mới mỗi lần cập nhật tối đa 3 MB.");
      return;
    }
    const data = new FormData();
    fields.forEach(([name, field]) => {
      if (field.kind === "image") {
        if (uploads[name]) data.set(name, uploads[name]);
      } else if (field.kind !== "video") data.set(name, draft[name] ?? "");
    });
    setError("");
    startTransition(async () => {
      try {
        const video = uploads.video;
        if (video) {
          if (uploadedVideo.current?.file !== video) {
            setUploadingVideo(true);
            if (!hasMp4Header(new Uint8Array(await video.slice(0, 12).arrayBuffer()))) {
              setError("File đã chọn chưa phải video MP4 hợp lệ.");
              return;
            }
            const target = await prepareSiteVideoUpload(video.size);
            if (!target.uploadUrl) { setError(target.error || "Chưa mở được nơi lưu video."); return; }
            const response = await fetch(target.uploadUrl, { method: "PUT", headers: { "Content-Type": siteVideoMime }, body: video });
            if (!response.ok) { setError("Chưa tải được video. Vui lòng thử lại."); return; }
            uploadedVideo.current = { file: video, filename: target.filename };
            setUploadingVideo(false);
          }
          data.set("video", uploadedVideo.current.filename);
        }
        const result = await saveSiteSection(section, content.revision, data);
        if (result.values && result.revision) {
          onSaved({ values: result.values as SectionValues<K>, revision: result.revision });
          router.refresh();
        } else setError(result.error || "Chưa cập nhật được nội dung.");
      } catch { setError("Kết nối bị gián đoạn. Vui lòng thử lại."); }
      finally { setUploadingVideo(false); }
    });
  }

  const original: Record<string, string> = content.values;
  const isDirty = Object.keys(uploads).length > 0 || fields.some(([name]) => (draft[name] ?? "") !== (original[name] ?? ""));
  function cancel() {
    if (!pending && !processingPhoto && (!isDirty || window.confirm("Hủy các thay đổi chưa lưu trong khối này?"))) close();
  }
  useEffect(() => {
    if (!isDirty && !pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, pending]);
  useEffect(() => {
    if (!isDirty && !pending) return;
    const guard = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin === location.origin && destination.pathname === location.pathname && destination.search === location.search) return;
      if (pending || !window.confirm("Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, [isDirty, pending]);
  const preview = { ...original, ...Object.fromEntries(fields.map(([name, field]) => {
    const value = draft[name] ?? "";
    const invalidLink = field.kind === "https" && value && !contentLink(value);
    return [name, invalidLink ? original[name] : value];
  })) } as SectionValues<K>;

  return <>
    {children(preview, true)}
    <dialog className="site-edit-panel" aria-modal="true" data-preview-only={previewOnly} aria-labelledby={heading} ref={panel}
      onCancel={event => { event.preventDefault(); cancel(); }}>
      <header>
        <div><p>Chỉnh nội dung</p><h2 id={heading}>{siteSections[section].label}</h2></div>
        <button type="button" className="site-edit-close" aria-label="Đóng bảng chỉnh sửa" disabled={pending} onClick={cancel}><X size={20} aria-hidden="true" /></button>
      </header>
      <form id={`${heading}-form`} className="site-edit-form" onSubmit={publish} aria-busy={pending}>
        {album && <div className="gallery-editor-nav" role="group" aria-label="Chọn bộ ảnh">
          {journeyGalleries.map((group, i) => <button key={group.id} type="button" aria-pressed={albumIndex === i}
            disabled={pending} onClick={() => { setAlbumIndex(i); setError(""); }}>
            {["Nhà máy", "Trang trại", "Thức ăn"][i]}
          </button>)}
        </div>}
        <div className="site-edit-fields" key={album?.id} hidden={previewOnly && !error}>
          {album ? <>
            <label className="field">Tiêu đề
              <input value={draft[album.title]} required disabled={pending} maxLength={contentLimits.text}
                onChange={event => setDraft({ ...draft, [album.title]: event.target.value })} />
            </label>
            <label className="field">Nội dung
              <textarea rows={3} value={draft[album.copy]} required disabled={pending} maxLength={contentLimits.long}
                onChange={event => setDraft({ ...draft, [album.copy]: event.target.value })} />
            </label>
            <small>Ảnh đầu tiên hiện trước. Dùng mũi tên để đổi thứ tự. Chọn ảnh PNG, JPEG hoặc WebP tối đa 20 MB.</small>
            {[...draft[album.order]].map((id, position) => {
              const photo = album.photos[Number(id) - 1];
              return <div className="gallery-editor-photo" key={photo.src}>
                <img src={draft[photo.src]} alt={draft[photo.alt]} />
                <div className="gallery-editor-info">
                  <strong>{position + 1}. {photo.label}</strong>
                  <label className="gallery-editor-upload">Thay ảnh
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending || processingPhoto}
                      aria-label={`Thay ảnh ${photo.label}`} onChange={event => {
                        void chooseGalleryImage(photo.src, event.target.files?.[0]);
                        event.target.value = "";
                      }} />
                  </label>
                </div>
                <div className="gallery-editor-move">
                  <button type="button" aria-label={`Đưa ảnh ${photo.label} lên`} disabled={pending || position === 0}
                    onClick={() => moveImage(position, -1)}><ArrowUp size={18} /></button>
                  <button type="button" aria-label={`Đưa ảnh ${photo.label} xuống`} disabled={pending || position === 2}
                    onClick={() => moveImage(position, 1)}><ArrowDown size={18} /></button>
                </div>
                <label className="field">Mô tả ảnh
                  <input value={draft[photo.alt]} required disabled={pending} maxLength={contentLimits.text}
                    onChange={event => setDraft({ ...draft, [photo.alt]: event.target.value })} />
                </label>
              </div>;
            })}
          </> : fields.map(([name, field]) => <label className="field" key={name}>{field.label}
            {field.kind === "image" ? <>
              {draft[name] && <img className="site-edit-thumbnail" src={draft[name]} alt="" />}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={(event) => chooseMedia(name, false, event.currentTarget.files?.[0])} />
              {uploads[name] && <small>{uploads[name].name}</small>}
            </> : field.kind === "video" ? <>
              <input type="file" accept="video/mp4,.mp4" disabled={pending} onChange={(event) => chooseMedia(name, true, event.currentTarget.files?.[0])} />
              <small>{uploads[name] ? `Đã chọn ${uploads[name].name}` : `Chọn file MP4 tối đa ${siteVideoMaxMb} MB.`}</small>
            </> : field.kind === "long" ? <textarea rows={3} value={draft[name] ?? ""} maxLength={contentLimits[field.kind]}
              required={!field.optional && !previewOnly} disabled={pending} onChange={(event) => setDraft({ ...draft, [name]: event.currentTarget.value })} /> :
              <input value={draft[name] ?? ""} maxLength={contentLimits[field.kind]} required={!field.optional && !previewOnly} disabled={pending}
                type={field.kind === "phone" ? "tel" : "text"} inputMode={field.kind === "year" ? "numeric" : undefined}
                onChange={(event) => setDraft({ ...draft, [name]: event.currentTarget.value })} />}
            {/^alt\d?$/.test(name) && <small>Dùng khi ảnh không hiện hoặc khi khách sử dụng trình đọc màn hình.</small>}
            {name === "zalo" && <small>Dán liên kết lấy từ nút Chia sẻ trên Zalo. Để trống nếu chưa dùng kênh này.</small>}
            {name === "messenger" && <small>Dán liên kết nhắn tin của trang Facebook. Để trống nếu chưa dùng kênh này.</small>}
          </label>)}
        </div>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        <div className="site-edit-actions">
          <button type="button" className="button outline" disabled={pending || processingPhoto} onClick={cancel}>Hủy</button>
          <button type="button" className="button outline" disabled={pending || processingPhoto} onClick={() => { if (validateAlbums()) { setError(""); setPreviewOnly(!previewOnly); } }}>
            {previewOnly ? "Tiếp tục sửa" : "Xem trước"}
          </button>
          <button type="submit" className="button" disabled={pending || processingPhoto}>
            {processingPhoto ? "Đang xử lý ảnh…" : uploadingVideo ? "Đang tải video…" : pending ? "Đang cập nhật…" : "Cập nhật trang"}
          </button>
        </div>
      </form>
    </dialog>
    {previewOnly && createPortal(<aside className="site-edit-toolbar site-edit-preview-controls" aria-label="Xem trước thay đổi">
      <span className="site-edit-status">Đang xem trước · Chưa lưu</span>
      <button type="button" className="button outline" disabled={pending} onClick={() => setPreviewOnly(false)}>Tiếp tục sửa</button>
      <button type="submit" form={`${heading}-form`} className="button" disabled={pending}>{pending ? "Đang lưu…" : "Lưu thay đổi"}</button>
    </aside>, document.body)}
  </>;
}
