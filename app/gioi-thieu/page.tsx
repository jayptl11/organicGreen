import type { Metadata } from "next";
import Link from "next/link";
import { FarmPhoto, PublicMasthead } from "@/components/public";

export const metadata: Metadata = {
  title: "Giới thiệu", description: "Tìm hiểu vai trò của Nam Thành và Organic Green trong chuỗi chăn nuôi.",
  alternates: { canonical: "/gioi-thieu" },
};

export default function About() {
  return <div className="og-public og-about">
    <PublicMasthead title={<>Nam Thành và <em>Organic Green</em></>} crumbs={[[null, "Giới thiệu"]]}
      description="Từ sản xuất thức ăn chăn nuôi đến chuỗi liên kết trang trại, chế biến và phân phối thực phẩm."
      variant="scene" photo={{ name: "nha-may", alt: "Hoạt động kiểm tra nguyên liệu tại nhà máy thức ăn chăn nuôi" }}>
      <Link className="button og-home-glass og-home-glass-gold" href="/lien-he#nhan-tu-van">Trao đổi hợp tác</Link>
    </PublicMasthead>
    <section className="og-public-wrap og-public-section og-about-story" aria-labelledby="og-about-story">
      <div className="og-about-story-copy">
        <h2 id="og-about-story">Từ nhà máy đến <em>trang trại</em></h2>
        <p>Nam Thành sản xuất thức ăn cho gia súc, gia cầm và cung cấp trực tiếp cho người chăn nuôi. Organic Green phát triển chuỗi liên kết từ sản xuất thức ăn, chăn nuôi đến chế biến và phân phối thực phẩm.</p>
        <dl className="og-about-milestones">
          <div><dt>2004</dt><dd>Nam Thành bắt đầu sản xuất thức ăn chăn nuôi.</dd></div>
          <div><dt>2017</dt><dd>Thành lập chuỗi Organic Green theo mô hình liên kết khép kín.</dd></div>
        </dl>
        <p className="og-public-source"><a href="https://namthanhfeed.com/gioi-thieu/" rel="noopener" target="_blank">Hồ sơ giới thiệu của Nam Thành Feed</a></p>
      </div>
      <div className="og-about-photos">
        <FarmPhoto name="trang-trai" alt="Người chăn nuôi kiểm tra máng ăn tại trại heo" />
        <FarmPhoto name="khu-um" alt="Đàn gà con ở khu úm" />
      </div>
    </section>
    <section className="og-public-ribbon">
      <div className="og-public-wrap">
        <div><h2>Giá trị vàng cho sức khỏe</h2><p>Tra cứu các dòng thức ăn theo vật nuôi và giai đoạn nuôi.</p></div>
        <Link className="button" href="/san-pham?danhmuc=thuc-an">Xem thức ăn chăn nuôi</Link>
      </div>
    </section>
  </div>;
}
