import type { ProductImageView } from "./catalog";
import { productImageLimit } from "./packaging";

export type SplitSide = "front" | "back";
export type CropRect = { x: number; y: number; width: number; height: number };
export type SplitRegions = Record<SplitSide, CropRect>;
export type CropHandle = "move" | "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
export type PixelCropRect = { x: number; y: number; width: number; height: number };

export const minCropFraction = 0.08;
export const minCropPixels = 64;

export type SplitMergeSlot = {
  id: number;
  previous: number | null;
  view: ProductImageView;
  file: File | null;
  processing: boolean;
  error: string;
};

export type SplitSlotMergePlan =
  | {
      ok: false;
      error: string;
      excessCount: number;
    }
  | {
      ok: true;
      needsConfirm: boolean;
      confirmMessage: string;
      replacesFront: boolean;
      replacesBack: boolean;
      frontSlotId: number | null;
      backSlotId: number | null;
      replacedSlotIds: number[];
    };

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function defaultSplitRegions(): SplitRegions {
  return {
    front: { x: 0, y: 0, width: 0.5, height: 1 },
    back: { x: 0.5, y: 0, width: 0.5, height: 1 },
  };
}

export function minCropFractionsForImage(imageWidth: number, imageHeight: number) {
  const minW = Math.min(0.5, Math.max(minCropFraction, imageWidth > 0 ? Math.min(minCropPixels, imageWidth) / imageWidth : minCropFraction));
  const minH = Math.min(0.5, Math.max(minCropFraction, imageHeight > 0 ? Math.min(minCropPixels, imageHeight) / imageHeight : minCropFraction));
  return { minW, minH };
}

export function clampCropRect(rect: CropRect, minW = minCropFraction, minH = minCropFraction): CropRect {
  const safeMinW = clamp(minW, 0.01, 1);
  const safeMinH = clamp(minH, 0.01, 1);
  const width = clamp(rect.width, safeMinW, 1);
  const height = clamp(rect.height, safeMinH, 1);
  const x = clamp(rect.x, 0, 1 - width);
  const y = clamp(rect.y, 0, 1 - height);
  return { x, y, width, height };
}

export function applyCropDrag(
  start: CropRect,
  handle: CropHandle,
  dx: number,
  dy: number,
  minW = minCropFraction,
  minH = minCropFraction,
): CropRect {
  const base = clampCropRect(start, minW, minH);
  const safeMinW = clamp(minW, 0.01, 1);
  const safeMinH = clamp(minH, 0.01, 1);
  if (handle === "move") {
    return clampCropRect({
      x: base.x + dx,
      y: base.y + dy,
      width: base.width,
      height: base.height,
    }, safeMinW, safeMinH);
  }

  let left = base.x;
  let top = base.y;
  let right = base.x + base.width;
  let bottom = base.y + base.height;

  if (handle.includes("w")) left = clamp(base.x + dx, 0, right - safeMinW);
  if (handle.includes("e")) right = clamp(base.x + base.width + dx, left + safeMinW, 1);
  if (handle.includes("n")) top = clamp(base.y + dy, 0, bottom - safeMinH);
  if (handle.includes("s")) bottom = clamp(base.y + base.height + dy, top + safeMinH, 1);

  return clampCropRect({ x: left, y: top, width: right - left, height: bottom - top }, safeMinW, safeMinH);
}

export function nudgeCropRect(
  rect: CropRect,
  handle: CropHandle,
  key: string,
  step = 0.01,
  minW = minCropFraction,
  minH = minCropFraction,
): CropRect | null {
  let dx = 0;
  let dy = 0;
  if (key === "ArrowLeft") dx = -step;
  else if (key === "ArrowRight") dx = step;
  else if (key === "ArrowUp") dy = -step;
  else if (key === "ArrowDown") dy = step;
  else return null;
  return applyCropDrag(rect, handle, dx, dy, minW, minH);
}

export function swapSplitRegions(regions: SplitRegions): SplitRegions {
  return { front: { ...regions.back }, back: { ...regions.front } };
}

export function cropRectToPixels(rect: CropRect, imageWidth: number, imageHeight: number): PixelCropRect {
  const safeW = Math.max(1, Math.round(imageWidth));
  const safeH = Math.max(1, Math.round(imageHeight));
  const safe = clampCropRect(rect, 1 / safeW, 1 / safeH);
  const left = Math.max(0, Math.min(safeW - 1, Math.round(safe.x * safeW)));
  const top = Math.max(0, Math.min(safeH - 1, Math.round(safe.y * safeH)));
  const right = Math.max(left + 1, Math.min(safeW, Math.round((safe.x + safe.width) * safeW)));
  const bottom = Math.max(top + 1, Math.min(safeH, Math.round((safe.y + safe.height) * safeH)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function splitSideFilename(originalName: string, side: SplitSide, ext: "png" | "webp" = "png") {
  const base = originalName.trim().replace(/\.(?:png|jpe?g|webp)$/i, "") || "bao-san-pham";
  return `${base}-${side === "front" ? "mat-truoc" : "mat-sau"}.${ext}`;
}

function isOccupiedSlot(slot: SplitMergeSlot) {
  return slot.file !== null || slot.previous !== null || slot.processing;
}

export function planSplitSlotMerge(
  slots: SplitMergeSlot[],
  options?: { limit?: number },
): SplitSlotMergePlan {
  const limit = options?.limit ?? productImageLimit;
  const existingFront = slots.find((slot) => isOccupiedSlot(slot) && slot.view === "front") ?? null;
  const existingBack = slots.find((slot) => isOccupiedSlot(slot) && slot.view === "back" && slot.id !== existingFront?.id) ?? null;

  const occupiedOtherCount = slots.filter(
    (slot) => isOccupiedSlot(slot) && slot.id !== existingFront?.id && slot.id !== existingBack?.id,
  ).length;
  const finalOccupiedCount = occupiedOtherCount + 2;
  if (finalOccupiedCount > limit) {
    const excessCount = finalOccupiedCount - limit;
    return {
      ok: false,
      excessCount,
      error: `Sản phẩm đang có ${occupiedOtherCount} ảnh khác. Tối đa ${limit} ảnh nên cần gỡ bớt ${excessCount} ảnh trước khi dùng hai mặt bao.`,
    };
  }

  const emptySlots = slots.filter((slot) => !isOccupiedSlot(slot));
  const frontSlotId = existingFront?.id ?? emptySlots[0]?.id ?? null;
  const usedFirstEmpty = !existingFront && frontSlotId !== null;
  const backSlotId = existingBack?.id ?? emptySlots[usedFirstEmpty ? 1 : 0]?.id ?? null;

  const replacesFront = existingFront !== null;
  const replacesBack = existingBack !== null;
  const needsConfirm = replacesFront || replacesBack;
  const confirmMessage = replacesFront && replacesBack
    ? "Sản phẩm đã có ảnh Mặt trước bao và Mặt sau bao. Thay hai ảnh này bằng hai mặt vừa tách? Các ảnh khác vẫn được giữ nguyên."
    : replacesFront
      ? "Sản phẩm đã có ảnh Mặt trước bao. Thay ảnh Mặt trước và thêm Mặt sau vừa tách? Các ảnh khác vẫn được giữ nguyên."
      : replacesBack
        ? "Sản phẩm đã có ảnh Mặt sau bao. Thay ảnh Mặt sau và thêm Mặt trước vừa tách? Các ảnh khác vẫn được giữ nguyên."
        : "";

  const replacedSlotIds = [frontSlotId, backSlotId].filter((id): id is number => id !== null);
  return {
    ok: true,
    needsConfirm,
    confirmMessage,
    replacesFront,
    replacesBack,
    frontSlotId,
    backSlotId,
    replacedSlotIds,
  };
}

export function applySplitSlotMerge(
  slots: SplitMergeSlot[],
  plan: Extract<SplitSlotMergePlan, { ok: true }>,
  files: { front: File; back: File },
  allocateId: () => number,
): SplitMergeSlot[] {
  const next = slots.map((slot) => {
    if (plan.frontSlotId !== null && slot.id === plan.frontSlotId) {
      return { ...slot, previous: null, view: "front" as const, file: files.front, processing: false, error: "" };
    }
    if (plan.backSlotId !== null && slot.id === plan.backSlotId) {
      return { ...slot, previous: null, view: "back" as const, file: files.back, processing: false, error: "" };
    }
    return slot;
  });

  if (plan.frontSlotId === null) {
    next.push({ id: allocateId(), previous: null, view: "front", file: files.front, processing: false, error: "" });
  }
  if (plan.backSlotId === null) {
    next.push({ id: allocateId(), previous: null, view: "back", file: files.back, processing: false, error: "" });
  }
  return next;
}
