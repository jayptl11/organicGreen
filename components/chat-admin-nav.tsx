import { LayoutDashboard, MessagesSquare, Files, History, MessageCircleQuestion, Settings2, Bot } from "lucide-react";
import Link from "next/link";
const sections = [
  ["", "Tổng quan"],
  ["hoi-dap", "Hỏi đáp mẫu"],
  ["tai-lieu", "Kho tài liệu"],
  ["lich-su", "Lịch sử hội thoại"],
  ["chua-tra-loi", "Chưa trả lời được"],
  ["cau-hinh", "Cấu hình trợ lý"],
  ["thu", "Thử Chatbox"],
];
const sectionIcons = [LayoutDashboard, MessagesSquare, Files, History, MessageCircleQuestion, Settings2, Bot];
export function ChatNav({ active }: { active: string }) {
  return (
    <nav className="filters ai-console-nav ops-chat-tabs" aria-label="Quản lý Chatbox">
      {sections.map(([id, label], i) => {
        const Icon = sectionIcons[i];
        const url = id === "lich-su" || id === "chua-tra-loi" ? "/quan-tri/lich-su-chat" : "/quan-tri/chatbox";
        return (
          <Link
            key={id}
            href={url + (id && id !== "lich-su" ? "?muc=" + id : "")}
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
