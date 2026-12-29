"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { localAIStore } from "@/lib/ai-store";
import { localDemo } from "@/lib/config";
import { serviceDatabase } from "@/lib/supabase";
import { chatAvailabilityTag } from "@/lib/ai-chat-availability";
import { validateGuide, type ChatGuide } from "@/lib/chat-guide";
import { parseFAQFile } from "@/lib/chat-guide-excel";

export async function saveGuide(guide: ChatGuide, revision: number) {
  const admin = await requireAdmin();
  const error = validateGuide(guide);
  if (error) return { error };
  if (!revision) return { error: "Hãy lưu kết nối Chatbox trước khi lưu hỏi đáp." };
  const changed = "Một quản trị viên vừa thay đổi cấu hình. Hãy tải lại trang trước khi lưu.";
  try {
    const values = { chat_guide: guide, revision: revision + 1 };
    if (localDemo()) {
      const result = localAIStore()
        .prepare(
          "update settings set content=json_patch(content,?) where id=1 and json_extract(content,'$.revision')=?",
        )
        .run(JSON.stringify(values), revision);
      if (!result.changes) return { error: changed };
    } else {
      const { data, error } = await serviceDatabase()
        .from("og_ai_settings")
        .update({ ...values, updated_at: new Date().toISOString(), updated_by: admin.userId })
        .eq("singleton", true)
        .eq("revision", revision)
        .select("revision")
        .maybeSingle();
      if (error) throw error;
      if (!data) return { error: changed };
    }
    revalidateTag(chatAvailabilityTag, { expire: 0 });
    revalidatePath("/quan-tri/ai");
    return { revision: revision + 1 };
  } catch {
    return { error: "Chưa lưu được hỏi đáp. Kiểm tra kết nối và cấu hình cơ sở dữ liệu." };
  }
}

export async function importFAQ(form: FormData) {
  await requireAdmin();
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    !file.name.toLowerCase().endsWith(".xlsx") ||
    !file.size ||
    file.size > 2 * 1024 * 1024
  )
    return { error: "Chọn tệp .xlsx tối đa 2 MB." };
  try {
    return await parseFAQFile(await file.arrayBuffer());
  } catch {
    return { error: "Không đọc được Excel. Hãy kiểm tra tệp hoặc dùng mẫu." };
  }
}
