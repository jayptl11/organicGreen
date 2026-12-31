"use client";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  MessagesSquare,
  Files,
  History,
  MessageCircleQuestion,
  Settings2,
  Bot,
} from "lucide-react";
import Link from "next/link";
const sections = [
  ["", "Tổng quan"],
  ["san-pham", "Sản phẩm"],
  ["nhu-cau", "Nhu cầu"],
  ["van-hanh", "Vận hành AI"],
  ["hoi-dap", "Hỏi đáp mẫu"],
  ["tai-lieu", "Kho tài liệu"],
  ["lich-su", "Lịch sử hội thoại"],
  ["chua-tra-loi", "Chưa trả lời được"],
  ["cau-hinh", "Cấu hình trợ lý"],
  ["thu", "Thử Chatbox"],
];
const sectionIcons = [
  LayoutDashboard,
  Files,
  MessageCircleQuestion,
  Bot,
  MessagesSquare,
  Files,
  History,
  MessageCircleQuestion,
  Settings2,
  Bot,
];
export function ChatNav({ active, days = 30 }: { active: string; days?: number }) {
  return (
    <nav className="filters ai-console-nav ops-chat-tabs" aria-label="Quản lý Chatbox">
      {sections.map(([id, label], i) => {
        const Icon = sectionIcons[i];
        const url = id === "lich-su" || id === "chua-tra-loi" ? "/quan-tri/lich-su-chat" : "/quan-tri/chatbox";
        return (
          <Link
            key={id}
            scroll={false}
            href={
              i < 4 ? url + "?muc=" + id + "&ngay=" + days : url + (id && id !== "lich-su" ? "?muc=" + id : "")
            }
            aria-current={active === id ? "page" : undefined}
            className={"chip" + (active === id ? " active" : "")}
          >
            <Icon size={16} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function ReportFilter({
  tab,
  days,
  value,
  labels,
}: {
  tab: string;
  days: number;
  value: string;
  labels: Record<string, string>;
}) {
  const router = useRouter();
  const apply = (filter: string) =>
    router.replace("/quan-tri/chatbox?" + new URLSearchParams({ muc: tab, ngay: String(days), loc: filter }), {
      scroll: false,
    });
  return tab === "san-pham" ? (
    <form
      key={value}
      className="report-filter"
      onSubmit={(event) => {
        event.preventDefault();
        apply(String(new FormData(event.currentTarget).get("code") ?? "").trim());
      }}
    >
      <input
        type="search"
        name="code"
        aria-label="Mã sản phẩm"
        defaultValue={value}
        placeholder="Tìm mã sản phẩm"
        maxLength={80}
      />
      <button className="button outline">Lọc</button>
      {value && (
        <button type="button" className="inline-link" onClick={() => apply("")}>
          Bỏ lọc
        </button>
      )}
    </form>
  ) : (
    <label className="field">
      Nhóm nhu cầu
      <select value={value} onChange={(e) => apply(e.target.value)}>
        <option value="">Tất cả nhu cầu</option>
        {["product", "price", "buy", "dealer", "other"].map((key) => (
          <option value={key} key={key}>
            {labels[key]}
          </option>
        ))}
      </select>
    </label>
  );
}
