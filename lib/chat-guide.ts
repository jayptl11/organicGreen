export type FAQ = { question: string; answer: string; aliases: string; category?: string; enabled: boolean };
export const defaultGuide = {
  name: "Trợ lý Organic Green",
  greeting: "Bạn đang nuôi con gì hoặc quan tâm mã sản phẩm nào?",
  voice: "Mình – bạn",
  tone: "Thân thiện",
  length: "1–3 câu",
  invite: "Khi có nhu cầu",
  invitation: "Bạn có thể bấm Để lại thông tin để đội tư vấn gọi lại.",
  instructions: "",
  items: [] as FAQ[],
};
export type ChatGuide = typeof defaultGuide;
export const guideChoices = {
  voice: ["Mình – bạn", "Em – anh/chị", "Tôi – bạn"],
  tone: ["Thân thiện", "Chuyên nghiệp", "Gần gũi"],
  length: ["1–3 câu", "1–2 câu", "3–5 câu"],
  invite: ["Khi có nhu cầu", "Chỉ khi khách yêu cầu", "Sau khi chọn được sản phẩm"],
};
export const keyOf = (s: string) =>
  s
    .normalize("NFC")
    .replace(/gia\s+cầm/giu, "giacầm")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9+]+/g, " ")
    .trim();
const questions = (item: FAQ) => [item.question, ...item.aliases.split("\n").filter(Boolean)];

export function validateGuide(value: ChatGuide) {
  const limits = { name: 60, greeting: 240, invitation: 240, instructions: 1000 };
  for (const [key, limit] of Object.entries(limits)) {
    const field = value?.[key as keyof typeof limits];
    if (typeof field !== "string" || field.length > limit || (key !== "instructions" && !field.trim()))
      return "Kiểm tra tên, lời chào và lời mời tư vấn.";
  }
  for (const key of Object.keys(guideChoices) as (keyof typeof guideChoices)[]) {
    if (!guideChoices[key].includes(value[key])) return "Chọn lại cách trò chuyện.";
  }
  if (!Array.isArray(value.items) || value.items.length > 500) return "Kho hỏi đáp chứa tối đa 500 mẫu.";
  const seen = new Map<string, number>();
  for (const [i, item] of value.items.entries()) {
    if (
      !item ||
      typeof item.question !== "string" ||
      !item.question.trim() ||
      item.question.length > 500 ||
      typeof item.answer !== "string" ||
      !item.answer.trim() ||
      item.answer.length > 1200 ||
      typeof item.aliases !== "string" ||
      item.aliases.length > 1000 ||
      (item.category !== undefined && (typeof item.category !== "string" || item.category.length > 60)) ||
      typeof item.enabled !== "boolean"
    ) {
      return "Mẫu " + (i + 1) + " cần câu hỏi tối đa 500 ký tự, trả lời tối đa 1.200 và cách hỏi khác tối đa 1.000.";
    }
    for (const q of questions(item)) {
      const k = keyOf(q);
      if (!k) return "Câu hỏi ở mẫu " + (i + 1) + " chưa hợp lệ.";
      if (seen.has(k)) return "Câu hỏi ở mẫu " + (i + 1) + " trùng với mẫu " + seen.get(k) + ".";
      seen.set(k, i + 1);
    }
  }
}

function tokens(k: string) {
  return [
    ...new Set(
      k
        .replace(/\b(bn|bao nhieu|nhieu tien|bao gia|xin gia|gia ban|gia tien)\b/g, "gia")
        .replace(/\b(ship|van chuyen|giao hang)\b/g, "giao")
        .replace(/\bgiao (?:ve )?tan (?:nha|noi)(?: duoc)?\b/g, "giao tan noi")
        .replace(/\blon\b/g, "heo")
        .replace(/\b(sdt|so dt|so dien thoai)\b/g, "hotline")
        .replace(/\b(dki|dk|dang ky)\b/g, "dangky")
        .replace(/\bthuc an\b/g, "cam")
        .replace(/\b(k|ko)\b/g, "khong")
        .split(" ")
        .filter(
          (t) =>
            ![
              "toi",
              "ban",
              "xin",
              "minh",
              "ben",
              "cho",
              "em",
              "anh",
              "chi",
              "a",
              "voi",
              "nhe",
              "shop",
              "la",
              "co",
              "vay",
              "tien",
              "giup",
            ].includes(t),
        ),
    ),
  ];
}

function closeToken(a: string, b: string) {
  if (/\d/.test(a + b) || Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  return a.length === b.length
    ? a.slice(i + 1) === b.slice(i + 1)
    : a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : a.slice(i) === b.slice(i + 1);
}

export function findFAQ(items: FAQ[], input: string, code?: string) {
  const key = keyOf(input);
  if (key === "gia cam" && !/[áầ]/iu.test(input)) return;
  const candidates = new Set<FAQ>();
  const words = tokens(key);
  for (const item of items) {
    if (!item.enabled) continue;
    for (const q of questions(item)) {
      const other = keyOf(q);
      if (key === other && !(code && words.includes("gia") && !words.some((w) => /\d/.test(w)))) return item;
      if (key.includes("giacam") !== other.includes("giacam")) continue;
      const target = tokens(other);
      if (!words.length || !target.length) continue;
      if (code && words.includes("gia") && !words.some((w) => /\d/.test(w)) && target.includes(keyOf(code))) {
        if (words.every((w) => target.includes(w)) && target.every((w) => words.includes(w) || w === keyOf(code)))
          return item;
      }
      if (
        words.includes("gia") &&
        target.includes("gia") &&
        [...words, ...target].every((t) => ["cam", "gia"].includes(t))
      )
        candidates.add(item);
      if (words.length !== target.length) continue;
      const extra = words.filter((w) => !target.includes(w));
      const missing = target.filter((w) => !words.includes(w));
      if (
        !extra.length ||
        (extra.length === 1 && missing.length === 1 && words.length >= 2 && closeToken(extra[0], missing[0]))
      )
        candidates.add(item);
    }
  }
  if (candidates.size === 1) return [...candidates][0];
}

export function contactPreference(input: string) {
  const k = keyOf(input);
  if (
    /\b(dung goi|khong goi|(?:khong|ko|k|chua) (?:muon |can )?(?:goi|lien he|de lai|cho so|gui form|tu van|cung cap)|chi (?:xem|tham khao|tim hieu)|da (?:gui|dien) (?:form|thong tin))\b/.test(
      k,
    ) ||
    /^(?:thoi|khong can|chua can|ko can|k can)(?: a| nhe)?$/.test(k)
  )
    return "declined";
  if (/\b(goi lai|lien he lai|gui form|xin form|muon de lai|can tu van)\b/.test(k)) return "requested";
}

export const faqGroups = ["Sản phẩm", "Báo giá", "Đại lý", "Vận chuyển", "Công ty", "Khác"];

export function mergeFAQ(saved: FAQ[], incoming: FAQ[], replace: boolean) {
  const merged = saved.slice();
  const index = new Map<string, number>();
  function register(item: FAQ, i: number) {
    for (const q of questions(item)) index.set(keyOf(q), i);
  }
  saved.forEach(register);
  let skipped = 0,
    updated = 0;
  for (const item of incoming) {
    const clashes = new Set(
      questions(item)
        .map((q) => index.get(keyOf(q)))
        .filter((i) => i !== undefined),
    );
    if (!clashes.size) {
      register(item, merged.length);
      merged.push(item);
    } else {
      const i = index.get(keyOf(item.question));
      if (!replace || clashes.size !== 1 || i === undefined || keyOf(merged[i].question) !== keyOf(item.question)) {
        skipped++;
        continue;
      }
      for (const q of questions(merged[i])) index.delete(keyOf(q));
      merged[i] = { ...item, category: item.category || merged[i].category, enabled: merged[i].enabled };
      register(merged[i], i);
      updated++;
    }
  }
  return { items: merged, added: merged.length - saved.length, updated, skipped };
}
