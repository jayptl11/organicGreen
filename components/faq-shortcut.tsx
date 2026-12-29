"use client";
import { useRouter } from "next/navigation";
import { maskChatIdentifiers } from "@/lib/chat-privacy";

export function FAQShortcut({ question }: { question: string }) {
  const router = useRouter();
  return (
    <button
      className="button outline"
      type="button"
      onClick={() => {
        try {
          sessionStorage.setItem("og-new-faq", maskChatIdentifiers(question).slice(0, 500));
        } catch {
          window.alert("Trình duyệt đang chặn lưu tạm câu hỏi.");
          return;
        }
        router.push("/quan-tri/chatbox?muc=hoi-dap");
      }}
    >
      Thêm vào hỏi đáp mẫu
    </button>
  );
}
