export const productImageBucket = "product-images";

const managedFilenamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;
const supabasePublicPrefix = `/storage/v1/object/public/${productImageBucket}/`;
const demoPublicPrefix = "/anh-san-pham/";

export type ProductImageCleanupTarget =
  | { mode: "demo" }
  | { mode: "supabase"; supabaseOrigin: string | null };

export type ProductImageRefRow = {
  image_url?: string | null;
  images?: unknown;
};

export type ManagedImageUrlRefChecker = {
  hasCoverReference: (url: string) => Promise<boolean>;
  hasGalleryReference: (url: string) => Promise<boolean>;
};

export function originFromUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function managedProductImageUrl(
  filename: string,
  target: ProductImageCleanupTarget,
): string | null {
  if (!managedFilenamePattern.test(filename)) return null;
  if (target.mode === "demo") return `${demoPublicPrefix}${filename}`;
  if (!target.supabaseOrigin) return null;
  return `${target.supabaseOrigin}${supabasePublicPrefix}${filename}`;
}

export function managedProductImageFile(
  url: string | null | undefined,
  target: ProductImageCleanupTarget,
): string | null {
  if (typeof url !== "string" || !url) return null;
  if (target.mode === "demo") {
    if (!url.startsWith(demoPublicPrefix)) return null;
    const filename = url.slice(demoPublicPrefix.length);
    return managedFilenamePattern.test(filename) ? filename : null;
  }
  if (!target.supabaseOrigin) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.origin !== target.supabaseOrigin ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    !parsed.pathname.startsWith(supabasePublicPrefix)
  ) {
    return null;
  }
  const filename = parsed.pathname.slice(supabasePublicPrefix.length);
  return managedFilenamePattern.test(filename) ? filename : null;
}

export function collectProductImageUrls(row: ProductImageRefRow | null | undefined): string[] {
  if (!row) return [];
  const urls: string[] = [];
  if (typeof row.image_url === "string" && row.image_url) urls.push(row.image_url);
  if (Array.isArray(row.images)) {
    for (const entry of row.images) {
      if (entry && typeof entry === "object" && typeof (entry as { url?: unknown }).url === "string") {
        const url = (entry as { url: string }).url;
        if (url) urls.push(url);
      }
    }
  }
  return urls;
}

export function managedProductImageFiles(
  row: ProductImageRefRow | null | undefined,
  target: ProductImageCleanupTarget,
): string[] {
  const files = new Set<string>();
  for (const url of collectProductImageUrls(row)) {
    const file = managedProductImageFile(url, target);
    if (file) files.add(file);
  }
  return [...files];
}

export function unusedManagedProductImageFiles(
  previous: ProductImageRefRow | null | undefined,
  next: ProductImageRefRow | null | undefined,
  target: ProductImageCleanupTarget,
): string[] {
  const kept = new Set(managedProductImageFiles(next, target));
  return managedProductImageFiles(previous, target).filter((file) => !kept.has(file));
}

export async function findReferencedManagedFilesByUrl(
  files: readonly string[],
  target: ProductImageCleanupTarget,
  checker: ManagedImageUrlRefChecker,
): Promise<Set<string>> {
  const uniqueFiles = [...new Set(files)];
  const referenced = new Set<string>();
  if (!uniqueFiles.length) return referenced;
  if (target.mode === "supabase" && !target.supabaseOrigin) {
    // Fail safe when origin cannot be confirmed: never delete unverified files.
    return new Set(uniqueFiles);
  }

  await Promise.all(
    uniqueFiles.map(async (file) => {
      const url = managedProductImageUrl(file, target);
      if (!url) {
        referenced.add(file);
        return;
      }
      if (await checker.hasCoverReference(url)) {
        referenced.add(file);
        return;
      }
      if (await checker.hasGalleryReference(url)) {
        referenced.add(file);
      }
    }),
  );

  return referenced;
}

export async function cleanupOrphanedProductImageFiles({
  candidates,
  findReferencedFiles,
  removeFiles,
  logError = (message, error) => console.error(message, error),
}: {
  candidates: readonly string[];
  findReferencedFiles: (files: readonly string[]) => Promise<ReadonlySet<string>>;
  removeFiles: (files: string[]) => Promise<void>;
  logError?: (message: string, error: unknown) => void;
}): Promise<{ removed: string[]; skipped: string[]; failed: boolean }> {
  const uniqueCandidates = [...new Set(candidates)];
  if (!uniqueCandidates.length) return { removed: [], skipped: [], failed: false };
  let referenced: ReadonlySet<string>;
  try {
    referenced = await findReferencedFiles(uniqueCandidates);
  } catch (error) {
    logError(
      "[product-image-cleanup] Could not verify product image references; keeping candidate files.",
      error,
    );
    return { removed: [], skipped: uniqueCandidates, failed: true };
  }
  const removable = uniqueCandidates.filter((file) => !referenced.has(file));
  const skipped = uniqueCandidates.filter((file) => referenced.has(file));
  if (!removable.length) return { removed: [], skipped, failed: false };
  try {
    await removeFiles(removable);
    return { removed: removable, skipped, failed: false };
  } catch (error) {
    logError(
      `[product-image-cleanup] Could not remove ${removable.length} unused product image file(s).`,
      error,
    );
    return { removed: [], skipped, failed: true };
  }
}
