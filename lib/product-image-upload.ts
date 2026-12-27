import { productImageMaxBytes } from "./packaging";

export type SupportedProductImageMime = "image/png" | "image/jpeg" | "image/webp";

export const productImageSourceMaxBytes = 20 * 1024 * 1024;
export const productImageTargetBytes = 480 * 1024;
export const productImageMaxEdge = 2400;
export const productImageMaxSourceEdge = 16000;
export const productImageMaxSourcePixels = 64_000_000;

const headerReadBytes = 256 * 1024;
const unsupportedDesignExt = /\.(?:psd|psb|cdr|heic|heif)$/i;
const unsupportedDesignMime = /(?:photoshop|vnd\.adobe\.photoshop|coreldraw|x-cdr|heic|heif)/i;
const heifBrands = new Set(["heic", "heix", "hevc", "hevx", "mif1", "msf1", "heim", "heis"]);

export class ProductImageUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProductImageUploadError";
  }
}

export type ImageDimensions = { width: number; height: number };

export type DecodedImageSource = ImageDimensions & {
  hasAlpha: (width: number, height: number) => boolean;
  encode: (width: number, height: number, mime: SupportedProductImageMime, quality?: number) => Promise<Blob | null>;
  close: () => void;
};

export type ImageProcessingDriver = {
  decode: (file: File) => Promise<DecodedImageSource>;
};

export type PreparedProductImage = {
  file: File;
  width: number;
  height: number;
  originalBytes: number;
  compressed: boolean;
};

function ascii(bytes: Uint8Array, start: number, length: number) {
  if (start < 0 || start + length > bytes.length) return "";
  let out = "";
  for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[start + i]);
  return out;
}

export function isUnsupportedDesignFormat(file: Pick<File, "name" | "type">, header?: Uint8Array) {
  if (unsupportedDesignExt.test(file.name) || unsupportedDesignMime.test(file.type)) return true;
  if (!header || header.length < 12) return false;
  if (ascii(header, 0, 4) === "8BPS") return true;
  if (ascii(header, 0, 4) === "RIFF" && ascii(header, 8, 3) === "CDR") return true;
  if (ascii(header, 4, 4) === "ftyp" && heifBrands.has(ascii(header, 8, 4).toLowerCase())) return true;
  return false;
}

export function detectImageFormat(bytes: Uint8Array): SupportedProductImageMime | null {
  if (bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return "image/webp";
  }
  return null;
}

function readTiffOrientation(bytes: Uint8Array, tiffStart: number, limit: number): number | null {
  if (tiffStart + 8 > limit) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const byteOrder = ascii(bytes, tiffStart, 2);
  const littleEndian = byteOrder === "II" ? true : byteOrder === "MM" ? false : null;
  if (littleEndian === null) return null;
  if (view.getUint16(tiffStart + 2, littleEndian) !== 42) return null;
  const ifdOffset = view.getUint32(tiffStart + 4, littleEndian);
  const ifd = tiffStart + ifdOffset;
  if (ifd < tiffStart || ifd + 2 > limit) return null;
  const entries = view.getUint16(ifd, littleEndian);
  for (let i = 0; i < entries; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > limit) break;
    if (view.getUint16(entry, littleEndian) === 0x0112) {
      return view.getUint16(entry + 8, littleEndian);
    }
  }
  return null;
}

export function readImageDimensions(bytes: Uint8Array, format: SupportedProductImageMime): ImageDimensions | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === "image/png") {
    if (bytes.length < 24 || ascii(bytes, 12, 4) !== "IHDR") return null;
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (format === "image/webp") {
    if (bytes.length < 30) return null;
    const chunk = ascii(bytes, 12, 4);
    if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const width = view.getUint16(26, true) & 0x3fff;
      const height = view.getUint16(28, true) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8X") {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    return null;
  }

  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > bytes.length) break;
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) break;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (segmentLength >= 7 && offset + 7 <= bytes.length) {
        const height = view.getUint16(offset + 3, false);
        const width = view.getUint16(offset + 5, false);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      break;
    }
    offset += segmentLength;
  }
  return null;
}

export function needsOrientationNormalization(bytes: Uint8Array, format: SupportedProductImageMime): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === "image/jpeg") {
    let offset = 2;
    while (offset + 1 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
      if (offset + 2 > bytes.length) break;
      const segmentLength = view.getUint16(offset, false);
      if (segmentLength < 2) break;
      const segmentEnd = Math.min(bytes.length, offset + segmentLength);
      if (marker === 0xe1 && segmentEnd >= offset + 16 && ascii(bytes, offset + 2, 6) === "Exif\0\0") {
        const orientation = readTiffOrientation(bytes, offset + 8, segmentEnd);
        return orientation !== null && orientation >= 2 && orientation <= 8;
      }
      if (offset + segmentLength > bytes.length) break;
      offset += segmentLength;
    }
    return false;
  }

  if (format === "image/webp") {
    return bytes.length >= 21 && ascii(bytes, 12, 4) === "VP8X" && (bytes[20] & 0x08) !== 0;
  }

  if (format === "image/png") {
    let offset = 8;
    while (offset + 8 <= bytes.length) {
      const len = view.getUint32(offset, false);
      const type = ascii(bytes, offset + 4, 4);
      if (type === "IDAT" || type === "IEND") break;
      if (type === "eXIf") {
        const end = Math.min(bytes.length, offset + 8 + len);
        const orientation = readTiffOrientation(bytes, offset + 8, end);
        return orientation === null || (orientation >= 2 && orientation <= 8);
      }
      const next = offset + 12 + len;
      if (len > bytes.length || next <= offset || next > bytes.length) break;
      offset = next;
    }
    return false;
  }

  return false;
}

export function validatePixelDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new ProductImageUploadError("Không đọc được kích thước ảnh. Vui lòng kiểm tra lại tệp ảnh.");
  }
  if (width > productImageMaxSourceEdge || height > productImageMaxSourceEdge || width * height > productImageMaxSourcePixels) {
    throw new ProductImageUploadError("Kích thước ảnh quá lớn (tối đa 16.000 px mỗi cạnh và 64 triệu điểm ảnh).");
  }
}

export function fitImageDimensions(width: number, height: number, maxEdge: number): ImageDimensions {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function planCompressionSteps(width: number, height: number): { width: number; height: number; qualities: number[] }[] {
  const edgeLadder: { cap: number; qualities: number[] }[] = [
    { cap: productImageMaxEdge, qualities: [0.88, 0.80, 0.72, 0.64] },
    { cap: 1920, qualities: [0.84, 0.76, 0.66, 0.58] },
    { cap: 1600, qualities: [0.82, 0.74, 0.64, 0.56] },
    { cap: 1280, qualities: [0.78, 0.68, 0.58] },
    { cap: 1024, qualities: [0.74, 0.64, 0.54] },
    { cap: 800, qualities: [0.70, 0.58, 0.48] },
  ];
  const steps: { width: number; height: number; qualities: number[] }[] = [];
  let previousLongest = Infinity;
  for (const { cap, qualities } of edgeLadder) {
    const fitted = fitImageDimensions(width, height, cap);
    const longest = Math.max(fitted.width, fitted.height);
    if (longest >= previousLongest) continue;
    steps.push({ ...fitted, qualities });
    previousLongest = longest;
  }
  return steps;
}

export function renameImageFile(originalName: string, mime: SupportedProductImageMime) {
  const ext = mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : "png";
  const base = originalName.trim().replace(/\.(?:png|jpe?g|webp)$/i, "") || "anh-san-pham";
  return `${base}.${ext}`;
}

export function formatImageBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function decodeInBrowser(file: File): Promise<DecodedImageSource> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new ProductImageUploadError("Trình duyệt chưa sẵn sàng xử lý ảnh. Vui lòng thử lại.");
  }

  let bitmap: ImageBitmap | null = null;
  let image: HTMLImageElement | null = null;
  let objectUrl: string | null = null;

  if (typeof createImageBitmap === "function") {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      bitmap = null;
    }
  }

  if (!bitmap) {
    objectUrl = URL.createObjectURL(file);
    image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new ProductImageUploadError("Ảnh bị lỗi hoặc không đọc được. Vui lòng chọn ảnh khác."));
      el.src = objectUrl!;
    }).catch((error) => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      throw error;
    });
  }

  const width = bitmap ? bitmap.width : image!.naturalWidth;
  const height = bitmap ? bitmap.height : image!.naturalHeight;
  const canvas = document.createElement("canvas");
  let drawnKey = "";

  function drawToCanvas(targetWidth: number, targetHeight: number, fillWhite: boolean) {
    const key = `${targetWidth}x${targetHeight}:${fillWhite ? "w" : "t"}`;
    if (drawnKey === key && canvas.width === targetWidth && canvas.height === targetHeight) return canvas;
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ProductImageUploadError("Trình duyệt không tạo được vùng xử lý ảnh.");
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    if (fillWhite) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (bitmap) ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    else ctx.drawImage(image!, 0, 0, targetWidth, targetHeight);
    drawnKey = key;
    return canvas;
  }

  return {
    width,
    height,
    hasAlpha(targetWidth: number, targetHeight: number) {
      try {
        const target = drawToCanvas(targetWidth, targetHeight, false);
        const ctx = target.getContext("2d");
        if (!ctx) return true;
        const { data } = ctx.getImageData(0, 0, targetWidth, targetHeight);
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 255) return true;
        }
        return false;
      } catch {
        return true;
      }
    },
    async encode(targetWidth: number, targetHeight: number, mime: SupportedProductImageMime, quality?: number) {
      const target = drawToCanvas(targetWidth, targetHeight, mime === "image/jpeg");
      return new Promise<Blob | null>((resolve) => target.toBlob(resolve, mime, quality));
    },
    close() {
      canvas.width = 0;
      canvas.height = 0;
      bitmap?.close();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
  };
}

const browserDriver: ImageProcessingDriver = { decode: decodeInBrowser };

export type ValidatedProductImageSource = {
  format: SupportedProductImageMime;
  headerBytes: Uint8Array;
  headerDimensions: ImageDimensions | null;
  needsOrientation: boolean;
};

export async function validateProductImageSource(file: File): Promise<ValidatedProductImageSource> {
  if (!file || file.size <= 0) {
    throw new ProductImageUploadError("Tệp ảnh trống hoặc không đọc được.");
  }
  if (file.size > productImageSourceMaxBytes) {
    throw new ProductImageUploadError("Ảnh gốc tối đa 20 MB. Vui lòng chọn ảnh nhẹ hơn.");
  }

  let headerBytes: Uint8Array;
  try {
    headerBytes = new Uint8Array(await file.slice(0, Math.min(file.size, headerReadBytes)).arrayBuffer());
  } catch {
    throw new ProductImageUploadError("Không đọc được tệp ảnh. Vui lòng thử chọn lại.");
  }

  if (isUnsupportedDesignFormat(file, headerBytes)) {
    throw new ProductImageUploadError("Chưa hỗ trợ trực tiếp tệp PSD, CDR hoặc HEIC. Vui lòng xuất sang PNG, JPEG hoặc WebP rồi tải lên.");
  }

  const format = detectImageFormat(headerBytes);
  if (!format) {
    throw new ProductImageUploadError("Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP hợp lệ.");
  }

  const headerDimensions = readImageDimensions(headerBytes, format);
  if (headerDimensions) validatePixelDimensions(headerDimensions.width, headerDimensions.height);

  return {
    format,
    headerBytes,
    headerDimensions,
    needsOrientation: needsOrientationNormalization(headerBytes, format),
  };
}

export async function prepareProductImage(
  file: File,
  options?: { driver?: ImageProcessingDriver; targetBytes?: number },
): Promise<PreparedProductImage> {
  const { format, needsOrientation } = await validateProductImageSource(file);
  const targetBytes = Math.min(options?.targetBytes ?? productImageTargetBytes, productImageMaxBytes);
  const driver = options?.driver ?? browserDriver;

  let decoded: DecodedImageSource;
  try {
    decoded = await driver.decode(file);
  } catch (error) {
    if (error instanceof ProductImageUploadError) throw error;
    throw new ProductImageUploadError("Ảnh bị lỗi hoặc không đọc được. Vui lòng chọn ảnh khác.");
  }

  try {
    validatePixelDimensions(decoded.width, decoded.height);
    const steps = planCompressionSteps(decoded.width, decoded.height);
    const first = steps[0];
    const alreadyFitsBudget = !needsOrientation &&
      file.size <= targetBytes &&
      Math.max(decoded.width, decoded.height) <= productImageMaxEdge;

    if (alreadyFitsBudget && format === "image/webp") {
      return { file, width: decoded.width, height: decoded.height, originalBytes: file.size, compressed: false };
    }

    const firstWebp = await decoded.encode(first.width, first.height, "image/webp", first.qualities[0]);
    const supportsWebp = Boolean(firstWebp && firstWebp.type === "image/webp");

    if (alreadyFitsBudget) {
      if (supportsWebp && firstWebp && firstWebp.size < file.size && firstWebp.size <= targetBytes) {
        const webpFile = new File([firstWebp], renameImageFile(file.name, "image/webp"), { type: "image/webp" });
        return { file: webpFile, width: first.width, height: first.height, originalBytes: file.size, compressed: true };
      }
      return { file, width: decoded.width, height: decoded.height, originalBytes: file.size, compressed: false };
    }

    let producedAny = false;
    const fitsBudget = (blob: Blob | null, mime: SupportedProductImageMime) => {
      if (!blob || blob.size <= 0 || blob.type !== mime) return false;
      producedAny = true;
      return blob.size <= targetBytes;
    };

    if (supportsWebp) {
      if (fitsBudget(firstWebp, "image/webp")) {
        const resultFile = new File([firstWebp!], renameImageFile(file.name, "image/webp"), { type: "image/webp" });
        return { file: resultFile, width: first.width, height: first.height, originalBytes: file.size, compressed: true };
      }
      for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
        const step = steps[stepIndex];
        const qualities = stepIndex === 0 ? step.qualities.slice(1) : step.qualities;
        for (const quality of qualities) {
          const blob = await decoded.encode(step.width, step.height, "image/webp", quality);
          if (fitsBudget(blob, "image/webp")) {
            const resultFile = new File([blob!], renameImageFile(file.name, "image/webp"), { type: "image/webp" });
            return { file: resultFile, width: step.width, height: step.height, originalBytes: file.size, compressed: true };
          }
        }
      }
    } else {
      const keepTransparency = format !== "image/jpeg" && decoded.hasAlpha(first.width, first.height);
      const fallbackMime: SupportedProductImageMime = keepTransparency ? "image/png" : "image/jpeg";
      for (const step of steps) {
        if (fallbackMime === "image/png") {
          const blob = await decoded.encode(step.width, step.height, "image/png");
          if (fitsBudget(blob, "image/png")) {
            const resultFile = new File([blob!], renameImageFile(file.name, "image/png"), { type: "image/png" });
            return { file: resultFile, width: step.width, height: step.height, originalBytes: file.size, compressed: true };
          }
        } else {
          for (const quality of step.qualities) {
            const blob = await decoded.encode(step.width, step.height, "image/jpeg", quality);
            if (fitsBudget(blob, "image/jpeg")) {
              const resultFile = new File([blob!], renameImageFile(file.name, "image/jpeg"), { type: "image/jpeg" });
              return { file: resultFile, width: step.width, height: step.height, originalBytes: file.size, compressed: true };
            }
          }
        }
      }
    }

    if (!producedAny) {
      throw new ProductImageUploadError("Không nén được ảnh trên trình duyệt này. Vui lòng chuyển ảnh sang WebP/JPEG hoặc thử ảnh khác.");
    }
    throw new ProductImageUploadError(
      `Không nén được ảnh về mức tối đa ${formatImageBytes(targetBytes)} để đảm bảo đủ dung lượng khi tải nhiều ảnh. Vui lòng cắt gọn hoặc giảm độ phân giải ảnh rồi thử lại.`,
    );
  } finally {
    decoded.close();
  }
}
