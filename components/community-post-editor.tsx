"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { publishAdminCommunityPostAction, submitPostAction } from "@/app/community-actions";
import { communityTitleLimit, postImagePath, topics, type PostContent } from "@/lib/community";
import { CommunityVideoUpload, useObjectUrl } from "./community-video-upload";
import { useAdminUnsavedChanges } from "./admin-navigation";

const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxPhotoBytes = 2 * 1024 * 1024;
const maxTotalPhotoBytes = 3 * 1024 * 1024;

type QueuedImage = { id: number; file: File };

async function compressPhotoIfNeeded(file: File, targetBytes = 900 * 1024): Promise<File> {
  if (file.size <= targetBytes || typeof window === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bitmap.close(); return file; }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    for (const quality of [0.84, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size < file.size && blob.size <= maxPhotoBytes) {
        const nextName = file.name.replace(/\.(png|webp|jpe?g)$/i, ".jpg");
        const candidate = new File([blob], nextName, { type: "image/jpeg" });
        if (candidate.size <= targetBytes || quality === 0.6) return candidate;
      }
    }
  } catch {}
  return file;
}

function ComposerPhoto({ file, src, index, remove }: { file?: File; src?: string; index: number; remove: () => void }) {
  const preview = useObjectUrl(file ?? null);
  return <div className="composer-photo">
    {(src || preview) && <img src={src || preview} alt={`Ảnh đính kèm ${index + 1}`} />}
    <button type="button" onClick={remove} aria-label={`Gỡ ảnh ${index + 1}`}><X size={16} aria-hidden="true" /></button>
  </div>;
}

export function PostEditor({ id: initialId, revision, initial, official = false }: {
  id: string; revision: number; initial: PostContent | null; official?: boolean;
}) {
  const [state, action, pending] = useActionState(official ? publishAdminCommunityPostAction : submitPostAction, {});
  const [ready, setReady] = useState(false);
  const [draftId] = useState(initialId);
  const id = revision ? initialId : draftId;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body || "");
  const [topic, setTopic] = useState(initial?.topic || "nhat-ky");
  const [retained, setRetained] = useState(initial?.images ?? []);
  const [images, setImages] = useState<QueuedImage[]>([]);
  const [optimizingImages, setOptimizingImages] = useState(false);
  const [imageError, setImageError] = useState("");
  const [video, setVideo] = useState({ file: initial?.video_file || "", busy: false, keepLink: Boolean(initial?.video), failed: false });
  const nextImageId = useRef(1);
  const totalPhotos = retained.length + images.length;
  const hasContent = Boolean(body.trim() || totalPhotos || video.file || video.keepLink);
  const isDirty = title !== (initial?.title ?? "") || body !== (initial?.body || "") ||
    topic !== (initial?.topic || "nhat-ky") || images.length > 0 ||
    retained.length !== (initial?.images.length ?? 0) || video.file !== (initial?.video_file || "") ||
    video.keepLink !== Boolean(initial?.video);
  useAdminUnsavedChanges(official && (isDirty || pending || video.busy || optimizingImages));

  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (official || !isDirty || pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, official, pending]);

  async function onPickImages(picked: File[]) {
    if (!picked.length) return;
    if (picked.some((file) => file.type && !allowedImageTypes.has(file.type))) {
      setImageError("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.");
      return;
    }
    if (images.length + retained.length + picked.length > 3) {
      setImageError("Mỗi bài chọn tối đa 3 ảnh.");
      return;
    }
    setOptimizingImages(true);
    setImageError("");
    try {
      const processed = await Promise.all(picked.map((file) => compressPhotoIfNeeded(file)));
      const nextList = [...images, ...processed.map((file) => ({ id: nextImageId.current++, file }))];
      const totalSize = nextList.reduce((sum, item) => sum + item.file.size, 0) +
        retained.reduce((sum, file) => sum + (initial?.image_sizes?.[file] || 0), 0);
      if (totalSize > maxTotalPhotoBytes || nextList.some((item) => item.file.size > maxPhotoBytes)) {
        setImageError("Chọn tối đa 3 ảnh, mỗi ảnh tối đa 2 MB và tổng tối đa 3 MB.");
        return;
      }
      setImages(nextList);
    } finally {
      setOptimizingImages(false);
    }
  }

  return <form method="post" className="form community-form composer-form" onSubmit={(event) => {
    event.preventDefault();
    if (!ready || pending || optimizingImages || video.busy || !hasContent) return;
    const data = new FormData(event.currentTarget);
    for (const file of retained) data.append("keep_image", file);
    for (const item of images) data.append("images", item.file);
    data.set("video_file", video.file);
    if (video.keepLink) data.set("keep_video", "1");
    startTransition(() => action(data));
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <label className="field">Tiêu đề (không bắt buộc)
      <input name="title" type="text" maxLength={communityTitleLimit} value={title} onChange={(event) => setTitle(event.target.value)}
        placeholder="Nhập tiêu đề bài viết" />
      {title.length > 0 && <small>{title.length}/{communityTitleLimit} ký tự</small>}
    </label>
    <label className="field composer-body"><span className="skip-visual">Nội dung</span>
      <textarea name="body" rows={4} maxLength={6000} value={body} onChange={(event) => setBody(event.target.value)}
        placeholder="Bạn muốn chia sẻ gì?" />
      {body.length > 0 && <small>{body.length}/6.000 ký tự</small>}
    </label>
    {totalPhotos > 0 && <div className="composer-photos">
      {retained.map((file, index) => <ComposerPhoto key={file} src={postImagePath(id, file)} index={index}
        remove={() => setRetained(retained.filter((entry) => entry !== file))} />)}
      {images.map((item, index) => <ComposerPhoto key={item.id} file={item.file} index={index + retained.length}
        remove={() => setImages(images.filter((entry) => entry.id !== item.id))} />)}
    </div>}
    <div className="composer-media">
      <label className={"button outline community-file" + (totalPhotos >= 3 || optimizingImages ? " is-disabled" : "")}>
        <ImagePlus size={17} aria-hidden="true" />
        {optimizingImages ? "Đang tối ưu ảnh…" : totalPhotos >= 3 ? "Đã đủ 3/3 ảnh" : `Thêm ảnh${totalPhotos ? ` (${totalPhotos}/3)` : ""}`}
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Thêm ảnh"
          disabled={totalPhotos >= 3 || optimizingImages}
          onChange={(event) => {
            const picked = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void onPickImages(picked);
          }} />
      </label>
      <CommunityVideoUpload id={id} revision={revision} initialFile={initial?.video_file} initialLink={initial?.video} official={official}
        onChange={(file, busy, keepLink, failed = false) => setVideo({ file, busy, keepLink, failed })} />
    </div>
    <p className="dim composer-media-hint">Ảnh JPG, PNG, WebP: tối đa 3 ảnh (tự nén nhẹ nếu ảnh lớn). Video MP4: tối đa 50 MB.</p>
    {imageError && <p role="alert" className="form-message error-message">{imageError}</p>}
    {video.failed && <p role="alert" className="form-message error-message">Video chưa tải xong — hãy bấm “Tải lại” hoặc “Gỡ video” để gửi bài.</p>}
    {!hasContent && title.trim().length > 0 && <p className="dim">Thêm nội dung, ảnh hoặc video trước khi {official ? "đăng bài" : "gửi duyệt"}.</p>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="composer-actions">
      <label className="field">Chủ đề<select name="topic" value={topic} onChange={(event) => setTopic(event.target.value as PostContent["topic"])}>
        {Object.entries(topics).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <button className="button" disabled={!ready || pending || optimizingImages || video.busy || !hasContent}>
        {pending ? (official ? "Đang lưu…" : "Đang gửi…") : video.busy && !video.failed ? "Đang tải video…" :
          official ? (revision ? "Lưu thay đổi" : "Đăng công khai") : "Gửi duyệt"}
      </button>
    </div>
  </form>;
}
