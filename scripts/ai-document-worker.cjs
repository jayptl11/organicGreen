const { parentPort, workerData } = require("node:worker_threads");

const { validateZip } = require("./validate-zip.cjs");

async function readText(bytes, extension) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (extension === "docx") {
    await validateZip(buffer);
    const { extractRawText } = require("mammoth");
    return (await extractRawText({ buffer })).value;
  }
  if (!buffer.subarray(0, 1024).includes("%PDF-")) throw new Error("format");
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  try {
    if (pdf.numPages > 150) throw new Error("pdf_pages");
    return (await extractText(pdf, { mergePages: true })).text;
  } finally { await pdf.loadingTask.destroy(); }
}

readText(workerData.bytes, workerData.extension).then((text) => {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/[\t \f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  parentPort.postMessage(normalized.length > 120000 ? { error: "text_limit" } : { text: normalized });
}, (error) => {
  parentPort.postMessage({ error: ["zip_limit", "pdf_pages"].includes(error?.message) ? error.message : "format" });
});
