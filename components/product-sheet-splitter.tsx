"use client";

import { Minus, Plus, Rotate3D, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  fitImageDimensions,
  prepareProductImage,
  ProductImageUploadError,
  productImageMaxEdge,
  productImageSourceMaxBytes,
  validatePixelDimensions,
  validateProductImageSource,
} from "@/lib/product-image-upload";
import {
  applyCropDrag,
  cropRectToPixels,
  defaultSplitRegions,
  minCropFractionsForImage,
  nudgeCropRect,
  splitSideFilename,
  swapSplitRegions,
  type CropHandle,
  type CropRect,
  type SplitRegions,
  type SplitSide,
  type SplitSlotMergePlan,
} from "@/lib/product-sheet-split";

export type LoadedSheetSource = {
  file: File;
  width: number;
  height: number;
  drawable: ImageBitmap | HTMLImageElement;
  previewUrl: string;
  close: () => void;
};

const zoomLevels = [1, 1.25, 1.5, 2, 2.5] as const;
const resizeHandles: { key: Exclude<CropHandle, "move">; label: string }[] = [
  { key: "nw", label: "góc trên trái" },
  { key: "n", label: "mép trên" },
  { key: "ne", label: "góc trên phải" },
  { key: "e", label: "mép phải" },
  { key: "se", label: "góc dưới phải" },
  { key: "s", label: "mép dưới" },
  { key: "sw", label: "góc dưới trái" },
  { key: "w", label: "mép trái" },
];
const sideTitles: Record<SplitSide, string> = { front: "Mặt trước", back: "Mặt sau" };

async function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
}

export async function loadSheetSource(file: File): Promise<LoadedSheetSource> {
  await validateProductImageSource(file);
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new ProductImageUploadError("Trình duyệt chưa sẵn sàng xử lý ảnh. Vui lòng thử lại.");
  }

  let bitmap: ImageBitmap | null = null;
  let image: HTMLImageElement | null = null;
  let fallbackSourceUrl: string | null = null;

  if (typeof createImageBitmap === "function") {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      bitmap = null;
    }
  }

  if (!bitmap) {
    fallbackSourceUrl = URL.createObjectURL(file);
    image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new ProductImageUploadError("Ảnh bị lỗi hoặc không đọc được. Vui lòng chọn ảnh khác."));
      el.src = fallbackSourceUrl!;
    }).catch((error) => {
      if (fallbackSourceUrl) URL.revokeObjectURL(fallbackSourceUrl);
      throw error;
    });
  }

  const drawable = bitmap ?? image!;
  const width = bitmap ? bitmap.width : image!.naturalWidth;
  const height = bitmap ? bitmap.height : image!.naturalHeight;

  try {
    validatePixelDimensions(width, height);
    const fitted = fitImageDimensions(width, height, 1800);
    const canvas = document.createElement("canvas");
    canvas.width = fitted.width;
    canvas.height = fitted.height;
    const ctx = canvas.getContext("2d");
    let previewBlob: Blob | null = null;
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(drawable, 0, 0, fitted.width, fitted.height);
      previewBlob = await canvasToBlob(canvas, "image/webp", 0.9);
      if (!previewBlob || previewBlob.type !== "image/webp") {
        previewBlob = await canvasToBlob(canvas, "image/png");
      }
    }
    canvas.width = 0;
    canvas.height = 0;

    const previewUrl = previewBlob ? URL.createObjectURL(previewBlob) : URL.createObjectURL(file);
    let closed = false;
    return {
      file,
      width,
      height,
      drawable,
      previewUrl,
      close() {
        if (closed) return;
        closed = true;
        URL.revokeObjectURL(previewUrl);
        if (fallbackSourceUrl) URL.revokeObjectURL(fallbackSourceUrl);
        bitmap?.close();
      },
    };
  } catch (error) {
    if (fallbackSourceUrl) URL.revokeObjectURL(fallbackSourceUrl);
    bitmap?.close();
    throw error;
  }
}

async function exportSideToPreparedFile(source: LoadedSheetSource, rect: CropRect, side: SplitSide): Promise<File> {
  const px = cropRectToPixels(rect, source.width, source.height);
  const target = fitImageDimensions(px.width, px.height, productImageMaxEdge);
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ProductImageUploadError("Trình duyệt không tạo được vùng cắt ảnh.");
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source.drawable, px.x, px.y, px.width, px.height, 0, 0, target.width, target.height);

    let blob = await canvasToBlob(canvas, "image/png");
    if (!blob || blob.size <= 0 || blob.size > productImageSourceMaxBytes) {
      blob = await canvasToBlob(canvas, "image/webp", 0.95);
    }
    if (!blob || blob.size <= 0) {
      throw new ProductImageUploadError(`Không xuất được ảnh ${sideTitles[side].toLowerCase()}. Vui lòng thử chỉnh lại vùng cắt.`);
    }
    const ext = blob.type === "image/webp" ? "webp" : "png";
    const rawFile = new File([blob], splitSideFilename(source.file.name, side, ext), { type: blob.type || "image/png" });
    const prepared = await prepareProductImage(rawFile);
    return prepared.file;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function BagFacePreview({ source, rect, side }: { source: LoadedSheetSource; rect: CropRect; side: SplitSide }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const px = cropRectToPixels(rect, source.width, source.height);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / px.width, canvas.height / px.height);
    const drawW = Math.max(1, Math.round(px.width * scale));
    const drawH = Math.max(1, Math.round(px.height * scale));
    const drawX = Math.round((canvas.width - drawW) / 2);
    const drawY = Math.round((canvas.height - drawH) / 2);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source.drawable, px.x, px.y, px.width, px.height, drawX, drawY, drawW, drawH);
  }, [source, px.x, px.y, px.width, px.height]);

  return <div className="sheet-preview-card">
    <div className="sheet-preview-card-head">
      <strong>{sideTitles[side]}</strong>
      <small>{px.width} × {px.height} px</small>
    </div>
    <div className="sheet-preview-bag">
      <span className="og-pack">
        <span className="og-pack-shape">
          <span className="og-pack-print og-pack-print-single">
            <canvas ref={canvasRef} width={240} height={360} aria-label={`Xem trước ${sideTitles[side]} bao bì`} />
          </span>
        </span>
      </span>
    </div>
  </div>;
}

type DragState = {
  side: SplitSide;
  handle: CropHandle;
  pointerId: number;
  startX: number;
  startY: number;
  startRect: CropRect;
  stageWidth: number;
  stageHeight: number;
};

export function ProductSheetSplitterDialog({
  source,
  slotPlan,
  onCancel,
  onApply,
  onBusyChange,
}: {
  source: LoadedSheetSource;
  slotPlan: SplitSlotMergePlan;
  onCancel: () => void;
  onApply: (files: { front: File; back: File }) => boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const exportJobRef = useRef(0);
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;
  const [regions, setRegions] = useState<SplitRegions>(() => defaultSplitRegions());
  const [activeSide, setActiveSide] = useState<SplitSide>("front");
  const [zoomIndex, setZoomIndex] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const { minW, minH } = minCropFractionsForImage(source.width, source.height);
  const zoom = zoomLevels[zoomIndex];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      exportJobRef.current++;
      onBusyChangeRef.current?.(false);
    };
  }, []);

  function closeWithoutApplying() {
    exportJobRef.current++;
    dragRef.current = null;
    setExporting(false);
    onBusyChange?.(false);
    const dialog = dialogRef.current;
    if (dialog?.closest(".admin-shell") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (dialog.dataset.closing) return;
      dialog.dataset.closing = "true";
      dialog.animate([{ opacity:1, scale:"1" }, { opacity:0, scale:".74" }], {duration:160,easing:"ease-in",fill:"forwards"})
        .finished.then(onCancel, onCancel);
      return;
    }
    onCancel();
  }

  function startDrag(side: SplitSide, handle: CropHandle, event: React.PointerEvent<HTMLElement>) {
    if (exporting) return;
    const stage = stageRef.current;
    if (!stage) return;
    const bounds = stage.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveSide(side);
    setError("");
    dragRef.current = {
      side,
      handle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRect: regions[side],
      stageWidth: bounds.width,
      stageHeight: bounds.height,
    };
  }

  function moveDrag(event: React.PointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const dx = (event.clientX - drag.startX) / drag.stageWidth;
    const dy = (event.clientY - drag.startY) / drag.stageHeight;
    const next = applyCropDrag(drag.startRect, drag.handle, dx, dy, minW, minH);
    setRegions((current) => ({ ...current, [drag.side]: next }));
  }

  function endDrag(event: React.PointerEvent<HTMLElement>) {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  }

  function onHandleKeyDown(side: SplitSide, handle: CropHandle, event: React.KeyboardEvent<HTMLElement>) {
    if (exporting) return;
    const step = event.shiftKey ? 0.05 : 0.01;
    const next = nudgeCropRect(regions[side], handle, event.key, step, minW, minH);
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    setActiveSide(side);
    setError("");
    setRegions((current) => ({ ...current, [side]: next }));
  }

  async function applySplit() {
    if (exporting) return;
    if (!slotPlan.ok) {
      setError(slotPlan.error);
      return;
    }
    if (slotPlan.needsConfirm && !window.confirm(slotPlan.confirmMessage)) return;

    const jobId = ++exportJobRef.current;
    setExporting(true);
    setError("");
    onBusyChange?.(true);
    try {
      const [front, back] = await Promise.all([
        exportSideToPreparedFile(source, regions.front, "front"),
        exportSideToPreparedFile(source, regions.back, "back"),
      ]);
      if (exportJobRef.current !== jobId) return;
      const applied = onApply({ front, back });
      if (!applied) {
        setExporting(false);
        onBusyChange?.(false);
      }
    } catch (failure) {
      if (exportJobRef.current !== jobId) return;
      setExporting(false);
      onBusyChange?.(false);
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : "Chưa cắt và nén được hai mặt bao. Dữ liệu hiện tại vẫn được giữ nguyên để bạn thử lại.",
      );
    }
  }

  const hasFeedback = !slotPlan.ok || Boolean(error) || exporting;

  return <dialog
    ref={dialogRef}
    className="sheet-splitter-dialog"
    aria-labelledby="sheet-splitter-title"
    aria-describedby="sheet-splitter-desc"
    onCancel={(event) => {
      event.preventDefault();
      closeWithoutApplying();
    }}
  >
    <header className="sheet-splitter-head">
      <div className="sheet-splitter-head-copy">
        <h2 id="sheet-splitter-title">Tách ảnh hai mặt bao</h2>
        <p id="sheet-splitter-desc" className="dim">
          Kéo khung hoặc góc để bỏ lề dư.
          <span className="sheet-splitter-desc-desktop"> Dùng phím mũi tên để chỉnh từng bước (giữ Shift để chỉnh nhanh).</span>
        </p>
      </div>
      <button type="button" className="sheet-splitter-close" aria-label="Đóng hộp cắt ảnh" onClick={closeWithoutApplying}>
        <X size={18} aria-hidden="true" />
      </button>
    </header>

    <div className="sheet-splitter-toolbar">
      <div className="sheet-splitter-side-tabs" role="group" aria-label="Chọn vùng cắt đang chỉnh">
        {(["front", "back"] as const).map((side) => (
          <button
            key={side}
            type="button"
            className={`chip sheet-side-chip sheet-side-chip-${side}${activeSide === side ? " active" : ""}`}
            aria-label={sideTitles[side]}
            aria-pressed={activeSide === side}
            disabled={exporting}
            onClick={() => setActiveSide(side)}
          >
            <span className="sheet-label-full">{sideTitles[side]}</span>
            <span className="sheet-label-short" aria-hidden="true">{side === "front" ? "Trước" : "Sau"}</span>
          </button>
        ))}
      </div>
      <div className="sheet-splitter-tools">
        <button
          type="button"
          className="button outline"
          title="Đổi hai mặt"
          disabled={exporting}
          onClick={() => {
            setError("");
            setRegions(swapSplitRegions);
          }}
        >
          <Rotate3D size={15} aria-hidden="true" /> Đổi mặt
        </button>
        <button
          type="button"
          className="button outline"
          title="Chia lại trái / phải"
          disabled={exporting}
          onClick={() => {
            setError("");
            setRegions(defaultSplitRegions());
          }}
        >
          <RotateCcw size={14} aria-hidden="true" /> Chia lại
        </button>
      </div>
      <div className="sheet-splitter-zoom" role="group" aria-label="Thu phóng ảnh cắt">
        <button
          type="button"
          className="button outline"
          aria-label="Thu nhỏ"
          disabled={exporting || zoomIndex === 0}
          onClick={() => setZoomIndex((index) => Math.max(0, index - 1))}
        >
          <Minus size={14} aria-hidden="true" />
        </button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          className="button outline"
          aria-label="Phóng to"
          disabled={exporting || zoomIndex === zoomLevels.length - 1}
          onClick={() => setZoomIndex((index) => Math.min(zoomLevels.length - 1, index + 1))}
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
    </div>

    <div className="sheet-splitter-body">
      <div className="sheet-splitter-viewport">
        <div ref={stageRef} className="sheet-splitter-stage" style={{ width: `${Math.round(zoom * 100)}%` }}>
          <img
            className="sheet-splitter-image"
            src={source.previewUrl}
            alt="Ảnh thiết kế hai mặt bao bì"
            width={source.width}
            height={source.height}
            draggable={false}
          />
          {(["front", "back"] as const).map((side) => {
            const rect = regions[side];
            const isActive = activeSide === side;
            const title = sideTitles[side];
            return <div
              key={side}
              tabIndex={0}
              role="group"
              aria-label={`Vùng cắt ${title}. Dùng phím mũi tên để di chuyển vùng cắt.`}
              className={`sheet-crop-box sheet-crop-box-${side}${isActive ? " is-active" : ""}`}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.width * 100}%`,
                height: `${rect.height * 100}%`,
              }}
              onFocus={() => setActiveSide(side)}
              onPointerDown={(event) => startDrag(side, "move", event)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onKeyDown={(event) => onHandleKeyDown(side, "move", event)}
            >
              <span className="sheet-crop-badge">{title}</span>
              {resizeHandles.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  className={`sheet-crop-handle sheet-crop-handle-${key}`}
                  aria-label={`Chỉnh ${label} ${title}`}
                  disabled={exporting}
                  onFocus={() => setActiveSide(side)}
                  onPointerDown={(event) => startDrag(side, key, event)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onKeyDown={(event) => onHandleKeyDown(side, key, event)}
                />
              ))}
            </div>;
          })}
        </div>
      </div>

      <aside className="sheet-splitter-previews" aria-label="Xem trước hai mặt bao">
        <BagFacePreview source={source} rect={regions.front} side="front" />
        <BagFacePreview source={source} rect={regions.back} side="back" />
      </aside>
    </div>

    <footer className="sheet-splitter-foot">
      {hasFeedback && (
        <div className="sheet-splitter-feedback">
          {!slotPlan.ok && <p className="form-message error-message" role="alert">{slotPlan.error}</p>}
          {error && <p className="form-message error-message" role="alert">{error}</p>}
          {exporting && <p className="dim" role="status">Đang cắt và nén hai mặt bao…</p>}
        </div>
      )}
      <div className="sheet-splitter-actions">
        <button type="button" className="button outline" onClick={closeWithoutApplying}>Hủy</button>
        <button type="button" className="button" disabled={exporting || !slotPlan.ok} onClick={() => { void applySplit(); }}>
          {exporting ? "Đang xử lý…" : "Dùng hai mặt"}
        </button>
      </div>
    </footer>
  </dialog>;
}
