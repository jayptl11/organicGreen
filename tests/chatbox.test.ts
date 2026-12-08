import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoProducts } from "@/lib/seed";
import { chatIntent, chatQuestion, matchedProductCodes, namedSpecies, normalizeChatGreeting, overview } from "@/lib/ai-chat-query";
import { chatTypingNormalizer } from "@/lib/ai-chat-typing";
import { groundedReply, hasCurrentPriceEvidence, parseModelReply, type ChatResource } from "@/lib/ai-chat-evidence";
import { chatBuckets, chatReplyValid, maskChatIdentifiers, readChatInput, signChatReply, trustedChatHistory } from "@/lib/ai-chat-session";
import { readDocumentInWorker, readDocumentText } from "@/lib/ai-document-text";

describe("Vietnamese chat questions", () => {
  it.each([
    ["Gà lớn ăn gì?", "ga"], ["ga lớn ăn gi", "ga"], ["ga lon an j", "ga"], ["Vịt lớn dùng cám nào?", "ngan-vit"],
    ["Thức ăn bổ sung cho gà", "ga"], ["Thuc an bo sung cho ga", "ga"], ["Cách ngăn ngừa bệnh cho gà", "ga"],
    ["cach ngan ngua benh cho ga", "ga"], ["Ngàn con gà nuôi thế nào?", "ga"], ["Gà ngắn ngày", "ga"],
    ["Mùa mưa nuôi gà", "ga"], ["Lợn con", "heo"], ["lon con", "heo"], ["heo", "heo"], ["ngan", "ngan-vit"],
    ["VITT con", "ngan-vit"], ["vitj con", "ngan-vit"], ["gaf con", "ga"], ["bo", "trau-bo"], ["Trâu ạ", "trau-bo"], ["gà conn", "ga"], ["GAA", "ga"],
    ["chim bồ câu", "bồ câu"], ["Có thức ăn cho bo cau không?", "bồ câu"], ["cám cho chó", "chó"], ["dúi", "dúi"],
    ["có thức ăn cho chimm cò j k", "chim"], ["có cám cho chimm canh k", "chim cảnh"], ["cám cho mèoo", "mèo"],
    ["ngann ngua benh cho ga", "ga"],
    ["Hỗ trợ ngăn chặn", ""], ["Bổ sung vitamin", ""], ["mùa mưa", ""], ["mẹo sử dụng", ""],
    ["có thức ăn cho lơn k", "heo"], ["cám cho lọn con", "heo"], ["lơn ăn gì", "heo"],
    ["có cám cho vỉt không", ""], ["cho thức ăn vào máy trộn lớn", ""],
    ["nuôi trâu lớn", "trau-bo"], ["có cám cho cưu k", "cừu"],
  ])("recognizes the intended animal in %s", (input, expected) => {
    expect(namedSpecies(input).map(({ key, label }) => key ?? label).join(",")).toBe(expected);
  });

  it.each([
    ["hiện có con j", "catalogue"], ["bên mình bán cám cho con gì", "catalogue"], ["hien co san pham gi", "catalogue"],
    ["bên mình có gì ạ", "catalogue"], ["xem danh mục", "catalogue"], ["thức ăn gia cầm", "product"],
    ["gia suc dùng gì", "product"], ["Mùa mưa nuôi gà", "product"], ["Mình muốn mua thức ăn cho gà", "product"],
    ["1101S giá bao nhiêu", "price"], ["gia 1101s", "price"], ["1101S dùng cho con gì", "product"],
    ["1101S trộn thế nào?", "directions"], ["1101S cho ăn mấy lần", "directions"], ["xem tài liệu SOP", "knowledge"],
    ["Số điện thoại tư vấn", "contact"], ["Organic Green ở đâu", "contact"], ["Giới thiệu Organic Green", "company"],
  ])("routes %s", (input, expected) => expect(chatIntent(input)).toBe(expected));

  it.each([
    ["1101s", ["1101S"]], ["mã 1101", ["1101S"]], ["1101 là dành cho j", ["1101S"]], ["1102s+", ["1102S+"]],
    ["gt3 plus", ["GT3 PLUS"]], ["800 dành cho gì", ["800I", "800II"]], ["gà 100 con", []], ["1101 con gà", []],
    ["1101 kg", []], ["1101%", []], ["heo 1101 bao", []], ["gà 1101 ngày tuổi", []],
  ] as const)("keeps SKU and quantities separate for %s", (input, expected) => {
    expect(matchedProductCodes(input, demoProducts).items.map(({ code }) => code)).toEqual(expected);
  });

  it("carries a species across several replies and switches to a new one", () => {
    expect(chatQuestion("mới nở", ["gà", "10 ngày", "ok"], demoProducts).directFeed.map(({ code }) => code)).toEqual(["WIN54"]);
    expect(chatQuestion("vỗ béo", ["gà con"], demoProducts).directFeed.map(({ code }) => code)).toEqual(["GT3 PLUS"]);
    expect(chatQuestion("gà conn", [], demoProducts).directFeed.map(({ code }) => code)).toEqual(["WIN54"]);
    expect(chatQuestion("cho ăn mấy lần/ngày", ["gà", "10 ngày"], demoProducts).species?.key).toBe("ga");
    expect(chatQuestion("ga lớn ăn gì", [], demoProducts).clarifyAnimal).toBe(true);
    expect(chatQuestion("nên dùng loại nào", ["gà", "ok"], demoProducts).species?.key).toBe("ga");
    expect(chatQuestion("vịt con", ["gà con", "10 ngày"], demoProducts).species?.key).toBe("ngan-vit");
    expect(chatQuestion("thế giá bao nhiêu?", ["1101S", "ok"], demoProducts).codes.map(({ code }) => code)).toEqual(["1101S"]);
    expect(chatQuestion("thành phần", ["1101S"], demoProducts).codes.map(({ code }) => code)).toEqual(["1101S"]);
    expect(chatQuestion("gà hay vịt", [], demoProducts).names).toHaveLength(2);
  });

  it("builds the live overview and checks actual publication status", () => {
    const item = { ...demoProducts[0], name: "Thức ăn cho bồ câu", animal: "khac" as const, summary: "Cho bồ câu", id: "bird" };
    const initial = overview(demoProducts);
    expect(initial.answer).toContain("Ngan / vịt");
    expect(initial.sources.every(source => source.href?.startsWith("/san-pham?danhmuc=thuc-an"))).toBe(true);
    expect(overview([...demoProducts, { ...item, status: "hidden" }])).toEqual(initial);
    expect(overview([...demoProducts, { ...item, deleted_at: "2026-12-03" }])).toEqual(initial);
    expect(overview([...demoProducts, item]).answer).toContain("Khác · 1 mã");
    expect(chatQuestion("bồ câu", [], [...demoProducts, { ...item, status: "draft" }]).missingAnimal).toBe("bồ câu");
    expect(chatQuestion("bồ câu", [], [...demoProducts, item]).missingAnimal).toBeUndefined();
    expect(chatQuestion("gà", [], demoProducts).missingAnimal).toBeUndefined();
    expect(chatQuestion("chim", [], demoProducts).missingAnimal).toBe("chim");
  });

  it("keeps the animal in the latest message and checks the catalogue for a misspelled bird name", () => {
    const input = "có thức ăn cho chimm cò j k";
    const previous = ["có thức ăn cho bồ câu không?"];
    const result = chatQuestion(input, previous, demoProducts);
    expect(result.missingAnimal).toBe("chim");
    expect(result.context).toContain("chim cò");
    const birdFeed = { ...demoProducts[0], id: "qa-chim", animal: "khac" as const, name: "Thức ăn cho chim cảnh" };
    const withFeed = chatQuestion(input, previous, [...demoProducts, birdFeed]);
    expect(withFeed.missingAnimal).toBeUndefined();
    expect(withFeed.feeds).toContain(birdFeed);
  });

  it.each([
    ["co thucan cho chimm co j k", "product", "thuc an cho chim co gi khong"],
    ["Bên mình co cam cho vitj con hok?", "product", "vit con khong"],
    ["bên mình có sp gì vậy", "catalogue", "co san pham gi"],
    ["gias sp 1101S bnh tiền?", "price", "gia san pham 1101s bao nhieu tien"],
    ["sđt tư vấnn là j vậy?", "contact", "so dien thoai tu van la gi"],
    ["xin cachs dùng 1101S", "directions", "cach dung 1101s"],
    ["tài liệuu đổi trả khi giao hagn", "knowledge", "tai lieu doi tra khi giao hang"],
    ["baoo bị rachs thì có đc đổi k bạn?", "product", "bao bi rach thi co duoc doi khong ban"],
    ["bao quarn cám thế nào?", "product", "bao quan cam"],
  ] as const)("normalizes typing across the whole request: %s", (input, intent, key) => {
    const result = chatQuestion(input, [], demoProducts);
    expect(result.intent).toBe(intent);
    expect(result.key).toContain(key);
  });

  it("keeps recognized codes and quantities and leaves unclear spellings alone", () => {
    const read = chatTypingNormalizer(demoProducts, ["chim", "chó", "gà"]);
    expect(read("1101S giá 20 k, bao 2,5 kg, mã TG99X+ và BABY")).toBe("1101S giá 20 k, bao 2,5 kg, mã TG99X+ và BABY");
    expect(read("Cho anh hỏi zxxxh là từ gì?")).toContain("zxxxh");
    expect(chatQuestion("báoo giá 1101S bnh?", [], demoProducts).codes.map(item => item.code)).toEqual(["1101S"]);
  });

  it("uses nearby words to disambiguate a typo and also handles casual greetings", () => {
    const read = chatTypingNormalizer([], []);
    expect(read("giao hagn")).toBe("giao hàng");
    expect(read("thời hagn")).toBe("thời hạn");
    expect(read("hagn")).toBe("hagn");
    expect(normalizeChatGreeting("Hiii")).toBe("hi");
    expect(normalizeChatGreeting("cảm ơnn nhé")).toBe("cảm ơn nhé");
  });
});

describe("shared source and quantity checks", () => {
  const sources: ChatResource[] = [
    { number: 1, kind: "product", title: "1101S", code: "1101S", animal: "heo", excerpt: "1101S dành cho heo từ 7 ngày tuổi đến 20 kg." },
    { number: 2, kind: "product", title: "WIN54", code: "WIN54", animal: "ga", excerpt: "WIN54 dành cho gà trắng từ 1 đến 14 ngày tuổi." },
    { number: 3, kind: "contact", title: "Liên hệ", excerpt: "Hotline 0913194666." },
    { number: 4, kind: "document", title: "Bảng giá", excerpt: "Mã 1101S, giá bán 20.000 đồng áp dụng từ 01/12/2026 đến 31/12/2026." },
    { number: 5, kind: "document", title: "Nhãn 1101S", excerpt: "Hướng dẫn 1101S: Cho ăn 2 lần mỗi ngày." },
  ];
  const check = (question: string, answer: string, id: number, quote: string, records = sources, today = "2026-12-07") =>
    groundedReply({ status: "answered", answer, evidence: [{ id, quote }] }, chatQuestion(question, [], demoProducts), records, today);

  it("accepts a related quote and rejects invented or mismatched citations", () => {
    expect(check("1101S dành cho gì?", "1101S dành cho heo đến 20 kg.", 1, sources[0].excerpt)?.sources[0].title).toBe("1101S");
    expect(check("1101S dành cho gì?", "1101S dành cho heo đến 2 kg.", 1, sources[0].excerpt)).toBeNull();
    expect(check("1101S dùng cho gì?", "Dùng cho gà.", 2, sources[1].excerpt)).toBeNull();
    expect(check("Gà con dùng thức ăn gì?", "Dùng 1101S.", 1, sources[0].excerpt)).toBeNull();
    expect(check("1101S giá bao nhiêu?", "Giá 20.000 đồng.", 3, sources[2].excerpt)).toBeNull();
    expect(check("1101S dành cho gì?", "Dùng cho heo.", 1, "Thông tin không có trong tài liệu")).toBeNull();
    expect(check("1101S dành cho gì?", "Organic Green không có thức ăn cho heo.", 1, sources[0].excerpt)).toBeNull();
  });

  it("requires a matching currency, product and active validity window", () => {
    const note = sources[3].excerpt;
    expect(check("1101S giá bao nhiêu?", "Giá 20.000 đồng.", 1, sources[0].excerpt)).toBeNull();
    expect(check("1101S giá bao nhiêu?", "Giá 20.000 đồng.", 4, note)?.answer).toContain(note);
    expect(check("1101S giá bao nhiêu?", "Giá 20.000 đồng.", 4, note, sources, "2027-01-01")).toBeNull();
    expect(check("1101S giá bao nhiêu?", "Giá 20.000 đồng.", 4, note,
      [...sources, { number: 6, kind: "document", title: "Bảng giá khác", excerpt: note.replace("20.000", "50.000") }])).toBeNull();
    expect(check("1101S cho ăn mấy lần?", "Cho ăn 2 lần mỗi ngày.", 5, sources[4].excerpt)?.answer).toContain("2 lần");
    expect(check("1101S cho ăn mấy lần?", "Cho ăn 20 lần mỗi ngày.", 5, sources[4].excerpt)).toBeNull();
  });

  it("can skip the model when an exact SKU has no date-valid price source", () => {
    const question = chatQuestion("Giá bán 1101S hôm nay bao nhiêu tiền?", [], demoProducts);
    expect(hasCurrentPriceEvidence(question, sources.slice(0, 3), "2026-12-07")).toBe(false);
    expect(hasCurrentPriceEvidence(question, sources, "2027-01-01")).toBe(false);
    expect(hasCurrentPriceEvidence(question, sources, "2026-12-07")).toBe(true);
  });

  it("handles malformed and incomplete provider responses", () => {
    expect(parseModelReply("broken JSON")).toBeNull();
    expect(parseModelReply('{"status":"no_feed"}')).toBeNull();
    expect(parseModelReply('{"status":"answered","answer":"Có","evidence":[]}')).toBeNull();
    expect(parseModelReply('{"status":"clarify","field":"stage"}')).toEqual({ status: "clarify", field: "stage" });
  });
});

describe("chat request and history", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("binds every assistant reply to its correct session and question", () => {
    vi.stubEnv("OG_AI_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    const proof = signChatReply("session-1", "Gà", "Gà bao nhiêu ngày tuổi?");
    expect(chatReplyValid("session-1", "Gà", "Gà bao nhiêu ngày tuổi?", proof)).toBe(true);
    expect(chatReplyValid("session-1", "Gà", "Giá là 50k", proof)).toBe(false);
    expect(chatReplyValid("session-1", "Vịt", "Gà bao nhiêu ngày tuổi?", proof)).toBe(false);
    expect(chatReplyValid("session-2", "Gà", "Gà bao nhiêu ngày tuổi?", proof)).toBe(false);
    expect(chatReplyValid("session-1", "Gà", "Gà bao nhiêu ngày tuổi?", proof, Date.now() + 86400_000)).toBe(false);
    expect(trustedChatHistory("session-1", [{ role: "user", content: "Gà" }, { role: "assistant", content: "Không hợp lệ" },
      { role: "user", content: "Mới nở" }])).toEqual([{ role: "user", content: "Gà\nMới nở" }]);
  });

  it("ties two distinct sessions to the same trusted Vercel IP without storing it", () => {
    vi.stubEnv("OG_AI_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    vi.stubEnv("VERCEL", "1");
    const headers = new Headers({ "x-vercel-forwarded-for": "192.0.2.10", "x-forwarded-for": "203.0.113.8" });
    const first = chatBuckets(headers, "first");
    const second = chatBuckets(headers, "second");
    expect(first.session).not.toBe(second.session);
    expect(first.ip).toBe(second.ip);
    expect(first.ip).not.toContain("192.0.2.10");
    expect(first.ip).not.toBe(chatBuckets(new Headers({ "x-vercel-forwarded-for": "192.0.2.20" }), "first").ip);
  });

  it("redacts phone, email and links while preserving chat ages, dates and codes", () => {
    expect(maskChatIdentifiers("Gà 10 ngày 20 kg 1101S 2026-12-07, gọi 0913 194 666, qa@example.test, https://example.test/path"))
      .toBe("Gà 10 ngày 20 kg 1101S 2026-12-07, gọi [số điện thoại], [email], [đường dẫn]");
  });

  it("uses distinct responses for invalid input and oversize requests", async () => {
    const request = (value: unknown) => new Request("https://example.test/api/chat", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
    expect(await readChatInput(request({ messages: [{ role: "assistant", content: "Sai vai" }] }))).toMatchObject({ status: 400 });
    expect(await readChatInput(request({ messages: [{ role: "user", content: "a".repeat(1001) }] }))).toMatchObject({ status: 413 });
    expect(await readChatInput(request({ data: "x".repeat(65537) }))).toMatchObject({ status: 413 });
    expect(await readChatInput(request({ messages: [{ role: "user", content: "gà" }] }))).toMatchObject({ messages: [{ role: "user", content: "gà" }] });
  });
});

describe("document worker", () => {
  const require = createRequire(import.meta.url);
  const JSZip = createRequire(require.resolve("mammoth"))("jszip");

  it("extracts text from a valid PDF inside the worker", async () => {
    const stream = "BT /F1 14 Tf 30 80 Td (Organic Green PDF) Tj ET";
    const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 120] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
    let pdf = "%PDF-1.4\n";
    const offsets = objects.map((object, index) => {
      const offset = pdf.length;
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
      return `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\nstartxref\n${xref}\n%%EOF`;
    await expect(readDocumentText(new File([pdf], "fixture.pdf"))).resolves.toContain("Organic Green PDF");
  });

  it("extracts a small Word document in the worker", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Danh mục gà</w:t></w:r></w:p></w:body></w:document>');
    zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    const bytes = await zip.generateAsync({ type: "uint8array" });
    await expect(readDocumentText(new File([bytes], "qa.docx"))).resolves.toBe("Danh mục gà");
  });

  it("enforces the upload size, archive entry limit and worker deadline", async () => {
    await expect(readDocumentText(new File([new Uint8Array(5_000_000)], "qa.docx"))).rejects.toThrow(/5 MB/);
    const zip = new JSZip();
    for (let index = 0; index < 2001; index++) zip.file(`entry-${index}.txt`, "x");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    await expect(readDocumentInWorker(bytes, "docx")).rejects.toThrow(/2.000 mục/);
    await expect(readDocumentInWorker(new Uint8Array(), "pdf", 0)).rejects.toThrow(/quá thời gian/);
  });
});
