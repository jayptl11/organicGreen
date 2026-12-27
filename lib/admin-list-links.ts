import { productCodePattern, productStatuses, type ProductStatus } from "./catalog";

export function adminDetailHref(path: string, listHref: string) {
  return listHref.includes("?") ? path + (path.includes("?") ? "&" : "?") + new URLSearchParams({ ve: listHref }) : path;
}

export function adminListReturn(value: string, listPath: string) {
  if (value.length > 1200 || !value.startsWith(listPath + "?") || /[\r\n\\]/.test(value)) return listPath;
  const url = new URL(value, "https://organicgreen.invalid");
  return url.pathname === listPath ? listPath + url.search : listPath;
}

export function productSaveReturnUrl(listHref: string, status: ProductStatus, code: string) {
  const list = adminListReturn(listHref, "/quan-tri/san-pham");
  const query = new URL(list, "https://organicgreen.invalid").searchParams;
  query.delete("thao-tac");
  query.delete("da-luu");
  query.delete("trang-thai-luu");
  query.delete("ma-luu");
  query.set("da-luu", "1");
  query.set("trang-thai-luu", status);
  if (code) query.set("ma-luu", code);
  return `/quan-tri/san-pham?${query}`;
}

export type ProductSaveNotice = {
  message: string;
  hiddenReason: string | null;
  findHref: string | null;
  findLabel: string | null;
};

export function productSaveNotice(input: {
  saved: string;
  savedStatus?: string;
  savedCode?: string;
  visibleCodes: readonly string[];
  hasFilters: boolean;
}): ProductSaveNotice | null {
  if (!input.saved) return null;
  const status = input.savedStatus && Object.hasOwn(productStatuses, input.savedStatus)
    ? (input.savedStatus as ProductStatus)
    : null;
  const normalizedCode = (input.savedCode ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  const code = productCodePattern.test(normalizedCode) ? normalizedCode : "";

  let message: string;
  if (status === "draft") {
    message = code
      ? `Đã lưu nháp sản phẩm ${code} (chưa hiển thị trên website).`
      : "Đã lưu sản phẩm ở trạng thái Nháp (chưa hiển thị trên website).";
  } else if (status === "published") {
    message = code
      ? `Đã lưu và công khai sản phẩm ${code} lên website.`
      : "Đã lưu và công khai sản phẩm lên website.";
  } else if (status === "hidden") {
    message = code
      ? `Đã lưu sản phẩm ${code} ở trạng thái Ẩn.`
      : "Đã lưu sản phẩm ở trạng thái Ẩn.";
  } else {
    message = code ? `Đã lưu sản phẩm ${code}.` : "Đã lưu sản phẩm.";
  }

  const isVisible = !code || input.visibleCodes.some((item) => item.trim().replace(/\s+/g, " ").toUpperCase() === code);
  if (isVisible) {
    return { message, hiddenReason: null, findHref: null, findLabel: null };
  }

  return {
    message,
    hiddenReason: input.hasFilters
      ? "Bộ lọc hiện tại đang ẩn sản phẩm này."
      : "Sản phẩm đang nằm ở trang khác trong danh sách.",
    findHref: `/quan-tri/san-pham?${new URLSearchParams({ q: code })}`,
    findLabel: `Tìm mã ${code} →`,
  };
}
