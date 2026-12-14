import type { Category } from "./catalog";

export type ProductDetailFields = {
  overview: string;
  nutrition: string;
  ingredients: string;
  usage: string;
  storage: string;
  extra: string;
};

export type ProductDetailBlock = {
  key: "nutrition" | "ingredients" | "usage" | "storage";
  title: string;
  text: string;
};

export type ParsedProductDetails = {
  fields: ProductDetailFields;
  lead: string[];
  blocks: ProductDetailBlock[];
  extra: string[];
};

const emptyFields: ProductDetailFields = {
  overview: "",
  nutrition: "",
  ingredients: "",
  usage: "",
  storage: "",
  extra: "",
};

type Matcher = {
  key: ProductDetailBlock["key"];
  defaultTitle: string;
  explicitPrefix: RegExp;
  legacyPrefix?: RegExp;
  keepLegacyPrefix?: boolean;
};

const matchers: Matcher[] = [
  {
    key: "nutrition",
    defaultTitle: "Chỉ tiêu dinh dưỡng",
    explicitPrefix: /^(?:Chỉ tiêu dinh dưỡng|Chỉ tiêu trên nhãn|Thông số kỹ thuật|Quy cách\s*\/\s*Hàm lượng)\s*[:.]\s*/i,
    legacyPrefix: /^Theo nhãn bao bì,\s*(?=độ ẩm|protein|năng lượng)/i,
    keepLegacyPrefix: true,
  },
  {
    key: "ingredients",
    defaultTitle: "Nguyên liệu chính",
    explicitPrefix: /^(?:Nguyên liệu chính|Cấu tạo\s*\/\s*Thành phần|Thành phần)\s*[:.]\s*/i,
    legacyPrefix: /^(?:Nhãn liệt kê|Nguyên liệu gồm)\s+/i,
    keepLegacyPrefix: false,
  },
  {
    key: "usage",
    defaultTitle: "Hướng dẫn sử dụng",
    explicitPrefix: /^(?:Hướng dẫn sử dụng|Liều dùng\s*&\s*Cách dùng|Cách dùng)\s*[:.]\s*/i,
    legacyPrefix: /^Cho ăn\s+/i,
    keepLegacyPrefix: true,
  },
  {
    key: "storage",
    defaultTitle: "Bảo quản",
    explicitPrefix: /^(?:Bảo quản\s*\/\s*Vận hành|Bảo quản)\s*[:.]\s*/i,
    legacyPrefix: /^Bảo quản\s+/i,
    keepLegacyPrefix: true,
  },
];

function capitalizeFirst(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return "";
  return trimmed.charAt(0).toLocaleUpperCase("vi-VN") + trimmed.slice(1);
}

export function productDetailLabels(category: Category = "thuc-an") {
  if (category === "cong-nghe") {
    return {
      nutrition: "Thông số kỹ thuật",
      ingredients: "Cấu tạo / Thành phần",
      usage: "Hướng dẫn sử dụng",
      storage: "Bảo quản / Vận hành",
    };
  }
  if (category === "thu-y") {
    return {
      nutrition: "Quy cách / Hàm lượng",
      ingredients: "Thành phần",
      usage: "Liều dùng & Cách dùng",
      storage: "Bảo quản",
    };
  }
  return {
    nutrition: "Chỉ tiêu dinh dưỡng",
    ingredients: "Nguyên liệu chính",
    usage: "Hướng dẫn sử dụng",
    storage: "Bảo quản",
  };
}

function detailHeadings(category: Category) {
  return { overview: "Giới thiệu chung", ...productDetailLabels(category), extra: "Thông tin bổ sung" };
}

const detailKeys = Object.keys(emptyFields) as (keyof ProductDetailFields)[];
const keysByHeading = new Map<string, keyof ProductDetailFields>();
for (const category of ["thuc-an", "thu-y", "cong-nghe"] as const) {
  const headings = detailHeadings(category);
  for (const key of detailKeys) keysByHeading.set(headings[key], key);
}

function parseStructuredDetails(raw: string, category: Category): ParsedProductDetails | null {
  const normalized = raw.replace(/\r\n?/g, "\n").trim();
  if (!normalized.startsWith("## ")) return null;

  const fields = { ...emptyFields };
  const titles = productDetailLabels(category);
  const blocks: ProductDetailBlock[] = [];
  for (const section of normalized.split(/^## /m).slice(1)) {
    const endOfHeading = section.indexOf("\n");
    const key = keysByHeading.get(section.slice(0, endOfHeading));
    if (!key || fields[key] || !section.startsWith("  ", endOfHeading + 1)) return null;
    const text = section.slice(endOfHeading + 1).replace(/^  /gm, "").trimEnd();
    fields[key] = text;
    if (key !== "overview" && key !== "extra") blocks.push({ key, title: titles[key], text });
  }
  return { fields, lead: fields.overview ? [fields.overview] : [], blocks, extra: fields.extra ? [fields.extra] : [] };
}

function splitRawSegments(raw: string): string[] {
  const normalized = raw.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return [];
  const paragraphs = normalized.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  // Also split single-newline blocks when individual lines start with an explicit label (common in Excel imports).
  const result: string[] = [];
  for (const para of paragraphs) {
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length <= 1) {
      result.push(para);
      continue;
    }
    let buffer: string[] = [];
    for (const line of lines) {
      const startsSection = matchers.some((m) => m.explicitPrefix.test(line));
      if (startsSection && buffer.length) {
        result.push(buffer.join("\n"));
        buffer = [line];
      } else {
        buffer.push(line);
      }
    }
    if (buffer.length) result.push(buffer.join("\n"));
  }
  return result;
}

export function parseProductDetails(raw: string | null | undefined, category: Category = "thuc-an"): ParsedProductDetails {
  const fields: ProductDetailFields = { ...emptyFields };
  const labels = productDetailLabels(category);
  if (!raw?.trim()) return { fields, lead: [], blocks: [], extra: [] };
  const structured = parseStructuredDetails(raw, category);
  if (structured) return structured;

  const leadParts: string[] = [];
  const extraParts: string[] = [];
  const seenKeys = new Set<ProductDetailBlock["key"]>();
  const blocks: ProductDetailBlock[] = [];

  for (const segment of splitRawSegments(raw)) {
    let matched: { key: ProductDetailBlock["key"]; title: string; text: string } | null = null;
    for (const matcher of matchers) {
      if (seenKeys.has(matcher.key)) continue;
      if (matcher.explicitPrefix.test(segment)) {
        const prefixMatch = segment.match(matcher.explicitPrefix)?.[0] ?? "";
        const customTitle = /^Thông số kỹ thuật/i.test(prefixMatch)
          ? "Thông số kỹ thuật"
          : /^Thành phần/i.test(prefixMatch)
            ? "Thành phần"
            : labels[matcher.key];
        const cleaned = capitalizeFirst(segment.replace(matcher.explicitPrefix, ""));
        if (cleaned) matched = { key: matcher.key, title: customTitle, text: cleaned };
        break;
      }
      if (matcher.legacyPrefix?.test(segment)) {
        const cleaned = matcher.keepLegacyPrefix
          ? segment.trim()
          : capitalizeFirst(segment.replace(matcher.legacyPrefix, ""));
        if (cleaned) matched = { key: matcher.key, title: labels[matcher.key], text: cleaned };
        break;
      }
    }

    if (matched) {
      seenKeys.add(matched.key);
      fields[matched.key] = matched.text;
      blocks.push(matched);
    } else if (blocks.length === 0) {
      leadParts.push(segment);
    } else {
      extraParts.push(segment);
    }
  }

  fields.overview = leadParts.join("\n\n");
  fields.extra = extraParts.join("\n\n");
  return { fields, lead: leadParts, blocks, extra: extraParts };
}

export function parseIngredientList(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  const sentences = raw
    .replace(/\r\n?/g, "\n")
    .split(/\n+|(?<=\.)\s+/)
    .map((segment) =>
      segment
        .trim()
        .replace(/^[-•*–—]\s*/, "")
        .replace(/^(?:Nhãn cũng ghi|Nhãn liệt kê|Nguyên liệu gồm|Thành phần gồm)\s+/i, "")
        .replace(/\.+$/, "")
        .trim()
    )
    .filter(Boolean);

  const items: string[] = [];
  const seen = new Set<string>();
  for (const sentence of sentences) {
    const parts = sentence.split(/\s*[,;]\s*|\s+và\s+/i);
    for (const part of parts) {
      const cleaned = capitalizeFirst(part.replace(/^[-•*–—]\s*/, "").replace(/\.+$/, ""));
      if (!cleaned) continue;
      const key = cleaned.toLocaleLowerCase("vi-VN");
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(cleaned);
    }
  }
  return items;
}

export function formatProductDetails(fields: ProductDetailFields, category: Category = "thuc-an"): string {
  const labels = detailHeadings(category);
  const parts: string[] = [];
  for (const key of detailKeys) {
    const text = fields[key].replace(/\r\n?/g, "\n").trim();
    // Indented lines belong to the field even if they contain another heading.
    if (text) parts.push(`## ${labels[key]}\n${text.replace(/^/gm, "  ")}`);
  }
  return parts.join("\n\n");
}
