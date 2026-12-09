const zipMaxBytes = 32 * 1024 * 1024;
const zipMaxEntries = 2000;

async function validateZip(buffer) {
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

module.exports = { validateZip };
