import { describe, expect, it, vi } from "vitest";
import {
  normalizeProductImageView,
  packagingArtwork,
  productImages,
  productImagesMaxUpload,
  supportsPackagingViews,
} from "@/lib/packaging";
import {
  detectImageFormat,
  fitImageDimensions,
  needsOrientationNormalization,
  planCompressionSteps,
  prepareProductImage,
  ProductImageUploadError,
  productImageMaxEdge,
  productImageSourceMaxBytes,
  productImageTargetBytes,
  readImageDimensions,
  type ImageProcessingDriver,
  type SupportedProductImageMime,
} from "@/lib/product-image-upload";

function makeTiffOrientation(orientation: number, littleEndian: boolean) {
  const buf = new Uint8Array(26);
  const view = new DataView(buf.buffer);
  buf[0] = littleEndian ? 0x49 : 0x4d;
  buf[1] = littleEndian ? 0x49 : 0x4d;
  view.setUint16(2, 42, littleEndian);
  view.setUint32(4, 8, littleEndian);
  view.setUint16(8, 1, littleEndian);
  view.setUint16(10, 0x0112, littleEndian);
  view.setUint16(12, 3, littleEndian);
  view.setUint32(14, 1, littleEndian);
  view.setUint16(18, orientation, littleEndian);
  return buf;
}

function makePng(width: number, height: number, options?: { exifOrientation?: number; padBytes?: number }) {
  const exifTiff = options?.exifOrientation !== undefined ? makeTiffOrientation(options.exifOrientation, true) : null;
  const exifChunkSize = exifTiff ? 12 + exifTiff.length : 0;
  const pad = options?.padBytes ?? 0;
  const bytes = new Uint8Array(33 + exifChunkSize + pad);
  const view = new DataView(bytes.buffer);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  view.setUint32(8, 13, false);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  bytes[24] = 8;
  bytes[25] = 6;
  if (exifTiff) {
    view.setUint32(33, exifTiff.length, false);
    bytes.set([0x65, 0x58, 0x49, 0x66], 37);
    bytes.set(exifTiff, 41);
  }
  return bytes;
}

function makeJpeg(width: number, height: number, options?: { orientation?: number; littleEndian?: boolean; padBytes?: number }) {
  const tiff = options?.orientation !== undefined
    ? makeTiffOrientation(options.orientation, options.littleEndian ?? true)
    : null;
  const app1Size = tiff ? 2 + 2 + 6 + tiff.length : 0;
  const sofSize = 13;
  const pad = options?.padBytes ?? 0;
  const bytes = new Uint8Array(2 + app1Size + sofSize + 2 + pad);
  const view = new DataView(bytes.buffer);
  let pos = 0;
  bytes[pos++] = 0xff;
  bytes[pos++] = 0xd8;
  if (tiff) {
    bytes[pos++] = 0xff;
    bytes[pos++] = 0xe1;
    view.setUint16(pos, 2 + 6 + tiff.length, false);
    pos += 2;
    bytes.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], pos);
    pos += 6;
    bytes.set(tiff, pos);
    pos += tiff.length;
  }
  bytes[pos++] = 0xff;
  bytes[pos++] = 0xc0;
  view.setUint16(pos, 11, false);
  pos += 2;
  bytes[pos++] = 8;
  view.setUint16(pos, height, false);
  pos += 2;
  view.setUint16(pos, width, false);
  pos += 2;
  bytes[pos++] = 1;
  pos += 3;
  bytes[pos++] = 0xff;
  bytes[pos++] = 0xd9;
  return bytes;
}

function makeWebp(kind: "VP8 " | "VP8L" | "VP8X", width: number, height: number, options?: { exif?: boolean; padBytes?: number }) {
  const pad = options?.padBytes ?? 0;
  const bytes = new Uint8Array(30 + pad);
  const view = new DataView(bytes.buffer);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 22 + pad, true);
  bytes.set([0x57, 0x45, 0x50, 0x50], 8);
  for (let i = 0; i < 4; i++) bytes[12 + i] = kind.charCodeAt(i);
  if (kind === "VP8 ") {
    bytes[23] = 0x9d;
    bytes[24] = 0x01;
    bytes[25] = 0x2a;
    view.setUint16(26, width, true);
    view.setUint16(28, height, true);
  } else if (kind === "VP8L") {
    bytes[20] = 0x2f;
    view.setUint32(21, ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14), true);
  } else {
    bytes[20] = options?.exif ? 0x08 : 0x00;
    const w = width - 1;
    const h = height - 1;
    bytes[24] = w & 0xff;
    bytes[25] = (w >> 8) & 0xff;
    bytes[26] = (w >> 16) & 0xff;
    bytes[27] = h & 0xff;
    bytes[28] = (h >> 8) & 0xff;
    bytes[29] = (h >> 16) & 0xff;
  }
  return bytes;
}

function blobOfSize(size: number, mime: SupportedProductImageMime) {
  return new Blob([new Uint8Array(size)], { type: mime });
}

describe("product image upload preparation", () => {
  it("detects PNG, JPEG and WebP headers and reads pixel dimensions accurately", () => {
    const png = makePng(1600, 2400);
    expect(detectImageFormat(png)).toBe("image/png");
    expect(readImageDimensions(png, "image/png")).toEqual({ width: 1600, height: 2400 });

    const jpg = makeJpeg(3000, 2000, { orientation: 6, littleEndian: true });
    expect(detectImageFormat(jpg)).toBe("image/jpeg");
    expect(readImageDimensions(jpg, "image/jpeg")).toEqual({ width: 3000, height: 2000 });
    expect(needsOrientationNormalization(jpg, "image/jpeg")).toBe(true);

    const jpgBigEndian = makeJpeg(1200, 800, { orientation: 3, littleEndian: false });
    expect(needsOrientationNormalization(jpgBigEndian, "image/jpeg")).toBe(true);

    const jpgNormal = makeJpeg(1200, 800, { orientation: 1 });
    expect(needsOrientationNormalization(jpgNormal, "image/jpeg")).toBe(false);

    const vp8 = makeWebp("VP8 ", 1024, 768);
    expect(readImageDimensions(vp8, "image/webp")).toEqual({ width: 1024, height: 768 });
    const vp8l = makeWebp("VP8L", 1200, 1800);
    expect(readImageDimensions(vp8l, "image/webp")).toEqual({ width: 1200, height: 1800 });
    const vp8x = makeWebp("VP8X", 2200, 1400, { exif: true });
    expect(readImageDimensions(vp8x, "image/webp")).toEqual({ width: 2200, height: 1400 });
    expect(needsOrientationNormalization(vp8x, "image/webp")).toBe(true);
  });

  it("rejects PSD, CDR, HEIC, fake files, empty files, oversized sources and extreme pixel dimensions before decode", async () => {
    const decode = vi.fn();
    const driver: ImageProcessingDriver = { decode };

    const psd = new File([new Uint8Array([0x38, 0x42, 0x50, 0x53, 0, 1, 0, 0, 0, 0, 0, 0])], "nhan.psd", { type: "image/vnd.adobe.photoshop" });
    await expect(prepareProductImage(psd, { driver })).rejects.toThrow(/PSD, CDR hoặc HEIC/);

    const cdr = new File([new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x43, 0x44, 0x52, 0x39])], "bao.cdr");
    await expect(prepareProductImage(cdr, { driver })).rejects.toThrow(/PSD, CDR hoặc HEIC/);

    const heic = new File([new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])], "IMG_001.heic");
    await expect(prepareProductImage(heic, { driver })).rejects.toThrow(/PSD, CDR hoặc HEIC/);

    const fakePng = new File([new TextEncoder().encode("not a png at all")], "fake.png", { type: "image/png" });
    await expect(prepareProductImage(fakePng, { driver })).rejects.toThrow(/PNG, JPEG hoặc WebP/);

    const empty = new File([], "empty.png", { type: "image/png" });
    await expect(prepareProductImage(empty, { driver })).rejects.toThrow(/trống/);

    const oversizedSource = {
      name: "huge.jpg",
      type: "image/jpeg",
      size: productImageSourceMaxBytes + 1,
      slice: () => new Blob([]),
    } as unknown as File;
    await expect(prepareProductImage(oversizedSource, { driver })).rejects.toThrow(/20 MB/);

    const giantPixels = new File([makePng(18000, 12000)], "bomb.png", { type: "image/png" });
    await expect(prepareProductImage(giantPixels, { driver })).rejects.toThrow(/16\.000 px/);

    const tooManyPixels = new File([makePng(9000, 9000)], "81mp.png", { type: "image/png" });
    await expect(prepareProductImage(tooManyPixels, { driver })).rejects.toThrow(/64 triệu/);

    expect(decode).not.toHaveBeenCalled();
  });

  it("scales large feed bag photos to <=2400px and prefers WebP within the 480 KiB per-image budget", async () => {
    expect(productImageTargetBytes * 6).toBeLessThan(productImagesMaxUpload);
    expect(fitImageDimensions(4800, 3200, productImageMaxEdge)).toEqual({ width: 2400, height: 1600 });
    expect(planCompressionSteps(4800, 3200)[0]).toMatchObject({ width: 2400, height: 1600 });

    const close = vi.fn();
    const encode = vi.fn(async (width: number, _height: number, mime: SupportedProductImageMime, quality?: number) => {
      if (mime !== "image/webp") return null;
      const estimated = Math.round(width * (quality ?? 0.8) * 260);
      return blobOfSize(estimated, "image/webp");
    });
    const driver: ImageProcessingDriver = {
      decode: async () => ({ width: 4800, height: 3200, hasAlpha: () => false, encode, close }),
    };

    const bigPhoto = new File([makeJpeg(4800, 3200, { padBytes: 600 * 1024 })], "bao-102a.JPG", { type: "image/jpeg" });
    const prepared = await prepareProductImage(bigPhoto, { driver });

    expect(prepared.compressed).toBe(true);
    expect(prepared.file.type).toBe("image/webp");
    expect(prepared.file.name).toBe("bao-102a.webp");
    expect(prepared.file.size).toBeLessThanOrEqual(productImageTargetBytes);
    expect(Math.max(prepared.width, prepared.height)).toBeLessThanOrEqual(productImageMaxEdge);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("preserves transparency with WebP and falls back to PNG (never JPEG) when WebP encoding is unavailable", async () => {
    const close = vi.fn();
    const encode = vi.fn(async (width: number, _height: number, mime: SupportedProductImageMime) => {
      if (mime === "image/webp") return blobOfSize(300 * 1024, "image/png"); // Simulate unsupported WebP encode
      if (mime === "image/png") return blobOfSize(width <= 1600 ? 360 * 1024 : 700 * 1024, "image/png");
      return blobOfSize(120 * 1024, "image/jpeg");
    });
    const driver: ImageProcessingDriver = {
      decode: async () => ({ width: 2400, height: 1800, hasAlpha: () => true, encode, close }),
    };

    const transparentPng = new File([makePng(2400, 1800, { padBytes: 900 * 1024 })], "thuoc-thu-y.png", { type: "image/png" });
    const prepared = await prepareProductImage(transparentPng, { driver });

    expect(prepared.file.type).toBe("image/png");
    expect(prepared.file.name).toBe("thuoc-thu-y.png");
    expect(prepared.file.size).toBeLessThanOrEqual(productImageTargetBytes);
    expect(encode.mock.calls.some(([, , mime]) => mime === "image/jpeg")).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("forces orientation normalization for small EXIF-rotated JPEGs and throws clear errors when compression fails", async () => {
    const close = vi.fn();
    const encode = vi.fn(async (_w: number, _h: number, mime: SupportedProductImageMime) =>
      mime === "image/webp" ? blobOfSize(180 * 1024, "image/webp") : null,
    );
    const driver: ImageProcessingDriver = {
      decode: async () => ({ width: 1200, height: 1600, hasAlpha: () => false, encode, close }),
    };

    const rotatedSmallJpg = new File([makeJpeg(1600, 1200, { orientation: 6, padBytes: 120 * 1024 })], "chup-dien-thoai.jpg", { type: "image/jpeg" });
    const normalized = await prepareProductImage(rotatedSmallJpg, { driver });
    expect(normalized.compressed).toBe(true);
    expect(normalized.file.type).toBe("image/webp");
    expect(encode).toHaveBeenCalled();

    const closeFail = vi.fn();
    const failingDriver: ImageProcessingDriver = {
      decode: async () => ({
        width: 2400,
        height: 2400,
        hasAlpha: () => false,
        encode: async () => blobOfSize(900 * 1024, "image/webp"),
        close: closeFail,
      }),
    };
    const incompressible = new File([makeJpeg(2400, 2400, { padBytes: 800 * 1024 })], "heavy.jpg", { type: "image/jpeg" });
    await expect(prepareProductImage(incompressible, { driver: failingDriver })).rejects.toBeInstanceOf(ProductImageUploadError);
    expect(closeFail).toHaveBeenCalledTimes(1);
  });
});

describe("product packaging view rules and legacy dual-panel bags", () => {
  it("allows packaging views only for feed and normalizes non-feed categories to photo", () => {
    expect(supportsPackagingViews("thuc-an")).toBe(true);
    expect(supportsPackagingViews("thu-y")).toBe(false);
    expect(supportsPackagingViews("cong-nghe")).toBe(false);

    expect(normalizeProductImageView("thuc-an", "front")).toBe("front");
    expect(normalizeProductImageView("thuc-an", "back")).toBe("back");
    expect(normalizeProductImageView("thu-y", "front")).toBe("photo");
    expect(normalizeProductImageView("cong-nghe", "back")).toBe("photo");

    expect(productImages({
      category: "thu-y",
      image_url: "https://example.supabase.co/storage/v1/object/public/product-images/a.webp",
      images: [{ url: "https://example.supabase.co/storage/v1/object/public/product-images/a.webp", view: "front" }],
    })).toEqual([{ url: "https://example.supabase.co/storage/v1/object/public/product-images/a.webp", view: "photo" }]);
  });

  it("keeps all 12 legacy packaging sheets rendering front and back bag panels", () => {
    const legacyCodes = [
      "baby", "1101s", "1102s-plus", "800i", "800ii", "win-54",
      "win-55", "win-74s", "win-75s", "win-5", "gt3-plus", "102a",
    ];
    for (const slug of legacyCodes) {
      const url = `/assets/packaging/${slug}.webp`;
      expect(packagingArtwork(url)).not.toBeNull();
      expect(productImages({ category: "thuc-an", image_url: url, images: [] })).toEqual([
        { url, view: "front", crop: "front" },
        { url, view: "back", crop: "back" },
      ]);
    }
  });
});
