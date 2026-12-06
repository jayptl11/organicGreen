import { aiDocumentMaxBytes, aiDocumentSizeError } from "./ai-config";

const documentTypes = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

export function aiDocumentType(name: string) {
  const extension = /\.(pdf|docx|txt)$/i.exec(name)?.[1].toLowerCase() as keyof typeof documentTypes | undefined;
  return extension ? { extension, mime: documentTypes[extension] } : null;
}

export class InvalidAIDocument extends Error {}

export async function readDocumentText(file: File) {
  const type = aiDocumentType(file.name);
  if (!type) throw new InvalidAIDocument("Chọn tệp PDF, Word (.docx) hoặc TXT.");
  if (!file.size || file.size >= aiDocumentMaxBytes) throw new InvalidAIDocument(aiDocumentSizeError);
  const data = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    if (type.extension === "pdf") {
      if (!data.subarray(0, 1024).includes("%PDF-")) throw new Error();
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(data));
      try {
        if (pdf.numPages > 150) throw new InvalidAIDocument("PDF có tối đa 150 trang. Hãy chia tài liệu thành các tệp nhỏ hơn.");
        text = (await extractText(pdf, { mergePages: true })).text;
      } finally {
        await pdf.loadingTask.destroy();
      }
    } else if (type.extension === "docx") {
      if (data.readUInt32LE(0) !== 0x04034b50) throw new Error();
      const { extractRawText } = await import("mammoth");
      text = (await extractRawText({ buffer: data })).value;
    } else {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    }
  } catch (error) {
    if (error instanceof InvalidAIDocument) throw error;
    throw new InvalidAIDocument("Chưa đọc được tệp. Hãy kiểm tra đúng định dạng, dùng TXT mã hóa UTF-8 hoặc bỏ mật khẩu của tài liệu.");
  }
  text = text.replace(/\r\n?/g, "\n").replace(/[\t \f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!/[\p{L}\p{N}]/u.test(text) || /[\x00-\x08\x0B-\x1F\x7F]/.test(text)) {
    throw new InvalidAIDocument("Không tìm thấy chữ có thể đọc trong tệp. Với PDF scan, hãy nhận dạng chữ trước khi tải lên.");
  }
  if (text.length > 120_000) throw new InvalidAIDocument("Tài liệu chứa quá nhiều chữ. Hãy chia thành các tệp nhỏ hơn.");
  return text;
}
