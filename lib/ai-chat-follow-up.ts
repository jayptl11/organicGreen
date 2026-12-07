import type { ChatReply } from "./ai-chat-evidence";
import type { chatQuestion } from "./ai-chat-query";

type Question = ReturnType<typeof chatQuestion>;
const contactQuestion = "Bạn muốn đội tư vấn hỗ trợ qua điện thoại, Zalo hay Messenger?";

function relatedQuestion(reply: ChatReply, question?: Question) {
  if (reply.needsContact && question?.missingAnimal) return "Bạn muốn mình tra thức ăn cho vật nuôi nào khác?";
  if (reply.needsContact) return contactQuestion;
  if (!question) return "Bạn muốn mình tra mã sản phẩm hay tìm thức ăn theo vật nuôi?";

  switch (question.intent) {
    case "catalogue": return "Bạn đang nuôi con nào?";
    case "contact": return /\b(dia chi|o dau)\b/.test(question.key)
      ? "Bạn cần mình tra số điện thoại hay Zalo của đội tư vấn?"
      : "Bạn cần mình tra thêm địa chỉ hay email của Organic Green?";
    case "company": return /\b(thanh vien|don vi)\b/.test(question.key)
      ? "Bạn muốn tìm hiểu thêm mốc nào trong lịch sử Organic Green?"
      : "Bạn muốn tìm hiểu thêm về đơn vị nào trong chuỗi Organic Green?";
    case "website": {
      const android = reply.sources.some(source => source.href === "/tai-ve#android-heading");
      const ios = reply.sources.some(source => source.href === "/tai-ve#ios-heading");
      if (android !== ios) return `Bạn đang vướng ở bước nào khi cài trên ${android ? "Android" : "iPhone hoặc iPad"}?`;
      return "Bạn đang dùng iPhone hay Android để mình hướng dẫn theo máy?";
    }
    default: {
      const code = question.codes.length === 1 ? question.codes[0].code : null;
      if (code && question.intent === "directions") return `Bạn muốn mình tra thêm thành phần hay giai đoạn sử dụng của ${code}?`;
      if (code) return `Bạn muốn mình tra thêm thông tin gì về ${code}?`;
      if (question.species) return `Bạn muốn biết thêm về giai đoạn nuôi nào của ${question.species.label}?`;
      return "Bạn muốn mình làm rõ thêm chi tiết nào về nội dung vừa hỏi?";
    }
  }
}

export function answerWithFollowUp(reply: ChatReply, question?: Question) {
  const answer = reply.answer.trim();
  if (answer.endsWith("?") && answer.length <= 1800) return answer;

  const followUp = `\n\n${relatedQuestion(reply, question)}`;
  return answer.slice(0, 1800 - followUp.length).trimEnd() + followUp;
}
