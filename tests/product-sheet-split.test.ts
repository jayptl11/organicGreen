import { describe, expect, it } from "vitest";
import {
  fitImageDimensions,
  productImageMaxEdge,
  productImageSourceMaxBytes,
  validateProductImageSource,
} from "@/lib/product-image-upload";
import {
  applyCropDrag,
  applySplitSlotMerge,
  clampCropRect,
  cropRectToPixels,
  defaultSplitRegions,
  minCropFractionsForImage,
  nudgeCropRect,
  planSplitSlotMerge,
  splitSideFilename,
  swapSplitRegions,
  type SplitMergeSlot,
} from "@/lib/product-sheet-split";

function slot(id: number, overrides?: Partial<SplitMergeSlot>): SplitMergeSlot {
  return {
    id,
    previous: null,
    view: "photo",
    file: null,
    processing: false,
    error: "",
    ...overrides,
  };
}

function fakeFile(name: string) {
  return new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: "image/png" });
}

describe("two-sided bag sheet crop geometry", () => {
  it("starts with a left/right split and swaps front and back cleanly", () => {
    const initial = defaultSplitRegions();
    expect(initial.front).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
    expect(initial.back).toEqual({ x: 0.5, y: 0, width: 0.5, height: 1 });

    const trimmed = {
      front: { x: 0.02, y: 0.08, width: 0.45, height: 0.84 },
      back: { x: 0.53, y: 0.09, width: 0.44, height: 0.82 },
    };
    const swapped = swapSplitRegions(trimmed);
    expect(swapped.front).toEqual(trimmed.back);
    expect(swapped.back).toEqual(trimmed.front);
  });

  it("clamps drag moves and edge/corner resizes inside the image without flipping or drifting opposite edges", () => {
    const start = { x: 0.1, y: 0.1, width: 0.4, height: 0.6 };

    const movedPastLeft = applyCropDrag(start, "move", -0.5, -0.5);
    expect(movedPastLeft).toEqual({ x: 0, y: 0, width: 0.4, height: 0.6 });

    const movedPastRight = applyCropDrag(start, "move", 0.9, 0.9);
    expect(movedPastRight.x).toBeCloseTo(0.6, 6);
    expect(movedPastRight.y).toBeCloseTo(0.4, 6);
    expect(movedPastRight.width).toBeCloseTo(0.4, 6);
    expect(movedPastRight.height).toBeCloseTo(0.6, 6);

    // Dragging west edge past east edge clamps at min width while anchoring right edge at 0.5
    const overShrunkW = applyCropDrag(start, "w", 0.9, 0, 0.1, 0.1);
    expect(overShrunkW.x + overShrunkW.width).toBeCloseTo(0.5, 6);
    expect(overShrunkW.width).toBeCloseTo(0.1, 6);

    // Dragging south-east corner outside image clamps to (1, 1) while anchoring top-left at (0.1, 0.1)
    const expandedSE = applyCropDrag(start, "se", 0.9, 0.9, 0.1, 0.1);
    expect(expandedSE.x).toBeCloseTo(0.1, 6);
    expect(expandedSE.y).toBeCloseTo(0.1, 6);
    expect(expandedSE.x + expandedSE.width).toBeCloseTo(1, 6);
    expect(expandedSE.y + expandedSE.height).toBeCloseTo(1, 6);

    // Non-finite inputs are safely clamped
    const sanitized = clampCropRect({ x: Number.NaN, y: -2, width: 5, height: 0 });
    expect(sanitized.x).toBeGreaterThanOrEqual(0);
    expect(sanitized.y).toBeGreaterThanOrEqual(0);
    expect(sanitized.x + sanitized.width).toBeLessThanOrEqual(1);
    expect(sanitized.y + sanitized.height).toBeLessThanOrEqual(1);
  });

  it("supports keyboard arrow nudging for move and edge handles and ignores non-arrow keys", () => {
    const start = { x: 0.1, y: 0.1, width: 0.4, height: 0.8 };
    const nudgedRight = nudgeCropRect(start, "move", "ArrowRight", 0.02);
    expect(nudgedRight?.x).toBeCloseTo(0.12, 6);
    expect(nudgedRight?.width).toBeCloseTo(0.4, 6);

    const trimmedLeft = nudgeCropRect(start, "w", "ArrowRight", 0.05);
    expect(trimmedLeft?.x).toBeCloseTo(0.15, 6);
    expect(trimmedLeft?.width).toBeCloseTo(0.35, 6);

    const trimmedBottom = nudgeCropRect(start, "s", "ArrowUp", 0.05);
    expect(trimmedBottom?.y).toBeCloseTo(0.1, 6);
    expect(trimmedBottom?.height).toBeCloseTo(0.75, 6);

    expect(nudgeCropRect(start, "move", "Enter")).toBeNull();
    expect(nudgeCropRect(start, "e", "Escape")).toBeNull();
  });

  it("converts normalized crops to exact bounded pixel rectangles and preserves aspect ratio without distortion", () => {
    const px = cropRectToPixels({ x: 0.02, y: 0.05, width: 0.46, height: 0.9 }, 4000, 3000);
    expect(px).toEqual({ x: 80, y: 150, width: 1840, height: 2700 });
    expect(px.x + px.width).toBeLessThanOrEqual(4000);
    expect(px.y + px.height).toBeLessThanOrEqual(3000);

    const fitted = fitImageDimensions(px.width, px.height, productImageMaxEdge);
    expect(Math.max(fitted.width, fitted.height)).toBe(productImageMaxEdge);
    expect(fitted.width / fitted.height).toBeCloseTo(px.width / px.height, 2);

    const tinyMins = minCropFractionsForImage(100, 100);
    expect(tinyMins.minW).toBeLessThanOrEqual(0.5);
    expect(tinyMins.minH).toBeLessThanOrEqual(0.5);

    expect(splitSideFilename("Bao-102A.JPG", "front", "png")).toBe("Bao-102A-mat-truoc.png");
    expect(splitSideFilename("Bao-102A.png", "back", "webp")).toBe("Bao-102A-mat-sau.webp");
  });
});

describe("two-sided bag slot merge planning and limits", () => {
  it("reuses empty slots on a new product without requiring confirmation", () => {
    const slots = [slot(0), slot(1)];
    const plan = planSplitSlotMerge(slots);
    expect(plan).toMatchObject({
      ok: true,
      needsConfirm: false,
      frontSlotId: 0,
      backSlotId: 1,
    });
    if (!plan.ok) throw new Error("expected ok plan");
    const front = fakeFile("front.webp");
    const back = fakeFile("back.webp");
    const merged = applySplitSlotMerge(slots, plan, { front, back }, () => 99);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ id: 0, view: "front", file: front, previous: null, error: "" });
    expect(merged[1]).toMatchObject({ id: 1, view: "back", file: back, previous: null, error: "" });
  });

  it("keeps other photo angles and adds slots when needed up to the 6-image limit", () => {
    const existingPhoto = fakeFile("goc-chup.webp");
    const slots = [
      slot(0, { file: existingPhoto, view: "photo" }),
      slot(1, { previous: 0, view: "photo" }),
      slot(2, { previous: 1, view: "photo" }),
      slot(3, { previous: 2, view: "photo" }),
    ];
    const plan = planSplitSlotMerge(slots);
    expect(plan).toMatchObject({ ok: true, needsConfirm: false, frontSlotId: null, backSlotId: null });
    if (!plan.ok) throw new Error("expected ok plan");

    let nextId = 10;
    const merged = applySplitSlotMerge(slots, plan, { front: fakeFile("f.webp"), back: fakeFile("b.webp") }, () => nextId++);
    expect(merged).toHaveLength(6);
    expect(merged.slice(0, 4).map((item) => item.id)).toEqual([0, 1, 2, 3]);
    expect(merged[0].file).toBe(existingPhoto);
    expect(merged[4]).toMatchObject({ id: 10, view: "front" });
    expect(merged[5]).toMatchObject({ id: 11, view: "back" });
  });

  it("requests confirmation when replacing existing front/back slots and preserves other angles", () => {
    const slots = [
      slot(0, { previous: 0, view: "front", error: "old error" }),
      slot(1, { previous: 1, view: "back" }),
      slot(2, { previous: 2, view: "photo" }),
      slot(3, { previous: 3, view: "photo" }),
      slot(4, { previous: 4, view: "photo" }),
      slot(5, { previous: 5, view: "photo" }),
    ];
    const plan = planSplitSlotMerge(slots);
    expect(plan).toMatchObject({
      ok: true,
      needsConfirm: true,
      replacesFront: true,
      replacesBack: true,
      frontSlotId: 0,
      backSlotId: 1,
      replacedSlotIds: [0, 1],
    });
    if (!plan.ok) throw new Error("expected ok plan");

    const front = fakeFile("new-front.webp");
    const back = fakeFile("new-back.webp");
    const merged = applySplitSlotMerge(slots, plan, { front, back }, () => 99);
    expect(merged).toHaveLength(6);
    expect(merged[0]).toMatchObject({ id: 0, previous: null, view: "front", file: front, error: "" });
    expect(merged[1]).toMatchObject({ id: 1, previous: null, view: "back", file: back, error: "" });
    expect(merged.slice(2).map((item) => ({ id: item.id, previous: item.previous, view: item.view }))).toEqual([
      { id: 2, previous: 2, view: "photo" },
      { id: 3, previous: 3, view: "photo" },
      { id: 4, previous: 4, view: "photo" },
      { id: 5, previous: 5, view: "photo" },
    ]);
  });

  it("blocks merging without partial replacement when total images would exceed 6", () => {
    const fivePhotos = Array.from({ length: 5 }, (_, i) => slot(i, { previous: i, view: "photo" }));
    const planFive = planSplitSlotMerge([...fivePhotos, slot(5)]);
    expect(planFive).toMatchObject({ ok: false, excessCount: 1 });

    // Even when 1 front exists, 5 other photos + 2 sides = 7 > 6 -> must fail atomically
    const frontPlusFiveOthers = [
      slot(0, { previous: 0, view: "front" }),
      ...Array.from({ length: 5 }, (_, i) => slot(i + 1, { previous: i + 1, view: "photo" })),
    ];
    const planSix = planSplitSlotMerge(frontPlusFiveOthers);
    expect(planSix).toMatchObject({ ok: false, excessCount: 1 });
  });

  it("reuses part 2 source validation limits for two-sided design sheets", async () => {
    const psd = new File([new Uint8Array([0x38, 0x42, 0x50, 0x53, 0, 1, 0, 0, 0, 0, 0, 0])], "sheet.psd");
    await expect(validateProductImageSource(psd)).rejects.toThrow(/PSD, CDR hoặc HEIC/);

    const oversized = {
      name: "sheet.png",
      type: "image/png",
      size: productImageSourceMaxBytes + 1,
      slice: () => new Blob([]),
    } as unknown as File;
    await expect(validateProductImageSource(oversized)).rejects.toThrow(/20 MB/);
  });
});
