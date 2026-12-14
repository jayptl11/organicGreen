"use client";

import { startTransition, useActionState, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { submitPostAction } from "@/app/community-actions";
import { communityTitleLimit, postImagePath, topics, type PostContent } from "@/lib/community";
import { CommunityVideoUpload, useObjectUrl } from "./community-video-upload";

function ComposerPhoto({ file, src, index, remove }: { file?: File; src?: string; index: number; remove: () => void }) {
  const preview = useObjectUrl(file ?? null);
  return <div className="composer-photo">
    {(src || preview) && <img src={src || preview} alt={`Ảnh đính kèm ${index + 1}`} />}
    <button type="button" onClick={remove} aria-label={`Gỡ ảnh ${index + 1}`}><X size={16} aria-hidden="true" /></button>
  </div>;
}

export function PostEditor({ id: initialId, revision, initial }: { id: string; revision: number; initial: PostContent | null }) {
  const [state, action, pending] = useActionState(submitPostAction, {});
  const [draftId] = useState(initialId);
  const id = revision ? initialId : draftId;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body || "");
  const [retained, setRetained] = useState(initial?.images ?? []);
  const [images, setImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState("");
  const [video, setVideo] = useState({ file: initial?.video_file || "", busy: false, keepLink: Boolean(initial?.video) });
  const hasContent = Boolean(body.trim() || retained.length || images.length || video.file || video.keepLink);

  return <form className="form community-form composer-form" onSubmit={(event) => {
    event.preventDefault();
    if (pending || video.busy || !hasContent) return;
    const data = new FormData(event.currentTarget);
    for (const file of retained) data.append("keep_image", file);
    for (const image of images) data.append("images", image);
    data.set("video_file", video.file);
    if (video.keepLink) data.set("keep_video", "1");
    startTransition(() => action(data));
  }}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="revision" value={revision} />
    <label className="field">Tiêu đề (không bắt buộc)
      <input name="title" type="text" maxLength={communityTitleLimit} value={title} onChange={(event) => setTitle(event.target.value)}
        placeholder="Nhập tiêu đề bài viết" />
    </label>
    <label className="field composer-body"><span className="skip-visual">Nội dung</span>
      <textarea name="body" rows={4} maxLength={6000} value={body} onChange={(event) => setBody(event.target.value)}
        placeholder="Bạn muốn chia sẻ gì?" />
    </label>
    {(retained.length > 0 || images.length > 0) && <div className="composer-photos">
      {retained.map((file, index) => <ComposerPhoto key={file} src={postImagePath(id, file)} index={index}
        remove={() => setRetained(retained.filter((entry) => entry !== file))} />)}
      {images.map((file, index) => <ComposerPhoto key={index + retained.length} file={file} index={index + retained.length}
        remove={() => setImages(images.filter((_, position) => position !== index))} />)}
    </div>}
    <div className="composer-media">
      <label className="button outline community-file"><ImagePlus size={17} aria-hidden="true" /> Thêm ảnh
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" aria-label="Thêm ảnh" onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!picked.length) return;
          const files = [...images, ...picked];
          const size = files.reduce((sum, file) => sum + file.size, 0) +
            retained.reduce((sum, file) => sum + (initial?.image_sizes?.[file] || 0), 0);
          if (files.length + retained.length > 3 || size > 3 * 1024 * 1024 || files.some((file) => file.size > 2 * 1024 * 1024)) {
            setImageError("Chọn tối đa 3 ảnh, mỗi ảnh tối đa 2 MB và tổng tối đa 3 MB.");
            return;
          }
          setImageError("");
          setImages(files);
        }} />
      </label>
      <CommunityVideoUpload id={id} revision={revision} initialFile={initial?.video_file} initialLink={initial?.video}
        onChange={(file, busy, keepLink) => setVideo({ file, busy, keepLink })} />
    </div>
    {imageError && <p role="alert" className="form-message error-message">{imageError}</p>}
    {state.error && <p className="form-message error-message" role="alert">{state.error}</p>}
    {state.message && <p className="form-message success-message" role="status">{state.message}</p>}
    <div className="composer-actions">
      <label className="field">Chủ đề<select name="topic" defaultValue={initial?.topic || "nhat-ky"}>
        {Object.entries(topics).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <button className="button" disabled={pending || video.busy || !hasContent}>{pending ? "Đang gửi…" : "Gửi duyệt"}</button>
    </div>
  </form>;
}
