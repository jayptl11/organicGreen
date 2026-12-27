import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product, ProductImage } from "@/lib/catalog";
import { deleteProduct, saveProduct } from "@/lib/data";
import { findReferencedManagedFilesByUrl } from "@/lib/product-image-cleanup";

const mockState = vi.hoisted(() => ({
  db: null as unknown,
  user: { id: "00000000-0000-4000-8000-000000000100", email: "admin@example.test" },
}));

vi.mock("@/lib/supabase", () => ({
  authenticatedDatabase: async () => mockState.db,
  authenticatedUser: async () => mockState.user,
  publicDatabase: () => null,
  serviceDatabase: () => {
    throw new Error("serviceDatabase should not be called in admin product storage tests");
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error("REDIRECT:" + url);
  },
}));

const supabaseOrigin = "https://og.supabase.co";
const tinyPng = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

function managedUrl(filename: string) {
  return `${supabaseOrigin}/storage/v1/object/public/product-images/${filename}`;
}

type FakeRow = {
  id: string;
  code: string;
  status: "draft" | "published" | "hidden";
  deleted_at: string | null;
  updated_at: string;
  image_url: string | null;
  images: ProductImage[];
};

type WriteMode = "ok" | "conflict" | "commit_then_network_error" | "network_error_without_commit";

function createFakeSupabase(initialRows: FakeRow[], initialStorageFiles: string[]) {
  const rows: FakeRow[] = initialRows.map((row) => ({ ...row, images: [...row.images] }));
  const storageFiles = new Set<string>(initialStorageFiles);
  const uploadedFiles: string[] = [];
  const removedBatches: string[][] = [];
  const queryLog: { kind: "eq" | "contains"; column: string; value: string }[] = [];

  const controls = {
    writeMode: "ok" as WriteMode,
    verifyError: null as Error | null,
    removeError: null as Error | null,
  };

  const db = {
    async rpc(name: string) {
      if (name === "is_og_admin") return { data: true, error: null };
      throw new Error(`Unexpected rpc: ${name}`);
    },
    storage: {
      from(bucket: string) {
        if (bucket !== "product-images") throw new Error(`Unexpected bucket: ${bucket}`);
        return {
          async upload(filename: string) {
            storageFiles.add(filename);
            uploadedFiles.push(filename);
            return { data: { path: filename }, error: null };
          },
          getPublicUrl(filename: string) {
            return { data: { publicUrl: managedUrl(filename) } };
          },
          async remove(files: string[]) {
            if (controls.removeError) return { data: null, error: controls.removeError };
            removedBatches.push([...files]);
            for (const file of files) storageFiles.delete(file);
            return { data: files.map((name) => ({ name })), error: null };
          },
        };
      },
    },
    from(table: string) {
      if (table !== "products") throw new Error(`Unexpected table: ${table}`);
      return {
        select(columns: string) {
          if (columns !== "id") {
            throw new Error(`Expected targeted 'id' existence query, got select('${columns}')`);
          }
          return {
            eq(column: string, value: string) {
              queryLog.push({ kind: "eq", column, value });
              return {
                async limit(count: number) {
                  expect(count).toBe(1);
                  if (controls.verifyError) return { data: null, error: controls.verifyError };
                  const hits = rows
                    .filter((row) => column === "image_url" && row.image_url === value)
                    .slice(0, count)
                    .map((row) => ({ id: row.id }));
                  return { data: hits, error: null };
                },
              };
            },
            contains(column: string, value: string) {
              queryLog.push({ kind: "contains", column, value });
              return {
                async limit(count: number) {
                  expect(count).toBe(1);
                  if (controls.verifyError) return { data: null, error: controls.verifyError };
                  const parsed = JSON.parse(value) as { url?: string }[];
                  const targetUrl = parsed[0]?.url;
                  const hits = rows
                    .filter((row) => column === "images" && row.images.some((img) => img.url === targetUrl))
                    .slice(0, count)
                    .map((row) => ({ id: row.id }));
                  return { data: hits, error: null };
                },
              };
            },
          };
        },
        async insert(payload: Record<string, unknown>) {
          if (controls.writeMode === "network_error_without_commit") {
            throw new Error("connection reset before commit");
          }
          rows.push({
            id: "00000000-0000-4000-8000-000000000999",
            code: String(payload.code),
            status: payload.status as FakeRow["status"],
            deleted_at: null,
            updated_at: new Date().toISOString(),
            image_url: (payload.image_url as string | null) ?? null,
            images: Array.isArray(payload.images) ? (payload.images as ProductImage[]) : [],
          });
          if (controls.writeMode === "commit_then_network_error") {
            throw new Error("network dropped after commit");
          }
          return { data: null, error: null };
        },
        update(payload: Record<string, unknown>) {
          return {
            eq(_col1: string, id: string) {
              return {
                eq(_col2: string, updatedAt: string) {
                  return {
                    is(_col3: string, _nullVal: null) {
                      return {
                        select(_cols: string) {
                          return {
                            async maybeSingle() {
                              if (controls.writeMode === "network_error_without_commit") {
                                throw new Error("connection reset");
                              }
                              if (controls.writeMode === "conflict") {
                                return { data: null, error: null };
                              }
                              const row = rows.find(
                                (entry) => entry.id === id && entry.updated_at === updatedAt && entry.deleted_at === null,
                              );
                              if (!row) return { data: null, error: null };
                              row.image_url = (payload.image_url as string | null) ?? null;
                              row.images = Array.isArray(payload.images) ? (payload.images as ProductImage[]) : [];
                              row.updated_at = String(payload.updated_at ?? new Date().toISOString());
                              if (controls.writeMode === "commit_then_network_error") {
                                throw new Error("socket closed after commit");
                              }
                              return { data: { id: row.id }, error: null };
                            },
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
        delete() {
          return {
            eq(_col1: string, id: string) {
              return {
                eq(_col2: string, updatedAt: string) {
                  return {
                    is(_col3: string, _nullVal: null) {
                      return {
                        select(_cols: string) {
                          return {
                            async maybeSingle() {
                              const idx = rows.findIndex(
                                (entry) => entry.id === id && entry.updated_at === updatedAt && entry.deleted_at === null,
                              );
                              if (idx < 0) return { data: null, error: null };
                              const [deleted] = rows.splice(idx, 1);
                              return {
                                data: { id: deleted.id, image_url: deleted.image_url, images: deleted.images },
                                error: null,
                              };
                            },
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  return { db, rows, storageFiles, uploadedFiles, removedBatches, queryLog, controls };
}

function productInput(code: string) {
  return {
    code,
    name: `Sản phẩm ${code}`,
    category: "thu-y" as const,
    animal: null,
    stage: null,
    group_name: null,
    summary: null,
    details: null,
  };
}

function existingProduct(row: FakeRow): Product {
  return {
    ...productInput(row.code),
    id: row.id,
    slug: row.code.toLowerCase(),
    image_url: row.image_url,
    images: row.images,
    status: row.status,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("OG_LOCAL_DEMO", "0");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseOrigin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-test-key");
});

afterEach(() => {
  mockState.db = null;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Targeted Supabase reference checks and safe rollback in saveProduct/deleteProduct", () => {
  it("queries only candidate URLs in image_url and images JSONB instead of scanning the catalog", async () => {
    const uniqueOld = "11111111-1111-4111-8111-111111111111.webp";
    const sharedDraft = "22222222-2222-4222-8222-222222222222.png";
    const sharedHidden = "33333333-3333-4333-8333-333333333333.jpg";
    const targetRow: FakeRow = {
      id: "00000000-0000-4000-8000-000000000001",
      code: "SP1",
      status: "published",
      deleted_at: null,
      updated_at: "2026-12-27T01:00:00.000Z",
      image_url: managedUrl(uniqueOld),
      images: [
        { url: managedUrl(uniqueOld), view: "photo" },
        { url: managedUrl(sharedDraft), view: "photo" },
        { url: managedUrl(sharedHidden), view: "photo" },
      ],
    };
    const fake = createFakeSupabase(
      [
        targetRow,
        {
          id: "00000000-0000-4000-8000-000000000002",
          code: "SP-DRAFT",
          status: "draft",
          deleted_at: null,
          updated_at: "2026-12-27T01:00:00.000Z",
          image_url: null,
          images: [{ url: managedUrl(sharedDraft), view: "photo" }],
        },
        {
          id: "00000000-0000-4000-8000-000000000003",
          code: "SP-HIDDEN",
          status: "hidden",
          deleted_at: null,
          updated_at: "2026-12-27T01:00:00.000Z",
          image_url: managedUrl(sharedHidden),
          images: [],
        },
      ],
      [uniqueOld, sharedDraft, sharedHidden],
    );
    mockState.db = fake.db;

    await saveProduct(productInput("SP1"), "published", existingProduct(targetRow), []);

    expect(fake.removedBatches).toEqual([[uniqueOld]]);
    expect(fake.storageFiles.has(uniqueOld)).toBe(false);
    expect(fake.storageFiles.has(sharedDraft)).toBe(true);
    expect(fake.storageFiles.has(sharedHidden)).toBe(true);
    expect(fake.queryLog).toEqual(
      expect.arrayContaining([
        { kind: "eq", column: "image_url", value: managedUrl(uniqueOld) },
        { kind: "contains", column: "images", value: JSON.stringify([{ url: managedUrl(uniqueOld) }]) },
        { kind: "eq", column: "image_url", value: managedUrl(sharedHidden) },
        { kind: "contains", column: "images", value: JSON.stringify([{ url: managedUrl(sharedDraft) }]) },
      ]),
    );
    // Once image_url matched sharedHidden, it did not need an extra images JSONB check for sharedHidden.
    expect(fake.queryLog).not.toContainEqual({
      kind: "contains",
      column: "images",
      value: JSON.stringify([{ url: managedUrl(sharedHidden) }]),
    });

    const unusedChecker = {
      hasCoverReference: vi.fn(async () => false),
      hasGalleryReference: vi.fn(async () => false),
    };
    const directRefs = await findReferencedManagedFilesByUrl(
      [sharedDraft, sharedHidden],
      { mode: "supabase", supabaseOrigin: null },
      unusedChecker,
    );
    expect([...directRefs].sort()).toEqual([sharedDraft, sharedHidden].sort());
    expect(unusedChecker.hasCoverReference).not.toHaveBeenCalled();
    expect(unusedChecker.hasGalleryReference).not.toHaveBeenCalled();
  });

  it("does NOT delete newly uploaded files on rollback when the DB actually committed before a response error", async () => {
    const oldFile = "44444444-4444-4444-8444-444444444444.webp";
    const row: FakeRow = {
      id: "00000000-0000-4000-8000-000000000010",
      code: "SPCOMMIT",
      status: "draft",
      deleted_at: null,
      updated_at: "2026-12-27T01:00:00.000Z",
      image_url: managedUrl(oldFile),
      images: [{ url: managedUrl(oldFile), view: "photo" }],
    };
    const fake = createFakeSupabase([row], [oldFile]);
    fake.controls.writeMode = "commit_then_network_error";
    mockState.db = fake.db;

    await expect(
      saveProduct(productInput("SPCOMMIT"), "draft", existingProduct(row), [
        { previous: null, view: "photo", file: new File([tinyPng], "new.png", { type: "image/png" }) },
      ]),
    ).rejects.toThrow("socket closed after commit");

    expect(fake.uploadedFiles).toHaveLength(1);
    const newlyUploaded = fake.uploadedFiles[0];
    // DB committed the update -> rollback verified DB references -> kept newly committed file AND kept old file.
    expect(fake.removedBatches).toEqual([]);
    expect(fake.storageFiles.has(newlyUploaded)).toBe(true);
    expect(fake.storageFiles.has(oldFile)).toBe(true);

    // Same guarantee for INSERT that committed before network drop.
    await expect(
      saveProduct(productInput("SPNEWCOMMIT"), "draft", null, [
        { previous: null, view: "photo", file: new File([tinyPng], "insert.png", { type: "image/png" }) },
      ]),
    ).rejects.toThrow("network dropped after commit");

    expect(fake.uploadedFiles).toHaveLength(2);
    expect(fake.removedBatches).toEqual([]);
    expect(fake.storageFiles.has(fake.uploadedFiles[1])).toBe(true);
  });

  it("keeps newly uploaded and old files and logs an error when rollback cannot verify DB references due to connection error", async () => {
    const oldFile = "55555555-5555-4555-8555-555555555555.webp";
    const row: FakeRow = {
      id: "00000000-0000-4000-8000-000000000020",
      code: "SPNETERR",
      status: "draft",
      deleted_at: null,
      updated_at: "2026-12-27T01:00:00.000Z",
      image_url: managedUrl(oldFile),
      images: [{ url: managedUrl(oldFile), view: "photo" }],
    };
    const fake = createFakeSupabase([row], [oldFile]);
    fake.controls.writeMode = "network_error_without_commit";
    fake.controls.verifyError = new Error("ECONNRESET");
    mockState.db = fake.db;

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      saveProduct(productInput("SPNETERR"), "draft", existingProduct(row), [
        { previous: null, view: "photo", file: new File([tinyPng], "new.png", { type: "image/png" }) },
      ]),
    ).rejects.toThrow("connection reset");

    expect(fake.uploadedFiles).toHaveLength(1);
    expect(fake.removedBatches).toEqual([]);
    expect(fake.storageFiles.has(fake.uploadedFiles[0])).toBe(true);
    expect(fake.storageFiles.has(oldFile)).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("[product-image-cleanup]"), expect.any(Error));
  });

  it("rolls back only unreferenced newly uploaded files on overwrite conflict while preserving old images", async () => {
    const oldFile = "66666666-6666-4666-8666-666666666666.webp";
    const row: FakeRow = {
      id: "00000000-0000-4000-8000-000000000030",
      code: "SPCONFLICT",
      status: "published",
      deleted_at: null,
      updated_at: "2026-12-27T01:00:00.000Z",
      image_url: managedUrl(oldFile),
      images: [{ url: managedUrl(oldFile), view: "photo" }],
    };
    const fake = createFakeSupabase([row], [oldFile]);
    fake.controls.writeMode = "conflict";
    mockState.db = fake.db;

    await expect(
      saveProduct(productInput("SPCONFLICT"), "published", existingProduct(row), [
        { previous: null, view: "photo", file: new File([tinyPng], "conflict.png", { type: "image/png" }) },
      ]),
    ).rejects.toThrow("Ảnh hoặc thông tin đã thay đổi");

    expect(fake.uploadedFiles).toHaveLength(1);
    const rolledBack = fake.uploadedFiles[0];
    expect(fake.removedBatches).toEqual([[rolledBack]]);
    expect(fake.storageFiles.has(rolledBack)).toBe(false);
    expect(fake.storageFiles.has(oldFile)).toBe(true);
  });

  it("removes only unreferenced managed files on deleteProduct and logs post-commit storage errors without failing delete", async () => {
    const uniqueFile = "77777777-7777-4777-8777-777777777777.webp";
    const sharedFile = "88888888-8888-4888-8888-888888888888.png";
    const row: FakeRow = {
      id: "00000000-0000-4000-8000-000000000040",
      code: "SPDEL",
      status: "draft",
      deleted_at: null,
      updated_at: "2026-12-27T01:00:00.000Z",
      image_url: managedUrl(uniqueFile),
      images: [
        { url: managedUrl(uniqueFile), view: "photo" },
        { url: managedUrl(sharedFile), view: "photo" },
        { url: "/assets/packaging/1101s.webp", view: "front" },
      ],
    };
    const fake = createFakeSupabase(
      [
        row,
        {
          id: "00000000-0000-4000-8000-000000000041",
          code: "SPKEEP",
          status: "hidden",
          deleted_at: null,
          updated_at: "2026-12-27T01:00:00.000Z",
          image_url: null,
          images: [{ url: managedUrl(sharedFile), view: "photo" }],
        },
      ],
      [uniqueFile, sharedFile],
    );
    fake.controls.removeError = new Error("storage temporary failure");
    mockState.db = fake.db;

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const deleted = await deleteProduct(row.id, row.updated_at);
    expect(deleted).toBe(true);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("[product-image-cleanup]"), expect.any(Error));
    expect(fake.storageFiles.has(sharedFile)).toBe(true);
  });
});
