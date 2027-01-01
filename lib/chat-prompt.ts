import type { ChatConsultationProduct } from "./ai-config";

export type PageHelp = {
  question: string;
  label: string;
  kind: "choose" | "product" | "animal" | "contact" | "community" | "install";
  animal?: string;
  topic?: string;
};
const livestock: Record<string, string> = { heo: "lợn", ga: "gà", "ngan-vit": "vịt", "trau-bo": "bò" };

export function pageHelp(
  path: string,
  category?: string | null,
  animal?: string | null,
  product?: ChatConsultationProduct,
): PageHelp | undefined {
  if (path === "/")
    return { kind: "choose", question: "Anh/chị nuôi con gì? Mình giúp chọn cám nhé.", label: "Chọn vật nuôi" };
  if (path.startsWith("/san-pham/")) {
    if (!product || path !== "/san-pham/" + product.slug) return;
    return {
      kind: "product",
      question: "Anh/chị cần thông tin hay báo giá cho " + product.code + "?",
      label: "Hỏi về " + product.code,
    };
  }
  if (path === "/san-pham") {
    if (category === "thu-y" || category === "cong-nghe") {
      const topic = category === "thu-y" ? "thuốc thú y" : "công nghệ chăn nuôi";
      return {
        kind: "contact",
        topic: "Tư vấn " + topic,
        question: "Anh/chị muốn gặp đội tư vấn về " + topic + "?",
        label: "Chọn cách liên hệ",
      };
    }
    const name = animal && Object.hasOwn(livestock, animal) ? livestock[animal] : undefined;
    return name
      ? {
          kind: "animal",
          animal: name,
          question: "Đàn " + name + " bao nhiêu ngày tuổi rồi? Mình giúp chọn cám nhé.",
          label: "Tìm cám cho " + name,
        }
      : {
          kind: "choose",
          question: "Chưa biết chọn bao nào? Mình giúp lọc theo vật nuôi nhé.",
          label: "Chọn vật nuôi",
        };
  }
  if (path === "/gioi-thieu")
    return {
      kind: "contact",
      topic: "Hợp tác với Nam Thành",
      question: "Anh/chị muốn trao đổi về việc làm đại lý Nam Thành?",
      label: "Tư vấn hợp tác",
    };
  if (path === "/lien-he")
    return {
      kind: "contact",
      question: "Anh/chị muốn đội tư vấn gọi lại hay nhắn qua Zalo?",
      label: "Chọn cách liên hệ",
    };
  if (path === "/tai-ve")
    return {
      kind: "install",
      question: "Anh/chị cần hướng dẫn cài trên iPhone hay Android?",
      label: "Xem cách cài",
    };
  if (path === "/cong-dong" || path.startsWith("/cong-dong/bai-viet/"))
    return {
      kind: "community",
      question: "Anh/chị muốn trao đổi về đàn nuôi hay cần hỗ trợ tham gia Cộng đồng?",
      label: "Xem hỗ trợ",
    };
  if (path === "/kien-thuc" || path.startsWith("/kien-thuc/")) {
    if (category === "tuyen-dung")
      return {
        kind: "contact",
        topic: "Thông tin tuyển dụng",
        question: "Anh/chị muốn hỏi về vị trí đang tuyển tại Nam Thành?",
        label: "Liên hệ công ty",
      };
    if (category === "thong-tin-thi-truong")
      return {
        kind: "contact",
        topic: "Báo giá thức ăn chăn nuôi",
        question: "Anh/chị cần báo giá thức ăn chăn nuôi tại khu vực của mình?",
        label: "Hỏi báo giá",
      };
    return {
      kind: "choose",
      question: "Mình có thể giúp anh chị chọn cám theo tuổi hoặc cân nặng của đàn.",
      label: "Chọn vật nuôi",
    };
  }
}

// Invitations are display metadata, never an extra user or assistant turn.
const invitations = [
  ...["/", "/gioi-thieu", "/lien-he", "/tai-ve", "/cong-dong", "/kien-thuc", "/san-pham"].map((path) =>
    pageHelp(path),
  ),
  ...Object.keys(livestock).map((animal) => pageHelp("/san-pham", "thuc-an", animal)),
  ...["thu-y", "cong-nghe"].map((category) => pageHelp("/san-pham", category)),
  ...["tuyen-dung", "thong-tin-thi-truong"].map((category) => pageHelp("/kien-thuc", category)),
];

export function knownInvitation(text: unknown) {
  if (typeof text !== "string" || text.length > 200) return;
  const match = invitations.find((item) => item?.question === text);
  if (match) return match;
  const code = text.match(/^Anh\/chị cần thông tin hay báo giá cho ([A-Z0-9][A-Z0-9 +_.-]{0,39})\?$/)?.[1];
  if (code) return pageHelp("/san-pham/item", null, null, { slug: "item", code });
}

export function answerInContext(question: string, invitation?: string) {
  const help = knownInvitation(invitation);
  if (!help?.animal) return question;
  const age = question
    .trim()
    .match(/^(?:(?:tầm|khoảng|được)\s+)?(\d{1,3})\s*(?:ngày(?: tuổi)?|ngay(?: tuoi)?)?\s*(?:ạ)?[.!]?$/iu);
  return age ? help.animal + " " + age[1] + " ngày tuổi" : question;
}
