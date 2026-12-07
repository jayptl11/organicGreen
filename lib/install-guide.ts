type StepPart = string | { emphasis: string };

export const installGuides = [
  {
    id: "android",
    platform: "Android",
    browser: "Google Chrome",
    icon: "/assets/platform-android.svg",
    iconSize: 28,
    steps: [
      ["Mở trang Organic Green bằng ", { emphasis: "Chrome" }, "."],
      ["Chạm ", { emphasis: "menu ba chấm" }, " cạnh thanh địa chỉ và chọn ", { emphasis: "Cài đặt và tạo lối tắt" },
        " hoặc ", { emphasis: "Thêm vào màn hình chính" }, "."],
      ["Chọn ", { emphasis: "Cài đặt" }, " hoặc ", { emphasis: "Thêm" }, " theo lựa chọn hiện trên máy."],
    ],
  },
  {
    id: "ios",
    platform: "iPhone / iPad",
    browser: "Safari",
    icon: "/assets/platform-apple.svg",
    iconSize: 24,
    steps: [
      ["Mở trang Organic Green bằng ", { emphasis: "Safari" }, "."],
      ["Chạm ", { emphasis: "Chia sẻ" }, ". Tuỳ bố cục Safari, nút này có thể nằm trong menu của trang."],
      ["Chọn ", { emphasis: "Thêm vào Màn hình chính" }, "."],
      ["Bật ", { emphasis: "Mở dưới dạng ứng dụng web" }, " nếu thấy tuỳ chọn này, rồi chạm ", { emphasis: "Thêm" }, "."],
    ],
  },
] satisfies { id: string; platform: string; browser: string; icon: string; iconSize: number; steps: StepPart[][] }[];

export const installTip = "Nếu đang xem trang trong Zalo hoặc Facebook, hãy mở lại bằng Chrome hoặc Safari để cài.";

export function installStepsText(steps: StepPart[][]) {
  return steps.map(step => step.map(part => typeof part === "string" ? part : part.emphasis).join(""));
}
