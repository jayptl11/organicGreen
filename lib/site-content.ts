export type ContentKind = "text" | "heading" | "long" | "image" | "https" | "video" | "phone" | "year";
type EditableField = { label: string; value: string; kind: ContentKind; optional: boolean };
type FixedDestination = { value: string; kind: "destination" };
type Field = EditableField | FixedDestination;
const field = (label: string, value: string, kind: ContentKind = "text", optional = false): EditableField => ({ label, value, kind, optional });
const destination = (value: string): FixedDestination => ({ value, kind: "destination" });

const companyStory = "Nam Thành bắt đầu sản xuất thức ăn cho gia súc, gia cầm năm 2004 và cung cấp trực tiếp từ nhà máy đến người chăn nuôi. Năm 2017, Organic Green phát triển mô hình chuỗi liên kết từ sản xuất thức ăn và chăn nuôi đến chế biến, kinh doanh thực phẩm và men vi sinh.";
const companyProfile = `${companyStory}\n\nNăm đơn vị được giới thiệu trong chuỗi gồm nhà máy thức ăn chăn nuôi Nam Thành, Công ty CP Chăn nuôi Organic Green, công ty chế biến thực phẩm Winfood, công ty kinh doanh thực phẩm Organic Green và công ty men vi sinh Green Life Bio.\n\nOrganic Green hướng tới một chuỗi chăn nuôi và cung ứng thực phẩm có thể kết nối người sản xuất với người tiêu dùng, theo định hướng phát triển được công bố trong hồ sơ doanh nghiệp.`;
const companyPhoto = "/assets/nam-thanh/gioi-thieu-nam-thanh.webp";
const companyPhotoAlt = "Tòa nhà Công ty TNHH Sản xuất và Thương mại Nam Thành";
export const legacyContacts = { phone: "0913 194 666", backupPhone: "0983 106 345", email: "organicgreenvn@gmail.com",
  address: "Cụm công nghiệp Quất Động, Thường Tín, Hà Nội", zalo: "https://zalo.me/1424710300967924670" };
const consultation = "/lien-he#nhan-tu-van";

export const siteSections = {
  "about-hero": { label: "Mở đầu Giới thiệu", fields: {
    title: field("Tiêu đề", "Nam Thành và", "heading"), accent: field("Chữ nhấn trong tiêu đề", "Organic Green", "heading", true),
    description: field("Đoạn giới thiệu", "Từ sản xuất thức ăn chăn nuôi đến chuỗi liên kết trang trại, chế biến và phân phối thực phẩm.", "long"),
    photo: field("Ảnh mở đầu", companyPhoto, "image"), alt: field("Mô tả ảnh", companyPhotoAlt),
    caption: field("Chú thích ảnh", "Ảnh từ hồ sơ Nam Thành", "text", true), button: field("Chữ trên nút", "Trao đổi hợp tác"),
    link: destination(consultation),
  } },
  "about-story": { label: "Câu chuyện và hình ảnh", fields: {
    title: field("Tiêu đề", "Từ nhà máy đến", "heading"), accent: field("Chữ nhấn trong tiêu đề", "trang trại", "heading", true),
    description: field("Câu chuyện doanh nghiệp", companyProfile, "long"),
    year1: field("Năm của mốc đầu tiên", "2004", "year"), milestone1: field("Nội dung mốc đầu tiên", "Nam Thành bắt đầu sản xuất thức ăn chăn nuôi."),
    year2: field("Năm của mốc thứ hai", "2017", "year"), milestone2: field("Nội dung mốc thứ hai", "Thành lập chuỗi Organic Green theo mô hình liên kết khép kín."),
    photo1: field("Ảnh hoặc sơ đồ chuỗi", "/assets/nam-thanh/chuoi-organic-green.webp", "image"), alt1: field("Mô tả ảnh", "Sơ đồ liên kết năm đơn vị thành viên Organic Green"),
    caption1: field("Chú thích ảnh", "Sơ đồ trong hồ sơ Organic Green", "text", true),
    photo2: field("Ảnh khu úm", "/assets/khu-um.webp", "image"), alt2: field("Mô tả ảnh khu úm", "Đàn gà con ở khu úm"),
    caption2: field("Chú thích ảnh khu úm", "Ảnh minh họa", "text", true),
    source: destination("https://namthanhfeed.com/gioi-thieu/"),
  } },
  "about-cta": { label: "Khối cuối trang Giới thiệu", fields: {
    title: field("Tiêu đề", "Giá trị vàng cho sức khỏe", "heading"),
    description: field("Mô tả", "Tra cứu các dòng thức ăn theo vật nuôi và giai đoạn nuôi.", "long"),
    button: field("Chữ trên nút", "Xem thức ăn chăn nuôi"), link: destination("/san-pham?danhmuc=thuc-an"),
  } },
  "home-hero": { label: "Mở đầu Trang chủ", fields: {
    video: field("Video mở đầu (MP4)", "/assets/home/organic-green-30s.mp4", "video"),
    poster: field("Ảnh đại diện video", "/assets/home/organic-green-35s-poster.webp", "image"),
    caption: field("Chú thích video", "Video quảng cáo Organic Green", "text", true),
    button1: field("Chữ trên nút Tìm sản phẩm", "Tìm sản phẩm"), link1: destination("#chon-giai-phap"),
    button2: field("Chữ trên nút Về Organic Green", "Về Organic Green"), link2: destination("#gioi-thieu-trang-chu"),
  } },
  "home-intro": { label: "Giới thiệu và ảnh Trang chủ", fields: {
    eyebrow: field("Dòng chữ trên tiêu đề", "Giá trị vàng cho sức khỏe", "text", true),
    title: field("Tiêu đề", "Nam Thành và", "heading"), accent: field("Chữ nhấn trong tiêu đề", "Organic Green", "heading", true),
    description: field("Đoạn giới thiệu", companyStory, "long"),
    button: field("Chữ trên liên kết", "Giới thiệu doanh nghiệp"), link: destination("/gioi-thieu"),
    photo1: field("Ảnh nhà máy", companyPhoto, "image"), alt1: field("Mô tả ảnh nhà máy", companyPhotoAlt),
    title1: field("Tên ảnh nhà máy", "Nam Thành Feed"), caption1: field("Chú thích ảnh nhà máy", "Ảnh từ hồ sơ Nam Thành", "text", true),
    photo2: field("Ảnh trang trại", "/assets/trang-trai.webp", "image"), alt2: field("Mô tả ảnh trang trại", "Người chăn nuôi kiểm tra máng ăn tại trại heo"),
    title2: field("Tên ảnh trang trại", "Người chăn nuôi"), caption2: field("Chú thích ảnh trang trại", "Ảnh minh họa", "text", true),
    photo3: field("Ảnh khu úm", "/assets/khu-um.webp", "image"), alt3: field("Mô tả ảnh khu úm", "Đàn gà con bên máng ăn trong khu úm"),
    title3: field("Tên ảnh khu úm", "Chăn nuôi gia cầm"), caption3: field("Chú thích ảnh khu úm", "Ảnh minh họa", "text", true),
    photo4: field("Ảnh sản phẩm minh họa", "/assets/packaging/1101s.webp", "image"), alt4: field("Mô tả ảnh sản phẩm", "Bao bì thức ăn chăn nuôi 1101S"),
    title4: field("Tên ảnh sản phẩm", "Thức ăn cho heo tập ăn"), caption4: field("Chú thích ảnh sản phẩm", "Mã sản phẩm 1101S", "text", true),
  } },
  "home-journey": { label: "Từ nhà máy đến trang trại", fields: {
    title: field("Tiêu đề", "Từ nhà máy đến trang trại", "heading"),
    title1: field("Tên chặng 1", "Nhà máy Nam Thành"), description1: field("Nội dung chặng 1", "Nam Thành bắt đầu sản xuất thức ăn cho gia súc, gia cầm từ năm 2004 và đưa sản phẩm trực tiếp từ nhà máy đến người chăn nuôi.", "long"),
    photo1: field("Ảnh chặng 1", companyPhoto, "image"), alt1: field("Mô tả ảnh chặng 1", companyPhotoAlt),
    caption1: field("Chú thích ảnh chặng 1", "Ảnh từ hồ sơ Nam Thành", "text", true),
    title2: field("Tên chặng 2", "Trang trại liên kết"), description2: field("Nội dung chặng 2", "Trong chuỗi Organic Green, trang trại kết nối khâu sản xuất thức ăn với khâu chế biến và phân phối thực phẩm.", "long"),
    photo2: field("Ảnh chặng 2", "/assets/trang-trai.webp", "image"), alt2: field("Mô tả ảnh chặng 2", "Người chăn nuôi kiểm tra máng ăn tại trại heo"),
    title3: field("Tên chặng 3", "Thức ăn theo giai đoạn"), description3: field("Nội dung chặng 3", "Danh mục có thức ăn cho heo, gà và ngan/vịt. Dòng 1101S dùng cho heo tập ăn đến 20 kg.", "long"),
    photo3: field("Ảnh chặng 3", "/assets/khu-um.webp", "image"), alt3: field("Mô tả ảnh chặng 3", "Gà con tại khu úm trong trang trại"),
    caption: field("Chú thích ảnh các chặng còn lại", "Ảnh minh họa", "text", true),
  } },
  "home-cta": { label: "Tư vấn trên Trang chủ", fields: {
    title: field("Tiêu đề", "Tư vấn thức ăn chăn nuôi", "heading"),
    description: field("Mô tả", "Gửi mã sản phẩm hoặc cho biết vật nuôi và giai đoạn nuôi.", "long"),
    button: field("Chữ trên nút", "Nhận tư vấn"), link: destination(consultation),
  } },
  "contact-hero": { label: "Mở đầu Liên hệ", fields: {
    title: field("Tiêu đề", "Liên hệ và", "heading"), accent: field("Chữ nhấn trong tiêu đề", "nhận tư vấn", "heading", true),
    photo: field("Ảnh mở đầu", companyPhoto, "image"), alt: field("Mô tả ảnh", companyPhotoAlt),
    caption: field("Chú thích ảnh", "Ảnh từ hồ sơ Nam Thành", "text", true),
  } },
  "contact-details": { label: "Thông tin liên hệ và footer", fields: {
    title: field("Tên hiển thị", "Organic Green", "heading"), company: field("Tên công ty", "Công ty TNHH Thực phẩm sạch Organic Green"),
    description: field("Lời hướng dẫn", "Cho chúng tôi biết vật nuôi, giai đoạn nuôi hoặc mã sản phẩm bạn quan tâm.", "long"),
    phone: field("Hotline", legacyContacts.phone, "phone", true), backupPhone: field("Hotline thứ hai", legacyContacts.backupPhone, "phone", true),
    email: field("Email", legacyContacts.email, "text", true), address: field("Địa chỉ", legacyContacts.address, "text", true),
    taxCode: field("Mã số thuế", "0107875879", "text", true),
    zalo: field("Liên kết Zalo", legacyContacts.zalo, "https", true), messenger: field("Liên kết Messenger", "", "https", true),
  } },
} satisfies Record<string, { label: string; fields: Record<string, Field> }>;

export type SectionKey = keyof typeof siteSections;
export type SectionValues<K extends SectionKey = SectionKey> = { [P in keyof (typeof siteSections)[K]["fields"]]: string };
export type SectionContent<K extends SectionKey = SectionKey> = { values: SectionValues<K>; revision: number };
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

export function contactDisplay(values: SectionValues<"contact-details">, fromLegacy = false) {
  function tel(phone: string) {
    const digits = phone.replace(/[^\d+]/g, "");
    return /^\+?\d{8,15}$/.test(digits) ? `tel:${digits}` : null;
  }
  const emailHref = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(values.email) ? `mailto:${values.email}` : null;
  return { ...values, fromLegacy, phoneHref: tel(values.phone), backupPhoneHref: tel(values.backupPhone), emailHref };
}
