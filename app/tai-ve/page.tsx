import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tải về",
  description: "Cách cài Organic Green ra màn hình chính trên điện thoại Android, iPhone và iPad.",
  alternates: { canonical: "/tai-ve" },
};

export default function InstallPage() {
  return <div className="og-public og-install">
    <section className="og-install-hero">
      <div className="og-public-wrap og-install-heading">
        <img src="/assets/app-icon-192.png" width={92} height={92} alt="" />
        <div>
          <h1>Cài <em>Organic Green</em></h1>
          <p>Mở Organic Green từ biểu tượng trên màn hình chính của điện thoại.</p>
        </div>
      </div>
    </section>
    <div className="og-public-wrap og-install-guide">
      <section className="og-install-device" aria-labelledby="android-heading">
        <header>
          <span><img src="/assets/platform-android.svg" width={28} height={28} alt="" /></span>
          <div><h2 id="android-heading">Android</h2><p>Google Chrome</p></div>
        </header>
        <ol>
          <li>Mở trang Organic Green bằng <strong>Chrome</strong>.</li>
          <li>Chạm <strong>menu ba chấm</strong> cạnh thanh địa chỉ và chọn <strong>Cài đặt và tạo lối tắt</strong> hoặc <strong>Thêm vào màn hình chính</strong>.</li>
          <li>Chọn <strong>Cài đặt</strong> hoặc <strong>Thêm</strong> theo lựa chọn hiện trên máy.</li>
        </ol>
      </section>
      <section className="og-install-device" aria-labelledby="ios-heading">
        <header>
          <span><img src="/assets/platform-apple.svg" width={24} height={24} alt="" /></span>
          <div><h2 id="ios-heading">iPhone / iPad</h2><p>Safari</p></div>
        </header>
        <ol>
          <li>Mở trang Organic Green bằng <strong>Safari</strong>.</li>
          <li>Chạm <strong>Chia sẻ</strong>. Tuỳ bố cục Safari, nút này có thể nằm trong menu của trang.</li>
          <li>Chọn <strong>Thêm vào Màn hình chính</strong>.</li>
          <li>Bật <strong>Mở dưới dạng ứng dụng web</strong> nếu thấy tuỳ chọn này, rồi chạm <strong>Thêm</strong>.</li>
        </ol>
      </section>
      <p className="og-install-tip">Nếu đang xem trang trong Zalo hoặc Facebook, hãy mở lại bằng Chrome hoặc Safari để cài.</p>
    </div>
  </div>;
}
