import { defaults } from "./season";
import about from "@/content/nam-thanh-about.json";
import { companyName, legacyContacts } from "./contact-defaults";

export type ContentKind = "text" | "heading" | "long" | "image" | "https" | "video" | "phone" | "year";
type EditableField = { label: string; value: string; kind: ContentKind; optional: boolean };
type FixedDestination = { value: string; kind: "destination" };
type Field = EditableField | FixedDestination;
const field = (label: string, value: string, kind: ContentKind = "text", optional = false): EditableField => ({ label, value, kind, optional });
const destination = (value: string): FixedDestination => ({ value, kind: "destination" });

const companyStory = "Năm 2004, Nam Thành bắt đầu sản xuất thức ăn cho gia súc, gia cầm. Đến năm 2017, chuỗi Organic Green ra đời, kết nối các khâu sản xuất thức ăn, chăn nuôi, chế biến và phân phối thực phẩm.";
const companyPhoto = "/assets/nam-thanh/gioi-thieu-nam-thanh.webp";
const companyPhotoAlt = "Tòa nhà Công ty TNHH Sản xuất và Thương mại Nam Thành";
const farmOwnersPhoto = "/assets/nam-thanh/381d5867b857241e.webp";
const farmOwnersPhotoAlt = "Đoàn chủ trang trại Vĩnh Phúc và Tuyên Quang thăm Nam Thành Feed";
const consultation = "/lien-he#nhan-tu-van";

export const siteSections = {
  "seasonal-effects": { label: "Hiệu ứng theo mùa", fields: {
    enabled:field("Trạng thái", defaults.enabled), mode:field("Mùa", defaults.mode),
    density:field("Mật độ", defaults.density), wind:field("Hướng gió",defaults.wind),
    strength:field("Sức gió",defaults.strength), header:field("Trang trí đầu trang",defaults.header),
  } },
  "about-hero": { label: "Mở đầu Giới thiệu", fields: {
    title: field("Tiêu đề", "Giới thiệu", "heading"), accent: field("Chữ nhấn trong tiêu đề", "Organic Green", "heading", true),
    description: field("Đoạn giới thiệu", "Chuỗi liên kết khép kín từ nhà máy thức ăn chăn nuôi Nam Thành đến trang trại và thực phẩm sạch.", "long", true),
    photo: field("Ảnh mở đầu", companyPhoto, "image"), alt: field("Mô tả ảnh", companyPhotoAlt),
    button: field("Chữ trên nút", "Trao đổi hợp tác"),
    link: destination(consultation),
  } },
  "about-story": { label: "Câu chuyện và hình ảnh", fields: {
    description: field("Đoạn giới thiệu Nam Thành", about.opening, "long"),
    formation: field("Đoạn giới thiệu chuỗi", about.formation, "long"),
    members: field("Công ty thành viên, mỗi công ty một dòng", about.members.join("\n"), "long"),
    chain: field("Đoạn mô tả chuỗi liên kết", about.chain, "long"),
    missionHeading: field("Tiêu đề sứ mệnh và tầm nhìn", about.heading, "heading"),
    mission: field("Sứ mệnh", about.mission, "long"),
    vision: field("Tầm nhìn", about.vision, "long"),
    slogan: field("Đoạn về slogan", about.slogan, "long"),
    year1: field("Năm của mốc đầu tiên", "2004", "year"), milestone1: field("Nội dung mốc đầu tiên", "Nam Thành bắt đầu sản xuất thức ăn chăn nuôi."),
    year2: field("Năm của mốc thứ hai", "2017", "year"), milestone2: field("Nội dung mốc thứ hai", "Thành lập chuỗi Organic Green theo mô hình liên kết khép kín."),
    photo1: field("Ảnh hoặc sơ đồ chuỗi", "/assets/nam-thanh/chuoi-organic-green.webp", "image"), alt1: field("Mô tả ảnh", "Sơ đồ liên kết năm đơn vị thành viên Organic Green"),
    photo2: field("Ảnh công ty Nam Thành", companyPhoto, "image"), alt2: field("Mô tả ảnh công ty", companyPhotoAlt),
  } },
  "about-cta": { label: "Khối cuối trang Giới thiệu", fields: {
    title: field("Tiêu đề", "Giá trị vàng cho sức khỏe", "heading"),
    description: field("Mô tả", "Tra cứu các dòng thức ăn theo vật nuôi và giai đoạn nuôi.", "long"),
    button: field("Chữ trên nút", "Xem thức ăn chăn nuôi"), link: destination("/san-pham?danhmuc=thuc-an"),
  } },
  "home-hero": { label: "Mở đầu Trang chủ", fields: {
    scene1Name: field("Tên chặng đầu", "Thức ăn chăn nuôi"),
    scene1Title: field("Cảnh 1 — Tiêu đề", "Thức ăn", "heading"), scene1Accent: field("Cảnh 1 — Chữ nhấn", "chăn nuôi sạch", "heading"), scene1Line: field("Cảnh 1 — Dòng mô tả", "từ nhà máy đến trang trại"),
    scene2Name: field("Tên chặng thứ hai", "Sản phẩm"),
    scene2Title: field("Cảnh 2 — Tiêu đề", "Bạn đang", "heading"), scene2Accent: field("Cảnh 2 — Chữ nhấn", "nuôi con gì?", "heading"), scene2Line: field("Cảnh 2 — Dòng mô tả", "Chọn một bao để xem sản phẩm"),
    scene3Name: field("Tên chặng thứ ba", "Cùng nhà nông"),
    scene3Title: field("Cảnh 3 — Tiêu đề", "Đồng hành", "heading"), scene3Accent: field("Cảnh 3 — Chữ nhấn", "cùng nhà nông", "heading"), scene3Line: field("Cảnh 3 — Dòng mô tả", "Một ngày ở trang trại"),
    video: field("Video mở đầu (MP4)", "/assets/home/organic-green-30s.mp4", "video"),
    poster: field("Ảnh đại diện video", "/assets/home/organic-green-35s-poster.webp", "image"),
    button1: field("Chữ trên nút Tìm sản phẩm", "Tìm sản phẩm"), link1: destination("#chon-giai-phap"),
    consultButton: field("Chữ trên nút tư vấn", "Tư vấn ngay"),
    button2: field("Chữ trên nút giới thiệu", "Về Nam Thành"), link2: destination("#gioi-thieu-trang-chu"),
  } },
  "home-intro": { label: "Giới thiệu và ảnh Trang chủ", fields: {
    eyebrow: field("Dòng chữ trên tiêu đề", "Giá trị vàng cho sức khỏe", "text", true),
    title: field("Tiêu đề", "Nam Thành", "heading"), accent: field("Chữ nhấn trong tiêu đề", "", "heading", true),
    description: field("Đoạn giới thiệu", companyStory, "long"),
    button: field("Chữ trên liên kết", "Giới thiệu doanh nghiệp"), link: destination("/gioi-thieu"),
    photo1: field("Ảnh nhà máy", companyPhoto, "image"), alt1: field("Mô tả ảnh nhà máy", companyPhotoAlt),
    photo2: field("Ảnh trang trại", "/assets/trang-trai.webp", "image"), alt2: field("Mô tả ảnh trang trại", "Người chăn nuôi kiểm tra máng ăn tại trại heo"),
    photo3: field("Ảnh khu úm", "/assets/khu-um.webp", "image"), alt3: field("Mô tả ảnh khu úm", "Đàn gà con bên máng ăn trong khu úm"),
  } },
  "home-journey": { label: "Ba bộ ảnh tự chuyển", fields: {
    title1: field("Tên chặng 1", "Nhà máy Nam Thành"), description1: field("Nội dung chặng 1", "Tại cụm công nghiệp Quất Động, Hà Nội, Nam Thành sản xuất và đóng bao thức ăn chăn nuôi để cung cấp trực tiếp cho các chủ trại.", "long"),
    photo1: field("Ảnh chặng 1", "/assets/nam-thanh/e710b4dd8c9f7c7b.webp", "image"), alt1: field("Mô tả ảnh chặng 1", "Thức ăn dạng viên sau khi sản xuất"),
    factoryLine: field("Ảnh dây chuyền", "/assets/nha-may.webp", "image"),
    factoryLineAlt: field("Mô tả ảnh dây chuyền", "Công nhân vận hành thiết bị đóng bao thức ăn"),
    factoryWorkshop: field("Ảnh xưởng", "/assets/nam-thanh/70f2ac9d20ed6519.webp", "image"),
    factoryWorkshopAlt: field("Mô tả ảnh xưởng", "Khu vực sản xuất và đóng bao trong xưởng"),
    order1: field("Thứ tự ảnh nhà máy", "213"),
    title2: field("Tên chặng 2", "Trang trại liên kết"), description2: field("Nội dung chặng 2", "Từ khâu úm gà con đến chăm sóc đàn lợn sau cai sữa, mỗi lứa nuôi lại có nhu cầu dinh dưỡng riêng.", "long"),
    photo2: field("Ảnh chặng 2", farmOwnersPhoto, "image"), alt2: field("Mô tả ảnh chặng 2", farmOwnersPhotoAlt),
    farmView: field("Ảnh toàn cảnh trại", "/assets/home/toan-canh.webp", "image"),
    farmViewAlt: field("Mô tả ảnh toàn cảnh trại", "Toàn cảnh khu trang trại nhìn từ trên cao"),
    farmFlock: field("Ảnh đàn vật nuôi", "/assets/nam-thanh/6564c14bfb3f6cba.webp", "image"),
    farmFlockAlt: field("Mô tả ảnh đàn vật nuôi", "Người chăn nuôi chăm sóc đàn gà tại trại"),
    order2: field("Thứ tự ảnh trang trại", "231"),
    title3: field("Tên chặng 3", "Thức ăn theo giai đoạn"), description3: field("Nội dung chặng 3", "Chọn vật nuôi, sau đó chọn giai đoạn để xem các sản phẩm phù hợp.", "long"),
    feedPig: field("Ảnh lợn", "/assets/pasture/heo.webp", "image"),
    feedPigAlt: field("Mô tả ảnh lợn", "Đàn lợn trong khu chăn nuôi"),
    feedDuck: field("Ảnh vịt", "/assets/pasture/ngan-vit.webp", "image"),
    feedDuckAlt: field("Mô tả ảnh vịt", "Đàn vịt bên mặt nước"),
    order3: field("Thứ tự vật nuôi", "123"),
    photo3: field("Ảnh gà", "/assets/pasture/ga.webp", "image"), alt3: field("Mô tả ảnh chặng 3", "Đàn gà trong sân trại"),
  } },
  "home-cta": { label: "Tư vấn trên Trang chủ", fields: {
    title: field("Tiêu đề", "Tư vấn thức ăn chăn nuôi", "heading"),
    description: field("Mô tả", "Gửi mã sản phẩm hoặc cho biết vật nuôi và giai đoạn nuôi.", "long"),
    button: field("Chữ trên nút", "Nhận tư vấn"), link: destination(consultation),
  } },
  "contact-hero": { label: "Mở đầu Liên hệ", fields: {
    title: field("Tiêu đề", "Liên hệ và", "heading"), accent: field("Chữ nhấn trong tiêu đề", "nhận tư vấn", "heading", true),
    photo: field("Ảnh mở đầu", companyPhoto, "image"), alt: field("Mô tả ảnh", companyPhotoAlt),
  } },
  "contact-details": { label: "Thông tin liên hệ và footer", fields: {
    title: field("Tên hiển thị", "Organic Green", "heading"), company: field("Tên công ty", companyName),
    description: field("Lời hướng dẫn", "Cho chúng tôi biết vật nuôi, giai đoạn nuôi hoặc mã sản phẩm bạn quan tâm.", "long"),
    phone: field("Hotline", legacyContacts.phone, "phone", true), backupPhone: field("Hotline thứ hai", legacyContacts.backupPhone, "phone", true),
    email: field("Email", legacyContacts.email, "text", true), address: field("Địa chỉ", legacyContacts.address, "text", true),
    taxCode: field("Mã số thuế", "0107875879", "text", true),
    zalo: field("Liên kết Zalo", legacyContacts.zalo, "https", true), messenger: field("Liên kết Messenger", legacyContacts.messenger, "https", true),
    footerCompany: field("Tên công ty ở chân trang", "Công ty TNHH Sản xuất và Thương mại Nam Thành"),
    footerAddress: field("Địa chỉ ở chân trang", "Cụm công nghiệp Quất Động, xã Thượng Phúc, TP. Hà Nội", "text", true),
    footerPhone: field("Số điện thoại tư vấn trên Trang chủ và chân trang", "0329 288 316", "phone", true),
  } },
} satisfies Record<string, { label: string; fields: Record<string, Field> }>;

export type SectionKey = keyof typeof siteSections;
export type SectionValues<K extends SectionKey = SectionKey> = { [P in keyof (typeof siteSections)[K]["fields"]]: string };
export type SectionContent<K extends SectionKey = SectionKey> = { values: SectionValues<K>; revision: number };

export const journeyGalleries = [
  { id: "nha-may", title: "title1", copy: "description1", order: "order1", photos: [
    { src: "photo1", alt: "alt1", label: "Thành phẩm" },
    { src: "factoryLine", alt: "factoryLineAlt", label: "Dây chuyền" },
    { src: "factoryWorkshop", alt: "factoryWorkshopAlt", label: "Xưởng sản xuất" },
  ] },
  { id: "trang-trai", title: "title2", copy: "description2", order: "order2", photos: [
    { src: "photo2", alt: "alt2", label: "Đoàn tham quan" },
    { src: "farmView", alt: "farmViewAlt", label: "Toàn cảnh trại" },
    { src: "farmFlock", alt: "farmFlockAlt", label: "Chăm sóc đàn" },
  ] },
  { id: "thuc-an", title: "title3", copy: "description3", order: "order3", photos: [
    { src: "feedPig", alt: "feedPigAlt", label: "Lợn", animal: "heo", code: "1101S" },
    { src: "photo3", alt: "alt3", label: "Gà", animal: "ga", code: "WIN54" },
    { src: "feedDuck", alt: "feedDuckAlt", label: "Vịt", animal: "ngan-vit", code: "WIN74S" },
  ] },
] as const;

export function validGalleryOrder(value: string) {
  return value.length === 3 && [...value].sort().join("") === "123";
}

export function orderedPhotos<T>(photos: readonly T[], order: string) {
  return [...(validGalleryOrder(order) ? order : "123")].map(slot => photos[Number(slot) - 1]);
}
export const contentLimits: Record<ContentKind, number> = { text: 260, heading: 100, long: 2000, image: 800, https: 800, video: 800, phone: 30, year: 4 };

export function sectionFields(key: SectionKey) {
  return Object.entries(siteSections[key].fields) as [string, Field][];
}

export function editableSectionFields(key: SectionKey) {
  return sectionFields(key).filter((entry): entry is [string, EditableField] => entry[1].kind !== "destination");
}

export function contentLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

export function contactDisplay(values: SectionValues<"contact-details">) {
  function tel(phone: string) {
    const digits = phone.replace(/[^\d+]/g, "");
    return /^\+?\d{8,15}$/.test(digits) ? `tel:${digits}` : null;
  }
  const emailHref = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(values.email) ? `mailto:${values.email}` : null;
  const footerPhoneHref = tel(values.footerPhone);
  const footerPhone = footerPhoneHref === "tel:0329288316" ? "0329 288 316" : values.footerPhone;
  return { ...values, footerPhone, phoneHref: tel(values.phone), backupPhoneHref: tel(values.backupPhone), footerPhoneHref, emailHref };
}
