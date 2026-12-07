const { parentPort, workerData } = require("node:worker_threads");

const zipMaxBytes = 32 * 1024 * 1024;
const zipMaxEntries = 2000;

async function validateWordArchive(buffer) {
  const yauzl = require("yauzl");
  if (buffer.length < 4 || buffer.readUInt32LE(0) !== 0x04034b50) throw new Error("format");
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true, strictFileNames: true }, (error, archive) => {
      if (error) return reject(error);
      const fail = (failure) => {
        archive.close();
        reject(failure);
      };
      if (archive.entryCount > zipMaxEntries) return fail(new Error("zip_limit"));
      let declared = 0;
      let expanded = 0;
      const paths = new Set();
      archive.once("error", fail);
      archive.once("end", resolve);
      archive.on("entry", (entry) => {
        if (paths.has(entry.fileName)) return fail(new Error("format"));
        paths.add(entry.fileName);
        declared += entry.uncompressedSize;
        if (declared > zipMaxBytes || paths.size > zipMaxEntries) return fail(new Error("zip_limit"));
        archive.openReadStream(entry, async (streamError, stream) => {
          if (streamError) return fail(streamError);
          try {
            for await (const chunk of stream) {
              expanded += chunk.length;
              if (expanded > zipMaxBytes) throw new Error("zip_limit");
            }
            archive.readEntry();
          } catch (failure) { fail(failure); }
        });
      });
      archive.readEntry();
    });
  });
}

async function readText(bytes, extension) {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (extension === "docx") {
    await validateWordArchive(buffer);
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
