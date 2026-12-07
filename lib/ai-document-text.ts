import { aiDocumentMaxBytes, aiDocumentSizeError } from "./ai-config";
import { join } from "node:path";
import { Worker } from "node:worker_threads";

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

const workerErrors: Record<string, string> = {
  zip_limit: "Tệp Word bung ra quá lớn. Tối đa 32 MB và 2.000 mục sau giải nén.",
  pdf_pages: "PDF có tối đa 150 trang. Hãy chia tài liệu thành các tệp nhỏ hơn.",
  text_limit: "Tài liệu chứa quá nhiều chữ. Hãy chia thành các tệp nhỏ hơn.",
};
const badFormat = "Chưa đọc được tệp. Hãy kiểm tra đúng định dạng, dùng TXT mã hóa UTF-8 hoặc bỏ mật khẩu của tài liệu.";

export async function readDocumentInWorker(data: Uint8Array, extension: "pdf" | "docx", timeoutMs = 15_000) {
  const worker = new Worker(join(process.cwd(), "scripts", "ai-document-worker.cjs"), {
    workerData: { bytes: data, extension }, resourceLimits: { maxOldGenerationSizeMb: 160 },
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(new InvalidAIDocument("Đọc tài liệu quá thời gian. Hãy chia tệp thành các phần nhỏ hơn.")), timeoutMs);
      worker.once("message", (result: { text?: string; error?: string }) => {
        if (typeof result.text === "string") resolve(result.text);
        else reject(new InvalidAIDocument(workerErrors[result.error || ""] ?? badFormat));
      });
      worker.once("error", () => reject(new InvalidAIDocument(badFormat)));
      worker.once("exit", () => reject(new InvalidAIDocument(badFormat)));
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

export async function readDocumentText(file: File) {
  const type = aiDocumentType(file.name);
  if (!type) throw new InvalidAIDocument("Chọn tệp PDF, Word (.docx) hoặc TXT.");
  if (!file.size || file.size >= aiDocumentMaxBytes) throw new InvalidAIDocument(aiDocumentSizeError);
  const data = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = type.extension === "txt" ? new TextDecoder("utf-8", { fatal: true }).decode(data) : await readDocumentInWorker(data, type.extension);
  } catch (error) {
    if (error instanceof InvalidAIDocument) throw error;
    throw new InvalidAIDocument(badFormat);
  }
  text = text.replace(/\r\n?/g, "\n").replace(/[\t \f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!/[\p{L}\p{N}]/u.test(text) || /[\x00-\x08\x0B-\x1F\x7F]/.test(text)) {
    throw new InvalidAIDocument("Không tìm thấy chữ có thể đọc trong tệp. Với PDF scan, hãy nhận dạng chữ trước khi tải lên.");
  }
  if (text.length > 120_000) throw new InvalidAIDocument("Tài liệu chứa quá nhiều chữ. Hãy chia thành các tệp nhỏ hơn.");
  return text;
}
