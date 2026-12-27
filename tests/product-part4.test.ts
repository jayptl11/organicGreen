import { access, mkdir, readdir, readFile, rm, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteProductAction, saveProductAction } from "@/app/actions";
import { POST as handleExcelImport } from "@/app/quan-tri/(noi-bo)/san-pham/nhap-excel/xu-ly/route";
import { productSaveNotice, productSaveReturnUrl } from "@/lib/admin-list-links";
import { signInAdmin } from "@/lib/auth";
import { productCodeRuleHint } from "@/lib/catalog";
import { productForAdmin, saveProduct } from "@/lib/data";
import { readProducts } from "@/lib/excel";
import { excelColumns, sheetName } from "@/lib/excel-columns";
import { demoListProducts, demoSaveProduct, demoUploadPath } from "@/lib/local-store";
import {
  cleanupOrphanedProductImageFiles,
  managedProductImageFile,
  unusedManagedProductImageFiles,
} from "@/lib/product-image-cleanup";
import { demoProducts } from "@/lib/seed";
import { parseProduct, productSlug } from "@/lib/validation";
import { validateZip } from "../scripts/validate-zip.cjs";

const jar = vi.hoisted(() => new Map<string, { value: string }>());

vi.mock("next/server", async (original) => ({ ...await original<typeof import("next/server")>(), after: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => jar.get(key),
    getAll: () => [...jar.entries()].map(([name, { value }]) => ({ name, value })),
    set: (key: string, value: string) => jar.set(key, { value }),
    delete: (key: string) => jar.delete(key),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
  unstable_cache: (callback: unknown) => callback,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("REDIRECT:" + url);
  },
}));
vi.mock("node:sqlite", async (original) => {
  const sqlite = await original<typeof import("node:sqlite")>();
  return {
    ...sqlite,
    DatabaseSync: class extends sqlite.DatabaseSync {
      constructor() {
        super(":memory:");
      }
    },
  };
});

const password = "local-fixture-2026";
const tinyPng = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

async function fileExists(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function demoFilenameFromUrl(url: string) {
  expect(url.startsWith("/anh-san-pham/")).toBe(true);
  return url.slice("/anh-san-pham/".length);
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("OG_LOCAL_DEMO", "1");
  vi.stubEnv("OG_DEMO_SESSION_SECRET", "test-session-secret");
  vi.stubEnv("OG_DEMO_PASSWORD", password);
});

afterEach(() => {
  jar.clear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Part 4.1 — Product code validation copy and backwards-compatible rules", () => {
  it("keeps the exact code regex and slug format while reporting accurate character rules", () => {
    const base = {
      name: "Sản phẩm thử",
      category: "thuc-an",
      animal: "heo",
      stage: "Tập ăn",
      group_name: "",
      summary: "",
      details: "",
    };

    for (const validCode of ["1101S", "1102S+", "GT3 PLUS", "sp_01.a-2", "A".repeat(40)]) {
      const result = parseProduct({ ...base, code: validCode });
      expect(result.issues).toEqual([]);
    }

    for (const invalidCode of ["", "   ", "MÃ01", "1101/S", "SP@1", "-101", "+101", ".101", "_101", "A".repeat(41)]) {
      const result = parseProduct({ ...base, code: invalidCode });
      expect(result.issues.length).toBeGreaterThan(0);
      expect(result.issues[0]).toContain("chữ không dấu A–Z");
      expect(result.issues[0]).toContain("+ _ . -");
      expect(result.issues[0]).toContain("1–40");
      expect(result.issues[0]).toContain("bắt đầu bằng chữ hoặc số");
    }

    expect(productCodeRuleHint).toContain("A–Z");
    expect(productCodeRuleHint).toContain("+ _ . -");
    expect(productCodeRuleHint).not.toContain(";");
    expect(productSlug("1101S")).toBe("1101s");
    expect(productSlug("1102S+")).toMatch(/^1102s--[a-f0-9]{12}$/);
    expect(productSlug("GT3 PLUS")).toMatch(/^gt3-plus--[a-f0-9]{12}$/);
  });
});

describe("Part 4.2 — Product Excel template safety and real import", () => {
  it("ships an empty formatted Sản phẩm sheet without real 1101S data, keeps dropdowns and imports filled rows", async () => {
    const templatePath = join(process.cwd(), "public", "mau-nhap-san-pham.xlsx");
    const rawBuffer = await readFile(templatePath);
    await expect(validateZip(rawBuffer)).resolves.toBeUndefined();

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(toArrayBuffer(rawBuffer));
    const productsSheet = workbook.getWorksheet(sheetName);
    const guideSheet = workbook.getWorksheet("Hướng dẫn");
    expect(productsSheet).toBeTruthy();
    expect(guideSheet).toBeTruthy();

    const headers = Object.values(excelColumns);
    expect(headers.map((_, idx) => productsSheet!.getRow(1).getCell(idx + 1).text.trim())).toEqual(headers);
    expect(productsSheet!.actualRowCount).toBe(1);
    expect(productsSheet!.getRow(2).getCell(1).text.trim()).toBe("");
    expect(productsSheet!.getRow(2).getCell(1).numFmt).toBe("@");
    expect(productsSheet!.getRow(2).getCell(3).dataValidation?.type).toBe("list");
    expect(productsSheet!.getRow(2).getCell(3).dataValidation?.formulae?.[0]).toContain("Thức ăn chăn nuôi");
    expect(productsSheet!.getRow(2).getCell(4).dataValidation?.type).toBe("list");
    expect(productsSheet!.getRow(2).getCell(4).dataValidation?.formulae?.[0]).toContain("Heo");

    const realCodes = new Set(demoProducts.map((item) => item.code));
    productsSheet!.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.eachCell((cell) => {
        expect(realCodes.has(cell.text.trim())).toBe(false);
        expect(cell.text).not.toMatch(/1101S/i);
      });
    });

    let guideHasSafeExample = false;
    guideSheet!.eachRow((row) => {
      row.eachCell((cell) => {
        expect(cell.text).not.toMatch(/1101S/i);
        if (cell.text.trim() === "MAU-001") guideHasSafeExample = true;
      });
    });
    expect(guideHasSafeExample).toBe(true);

    // Uploading the untouched template must never modify real catalog entries like 1101S.
    const untouchedCheck = await readProducts(toArrayBuffer(rawBuffer));
    expect(untouchedCheck).toEqual({ products: [], errors: ["Chưa có dòng sản phẩm để nhập."] });

    await signInAdmin("quantri@example.test", password);
    const before1101s = demoListProducts(false).find((item) => item.code === "1101S");
    expect(before1101s).toBeTruthy();

    const untouchedBody = new FormData();
    untouchedBody.set("phase", "preview");
    untouchedBody.set("file", new File([toArrayBuffer(rawBuffer)], "mau-nhap-san-pham.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    const untouchedRes = await handleExcelImport(
      new Request("http://localhost:3000/quan-tri/san-pham/nhap-excel/xu-ly", { method: "POST", body: untouchedBody }),
    );
    expect(untouchedRes.status).toBe(422);
    expect(await untouchedRes.json()).toEqual({ errors: ["Chưa có dòng sản phẩm để nhập."] });

    // Create a seedable test product to verify update path without touching 1101S.
    demoSaveProduct({
      code: "ZZXLSUPD",
      name: "Tên cũ trước khi nhập Excel",
      category: "thuc-an",
      animal: "heo",
      stage: "Tập ăn",
      group_name: "Thức ăn cho heo",
      summary: "Mô tả cũ",
      details: null,
      image_url: null,
      images: [],
      status: "published",
    });

    // Fill rows into a clone of the template and run full preview + apply import.
    const filledBook = new ExcelJS.Workbook();
    await filledBook.xlsx.load(toArrayBuffer(rawBuffer));
    const sheet = filledBook.getWorksheet(sheetName)!;
    const writeRow = (rowNumber: number, values: string[]) => {
      const row = sheet.getRow(rowNumber);
      values.forEach((value, idx) => {
        row.getCell(idx + 1).value = value;
      });
    };
    writeRow(2, [
      "ZZXLSNEW",
      "Sản phẩm mới từ mẫu Excel",
      "Thức ăn chăn nuôi",
      "Gà",
      "Gà con",
      "Thức ăn cho gà",
      "Mô tả ngắn mới",
      "Chỉ tiêu dinh dưỡng: Đạm 19%.",
    ]);
    writeRow(3, [
      "ZZXLSUPD",
      "Tên đã cập nhật qua Excel",
      "Thức ăn chăn nuôi",
      "",
      "",
      "",
      "",
      "",
    ]);
    const filledBuffer = Buffer.from(await filledBook.xlsx.writeBuffer());
    const filledArrayBuffer = toArrayBuffer(filledBuffer);

    const parsedFilled = await readProducts(filledArrayBuffer);
    expect(parsedFilled.errors).toEqual([]);
    expect(parsedFilled.products).toHaveLength(2);

    const previewBody = new FormData();
    previewBody.set("phase", "preview");
    previewBody.set("file", new File([filledArrayBuffer], "nhap-that.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    const previewRes = await handleExcelImport(
      new Request("http://localhost:3000/quan-tri/san-pham/nhap-excel/xu-ly", { method: "POST", body: previewBody }),
    );
    expect(previewRes.status).toBe(200);
    const previewJson = await previewRes.json() as { rows: { code: string; change: string }[]; checksum: string };
    expect(previewJson.rows).toEqual([
      { row: 2, code: "ZZXLSNEW", name: "Sản phẩm mới từ mẫu Excel", change: "new" },
      { row: 3, code: "ZZXLSUPD", name: "Tên đã cập nhật qua Excel", change: "update" },
    ]);
    expect(previewJson.checksum).toBeTruthy();

    const applyBody = new FormData();
    applyBody.set("phase", "apply");
    applyBody.set("checksum", previewJson.checksum);
    applyBody.set("file", new File([filledArrayBuffer], "nhap-that.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }));
    const applyRes = await handleExcelImport(
      new Request("http://localhost:3000/quan-tri/san-pham/nhap-excel/xu-ly", { method: "POST", body: applyBody }),
    );
    expect(applyRes.status).toBe(200);
    expect(await applyRes.json()).toEqual({ imported: 2 });

    const allAfter = demoListProducts(false);
    expect(allAfter.find((item) => item.code === "ZZXLSNEW")).toMatchObject({
      name: "Sản phẩm mới từ mẫu Excel",
      category: "thuc-an",
      animal: "ga",
      status: "draft",
    });
    expect(allAfter.find((item) => item.code === "ZZXLSUPD")).toMatchObject({
      name: "Tên đã cập nhật qua Excel",
      animal: "heo",
      summary: "Mô tả cũ",
      status: "published",
    });
    expect(allAfter.find((item) => item.code === "1101S")?.summary).toBe(before1101s?.summary);
  });
});

describe("Part 4.3 — Safe cleanup of old managed product images", () => {
  it("matches only app-managed origin, product-images bucket and canonical UUID filenames", () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const supaTarget = { mode: "supabase" as const, supabaseOrigin: "https://og.supabase.co" };
    const demoTarget = { mode: "demo" as const };

    expect(managedProductImageFile(`https://og.supabase.co/storage/v1/object/public/product-images/${id}.webp`, supaTarget))
      .toBe(`${id}.webp`);
    expect(managedProductImageFile(`https://og.supabase.co/storage/v1/object/public/product-images/${id}.png`, supaTarget))
      .toBe(`${id}.png`);
    expect(managedProductImageFile(`https://og.supabase.co/storage/v1/object/public/product-images/${id}.jpg`, supaTarget))
      .toBe(`${id}.jpg`);

    for (const ignored of [
      "/assets/packaging/1101s.webp",
      "/assets/ln1.png",
      `/anh-san-pham/${id}.webp`,
      `https://other.supabase.co/storage/v1/object/public/product-images/${id}.webp`,
      `https://og.supabase.co/storage/v1/object/public/community-images/${id}.webp`,
      `https://og.supabase.co/storage/v1/object/public/product-images/nested/${id}.webp`,
      `https://og.supabase.co/storage/v1/object/public/product-images/${id}.gif`,
      `https://og.supabase.co/storage/v1/object/public/product-images/${id}.webp?v=1`,
      `https://og.supabase.co/storage/v1/object/public/product-images/${id}.webp#hash`,
      "https://og.supabase.co/storage/v1/object/public/product-images/1101s.webp",
      "https://cdn.example.com/photo.webp",
      null,
      "",
    ]) {
      expect(managedProductImageFile(ignored, supaTarget)).toBeNull();
    }

    expect(managedProductImageFile(`/anh-san-pham/${id}.webp`, demoTarget)).toBe(`${id}.webp`);
    for (const ignored of [
      "/assets/packaging/1101s.webp",
      `https://og.supabase.co/storage/v1/object/public/product-images/${id}.webp`,
      `/anh-san-pham/site-video-${id}.mp4`,
      `/anh-san-pham/../${id}.webp`,
      `/anh-san-pham/${id}.webp?x=1`,
      "/anh-san-pham/custom.png",
    ]) {
      expect(managedProductImageFile(ignored, demoTarget)).toBeNull();
    }
  });

  it("keeps referenced files and logs cleanup errors without throwing", async () => {
    const a = "11111111-1111-4111-8111-111111111111.webp";
    const b = "22222222-2222-4222-8222-222222222222.png";
    const target = { mode: "supabase" as const, supabaseOrigin: "https://og.supabase.co" };
    const urlA = `https://og.supabase.co/storage/v1/object/public/product-images/${a}`;
    const urlB = `https://og.supabase.co/storage/v1/object/public/product-images/${b}`;

    expect(unusedManagedProductImageFiles({ image_url: urlA, images: [{ url: urlA }, { url: urlB }] }, { image_url: urlA, images: [{ url: urlA }] }, target))
      .toEqual([b]);

    const logged: string[] = [];
    const removeFiles = vi.fn(async () => {
      throw new Error("storage offline");
    });
    const failedRemove = await cleanupOrphanedProductImageFiles({
      candidates: [a, b],
      findReferencedFiles: async () => new Set([a]),
      removeFiles,
      logError: (msg) => logged.push(msg),
    });
    expect(removeFiles).toHaveBeenCalledWith([b]);
    expect(failedRemove).toEqual({ removed: [], skipped: [a], failed: true });
    expect(logged.length).toBe(1);

    const removeSkipped = vi.fn(async () => {});
    const failedVerify = await cleanupOrphanedProductImageFiles({
      candidates: [b],
      findReferencedFiles: async () => {
        throw new Error("db timeout");
      },
      removeFiles: removeSkipped,
      logError: (msg) => logged.push(msg),
    });
    expect(removeSkipped).not.toHaveBeenCalled();
    expect(failedVerify).toEqual({ removed: [], skipped: [b], failed: true });
    expect(logged.length).toBe(2);
  });

  it("cleans up unique old files after save/delete, preserves shared/external/assets files, keeps old files on error, and logs post-commit cleanup failures", async () => {
    await signInAdmin("quantri@example.test", password);
    const cleanupPaths: string[] = [];

    try {
      // 1. Create product with 2 unique managed images.
      const createForm = form({
        code: "ZZCLN1",
        name: "Sản phẩm kiểm thử dọn ảnh",
        category: "thu-y",
        status: "draft",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }, { previous: null, view: "photo" }]),
      });
      createForm.set("product_image_0", new File([tinyPng], "a.png", { type: "image/png" }));
      createForm.set("product_image_1", new File([tinyPng], "b.png", { type: "image/png" }));
      await expect(saveProductAction({}, createForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const created = demoListProducts(false).find((item) => item.code === "ZZCLN1")!;
      expect(created.images).toHaveLength(2);
      const fileA = demoFilenameFromUrl(created.images![0].url);
      const fileB = demoFilenameFromUrl(created.images![1].url);
      cleanupPaths.push(demoUploadPath(fileA), demoUploadPath(fileB));
      expect(await fileExists(demoUploadPath(fileA))).toBe(true);
      expect(await fileExists(demoUploadPath(fileB))).toBe(true);

      // 2. Overwrite conflict mid-save must keep old files AND roll back newly uploaded file.
      const uploadsDir = dirname(demoUploadPath(fileA));
      const beforeConflictFiles = new Set(await readdir(uploadsDir));
      await expect(saveProduct(
        {
          code: created.code,
          name: "Ghi đè bị chặn",
          category: "thu-y",
          animal: null,
          stage: null,
          group_name: null,
          summary: null,
          details: null,
        },
        "draft",
        { ...created, updated_at: "2020-01-01T00:00:00.000Z" },
        [{ previous: null, view: "photo", file: new File([tinyPng], "rollback.png", { type: "image/png" }) }],
      )).rejects.toThrow("Ảnh hoặc thông tin đã thay đổi");
      const afterConflictFiles = new Set(await readdir(uploadsDir));
      expect([...afterConflictFiles].filter((name) => !beforeConflictFiles.has(name))).toEqual([]);
      expect(await fileExists(demoUploadPath(fileA))).toBe(true);
      expect(await fileExists(demoUploadPath(fileB))).toBe(true);

      // 3. Successful edit replacing image A with C and removing image B cleans up A and B.
      const replaceForm = form({
        id: created.id,
        updated_at: created.updated_at,
        code: created.code,
        name: created.name,
        category: "thu-y",
        status: "draft",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }]),
      });
      replaceForm.set("product_image_0", new File([tinyPng], "c.png", { type: "image/png" }));
      await expect(saveProductAction({}, replaceForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const updated = (await productForAdmin(created.id))!;
      expect(updated.images).toHaveLength(1);
      const fileC = demoFilenameFromUrl(updated.images![0].url);
      cleanupPaths.push(demoUploadPath(fileC));
      expect(await fileExists(demoUploadPath(fileC))).toBe(true);
      expect(await fileExists(demoUploadPath(fileA))).toBe(false);
      expect(await fileExists(demoUploadPath(fileB))).toBe(false);

      // 4. Delete product removes unique managed file C.
      await expect(deleteProductAction({}, form({ id: updated.id, updated_at: updated.updated_at })))
        .rejects.toThrow("REDIRECT:/quan-tri/san-pham?thao-tac=da-xoa");
      expect(await fileExists(demoUploadPath(fileC))).toBe(false);

      // 5. Shared files across draft (images) and hidden (image_url) products are preserved.
      const sharedForm = form({
        code: "ZZSHR1",
        name: "Sản phẩm ảnh dùng chung",
        category: "thu-y",
        status: "published",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }, { previous: null, view: "photo" }]),
      });
      sharedForm.set("product_image_0", new File([tinyPng], "s1.png", { type: "image/png" }));
      sharedForm.set("product_image_1", new File([tinyPng], "s2.png", { type: "image/png" }));
      await expect(saveProductAction({}, sharedForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const shr1 = demoListProducts(false).find((item) => item.code === "ZZSHR1")!;
      const sharedUrl1 = shr1.images![0].url;
      const sharedUrl2 = shr1.images![1].url;
      const sharedFile1 = demoFilenameFromUrl(sharedUrl1);
      const sharedFile2 = demoFilenameFromUrl(sharedUrl2);
      cleanupPaths.push(demoUploadPath(sharedFile1), demoUploadPath(sharedFile2));

      demoSaveProduct({
        code: "ZZSHRDRAFT",
        name: "Bản nháp dùng chung qua images",
        category: "thu-y",
        animal: null,
        stage: null,
        group_name: null,
        summary: null,
        details: null,
        image_url: null,
        images: [{ url: sharedUrl1, view: "photo" }],
        status: "draft",
      });
      demoSaveProduct({
        code: "ZZSHRHIDDEN",
        name: "Sản phẩm ẩn dùng chung qua image_url",
        category: "thu-y",
        animal: null,
        stage: null,
        group_name: null,
        summary: null,
        details: null,
        image_url: sharedUrl2,
        images: [],
        status: "hidden",
      });

      // Remove both images from ZZSHR1 -> both files must remain because draft & hidden still reference them.
      await expect(saveProductAction({}, form({
        id: shr1.id,
        updated_at: shr1.updated_at,
        code: shr1.code,
        name: shr1.name,
        category: "thu-y",
        status: "published",
        image_slots: "[]",
      }))).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");
      expect(await fileExists(demoUploadPath(sharedFile1))).toBe(true);
      expect(await fileExists(demoUploadPath(sharedFile2))).toBe(true);

      // Deleting draft removes sharedFile1 (now unreferenced) while keeping sharedFile2 (still on hidden).
      const shrDraft = demoListProducts(false).find((item) => item.code === "ZZSHRDRAFT")!;
      await expect(deleteProductAction({}, form({ id: shrDraft.id, updated_at: shrDraft.updated_at })))
        .rejects.toThrow("REDIRECT:/quan-tri/san-pham?thao-tac=da-xoa");
      expect(await fileExists(demoUploadPath(sharedFile1))).toBe(false);
      expect(await fileExists(demoUploadPath(sharedFile2))).toBe(true);

      // Deleting hidden now removes sharedFile2 cleanly.
      const shrHidden = demoListProducts(false).find((item) => item.code === "ZZSHRHIDDEN")!;
      await expect(deleteProductAction({}, form({ id: shrHidden.id, updated_at: shrHidden.updated_at })))
        .rejects.toThrow("REDIRECT:/quan-tri/san-pham?thao-tac=da-xoa");
      expect(await fileExists(demoUploadPath(sharedFile2))).toBe(false);

      // 6. Static /assets and external images are never deleted on save/delete.
      demoSaveProduct({
        code: "ZZASSET1",
        name: "Sản phẩm ảnh tĩnh và ngoài",
        category: "thuc-an",
        animal: "heo",
        stage: "Tập ăn",
        group_name: null,
        summary: null,
        details: null,
        image_url: "/assets/packaging/1101s.webp",
        images: [
          { url: "/assets/packaging/1101s.webp", view: "front" },
          { url: "https://cdn.example.com/outside.webp", view: "photo" },
        ],
        status: "draft",
      });
      const assetProduct = demoListProducts(false).find((item) => item.code === "ZZASSET1")!;
      await expect(deleteProductAction({}, form({ id: assetProduct.id, updated_at: assetProduct.updated_at })))
        .rejects.toThrow("REDIRECT:/quan-tri/san-pham?thao-tac=da-xoa");
      expect(await fileExists(join(process.cwd(), "public", "assets", "packaging", "1101s.webp"))).toBe(true);

      // 7. Post-commit cleanup error is logged without failing the save or deleting the new file.
      const errCreateForm = form({
        code: "ZZERR1",
        name: "Sản phẩm lỗi dọn ảnh sau lưu",
        category: "thu-y",
        status: "draft",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }]),
      });
      errCreateForm.set("product_image_0", new File([tinyPng], "old.png", { type: "image/png" }));
      await expect(saveProductAction({}, errCreateForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const errProd = demoListProducts(false).find((item) => item.code === "ZZERR1")!;
      const oldBlockedFile = demoFilenameFromUrl(errProd.images![0].url);
      const oldBlockedPath = demoUploadPath(oldBlockedFile);
      cleanupPaths.push(oldBlockedPath);
      await unlink(oldBlockedPath);
      await mkdir(oldBlockedPath);

      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const errReplaceForm = form({
        id: errProd.id,
        updated_at: errProd.updated_at,
        code: errProd.code,
        name: errProd.name,
        category: "thu-y",
        status: "draft",
        image_slots: JSON.stringify([{ previous: null, view: "photo" }]),
      });
      errReplaceForm.set("product_image_0", new File([tinyPng], "new.png", { type: "image/png" }));
      await expect(saveProductAction({}, errReplaceForm)).rejects.toThrow("REDIRECT:/quan-tri/san-pham?da-luu=1");

      const afterErrSave = (await productForAdmin(errProd.id))!;
      const newSavedFile = demoFilenameFromUrl(afterErrSave.images![0].url);
      cleanupPaths.push(demoUploadPath(newSavedFile));
      expect(await fileExists(demoUploadPath(newSavedFile))).toBe(true);
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("[product-image-cleanup]"), expect.anything());
    } finally {
      await Promise.allSettled(cleanupPaths.map((targetPath) => rm(targetPath, { recursive: true, force: true })));
    }
  });
});

describe("Part 4.4 — Clear save feedback and filter-hidden product lookup", () => {
  it("builds backwards-compatible return URLs and renders clear draft/published notices with find link when hidden", async () => {
    expect(productSaveReturnUrl("/quan-tri/san-pham?trangthai=published&trang=2", "draft", "SP-01"))
      .toBe("/quan-tri/san-pham?trangthai=published&trang=2&da-luu=1&trang-thai-luu=draft&ma-luu=SP-01");
    expect(productSaveReturnUrl("/quan-tri/san-pham?thao-tac=da-xoa&danhmuc=thu-y", "published", "1102S+"))
      .toBe("/quan-tri/san-pham?danhmuc=thu-y&da-luu=1&trang-thai-luu=published&ma-luu=1102S%2B");
    expect(productSaveReturnUrl("https://evil.example/quan-tri/san-pham?q=x", "draft", "SP-01"))
      .toBe("/quan-tri/san-pham?da-luu=1&trang-thai-luu=draft&ma-luu=SP-01");

    expect(productSaveNotice({
      saved: "1",
      savedStatus: "draft",
      savedCode: "SP-01",
      visibleCodes: ["SP-01"],
      hasFilters: false,
    })).toEqual({
      message: "Đã lưu nháp sản phẩm SP-01 (chưa hiển thị trên website).",
      hiddenReason: null,
      findHref: null,
      findLabel: null,
    });

    expect(productSaveNotice({
      saved: "1",
      savedStatus: "draft",
      savedCode: "SP-01",
      visibleCodes: ["1101S"],
      hasFilters: true,
    })).toEqual({
      message: "Đã lưu nháp sản phẩm SP-01 (chưa hiển thị trên website).",
      hiddenReason: "Bộ lọc hiện tại đang ẩn sản phẩm này.",
      findHref: "/quan-tri/san-pham?q=SP-01",
      findLabel: "Tìm mã SP-01 →",
    });

    expect(productSaveNotice({
      saved: "1",
      savedStatus: "published",
      savedCode: "1102S+",
      visibleCodes: ["1101S"],
      hasFilters: true,
    })).toEqual({
      message: "Đã lưu và công khai sản phẩm 1102S+ lên website.",
      hiddenReason: "Bộ lọc hiện tại đang ẩn sản phẩm này.",
      findHref: "/quan-tri/san-pham?q=1102S%2B",
      findLabel: "Tìm mã 1102S+ →",
    });

    expect(productSaveNotice({
      saved: "1",
      savedStatus: "hidden",
      savedCode: "ZZ99",
      visibleCodes: ["1101S"],
      hasFilters: false,
    })).toEqual({
      message: "Đã lưu sản phẩm ZZ99 ở trạng thái Ẩn.",
      hiddenReason: "Sản phẩm đang nằm ở trang khác trong danh sách.",
      findHref: "/quan-tri/san-pham?q=ZZ99",
      findLabel: "Tìm mã ZZ99 →",
    });

    // Legacy ?da-luu=1 URL remains supported and untrusted query strings are sanitized.
    expect(productSaveNotice({
      saved: "1",
      visibleCodes: [],
      hasFilters: true,
    })).toEqual({
      message: "Đã lưu sản phẩm.",
      hiddenReason: null,
      findHref: null,
      findLabel: null,
    });

    expect(productSaveNotice({
      saved: "1",
      savedStatus: "bogus",
      savedCode: "<script>alert(1)</script>",
      visibleCodes: [],
      hasFilters: true,
    })).toEqual({
      message: "Đã lưu sản phẩm.",
      hiddenReason: null,
      findHref: null,
      findLabel: null,
    });

    // Server action redirect preserves filters and appends status + code parameters after da-luu=1.
    await signInAdmin("quantri@example.test", password);
    await expect(saveProductAction({}, form({
      code: "ZZMSG1",
      name: "Sản phẩm nháp kiểm thử thông báo",
      category: "thu-y",
      status: "draft",
      image_slots: "[]",
      ve: "/quan-tri/san-pham?trangthai=published",
    }))).rejects.toThrow(
      "REDIRECT:/quan-tri/san-pham?trangthai=published&da-luu=1&trang-thai-luu=draft&ma-luu=ZZMSG1",
    );

    await expect(saveProductAction({}, form({
      code: "ZZMSG2",
      name: "Sản phẩm công khai kiểm thử thông báo",
      category: "thuc-an",
      animal: "heo",
      stage: "Tập ăn",
      status: "published",
      image_slots: "[]",
      ve: "/quan-tri/san-pham?danhmuc=thu-y",
    }))).rejects.toThrow(
      "REDIRECT:/quan-tri/san-pham?danhmuc=thu-y&da-luu=1&trang-thai-luu=published&ma-luu=ZZMSG2",
    );
  });
});
