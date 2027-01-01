import { defaultGuide } from "@/lib/chat-guide";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import { askAI } from "@/lib/ai-provider";
import { acceptChatRequest, takeChatModelRequest } from "@/lib/ai-store";
import { readConversation, signConversation } from "@/lib/ai-chat-session";
import { clearTabChat, readTabChat, saveTabChat, type ChatDisplayMessage } from "@/lib/chat-tab-storage";
import { listProducts } from "@/lib/data";
import { findAIDocumentExcerpts } from "@/lib/ai-documents";
import { demoProducts } from "@/lib/seed";

vi.mock("@/lib/data", () => ({ listProducts: vi.fn() }));
vi.mock("@/lib/ai-documents", () => ({ findAIDocumentExcerpts: vi.fn() }));
vi.mock("@/lib/community-data", () => ({ communityFeed: async () => [] }));
vi.mock("@/lib/site-content-data", async (original) => {
  const { resolveSiteContent } = await original<typeof import("@/lib/site-content-data")>();
  return { readSections: async (keys: Parameters<typeof resolveSiteContent>[0][]) =>
    Object.fromEntries(keys.map(key => [key, resolveSiteContent(key)])) };
});
let guide=defaultGuide;
vi.mock("@/lib/ai-store", () => ({
  readAISettings: async () => ({ provider: "deepseek", chat_guide: guide, chat_enabled: true, revision: 1, capabilities: { chatJSON: false } }),
  decryptAIKey: () => "fixture", acceptChatRequest: vi.fn(), takeChatModelRequest: vi.fn(), recordUnanswered: async () => {},
  usageWindows: () => ({ day: Math.floor(Date.now() / 1000), session: Math.floor(Date.now() / 1000) }),
}));
vi.mock("@/lib/ai-provider", async (original) => ({ ...await original<typeof import("@/lib/ai-provider")>(), askAI: vi.fn() }));

type ResponseBody = { actions?:{type:string;label?:string}[]; summary?:string; consultationProduct?:{code:string}; answer?: string; error?: string; proof?: string; conversation?: string; contextReset?: boolean; needsContact?: boolean;
  sources?: { href?: string }[] };

function visitor() {
  let session: string | undefined;
  let context: string | undefined;
  const history: { role: "user" | "assistant"; content: string; proof?: string }[] = [];
  const send = async (content: string, options: { invitation?:string; pageProductSlug?:string; token?: string; newContext?: boolean; cookie?: string; submitted?: boolean; withHistory?: boolean } = {}) => {
    const cookie = options.cookie ?? session;
    const response = await POST(new Request("https://og.example.invalid/api/chat", { method: "POST",
      headers: { "Content-Type": "application/json", ...(cookie ? { cookie: `og_ai_session=${cookie}` } : {}) },
      body: JSON.stringify({ submitted:options.submitted, invitation:options.invitation, pageProductSlug:options.pageProductSlug, messages: [...(options.withHistory ? history.slice(-10) : []), { role: "user", content }],
        conversation: options.newContext ? undefined : options.token ?? context }) }));
    session = response.headers.get("set-cookie")?.match(/og_ai_session=([^;]+)/)?.[1] ?? cookie;
    const body = await response.json() as ResponseBody;
    if (response.ok) {
      context = body.conversation;
      if (body.answer) history.push({ role: "user", content }, { role: "assistant", content: body.answer, proof: body.proof });
    }
    return { ...body, status: response.status, state: session ? readConversation(session, context) : undefined };
  };
  return { send, token: () => context, session: () => session };
}

beforeEach(() => {
  guide=defaultGuide;
  vi.stubEnv("OG_AI_ENCRYPTION_KEY", Buffer.alloc(32, 9).toString("base64"));
  vi.mocked(listProducts).mockResolvedValue(demoProducts);
  vi.mocked(findAIDocumentExcerpts).mockResolvedValue([]);
  vi.mocked(acceptChatRequest).mockResolvedValue(true);
  vi.mocked(takeChatModelRequest).mockResolvedValue(true);
  vi.mocked(askAI).mockResolvedValue('{"status":"contact"}');
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

describe("Organic Green conversations", () => {
  it("accepts a day count in response to a proactive animal prompt",async()=>{
    const {send}=visitor();
    const result=await send("10",{invitation:"Đàn gà bao nhiêu ngày tuổi rồi? Mình giúp chọn cám nhé."});
    expect(result.state?.species?.key).toBe("ga");
    expect(result.state?.age?.value).toBe(10);
    expect(result.sources?.some(s=>s.href==="/san-pham/win-54")).toBe(true);
    expect(askAI).not.toHaveBeenCalled();
  });
  it.each(["gà", "lợn", "vịt"])("guides the visitor from a page suggestion to %s feed without a model call", async animal=>{
    const {send}=visitor();
    const result=await send("Chọn thức ăn cho "+animal);
    expect(result.answer).toContain("ngày tuổi");
    expect(result.needsContact).toBe(false);
    expect(askAI).not.toHaveBeenCalled();
  });
  it("checks the current product on the server and lets explicit codes win",async()=>{
    const {send}=visitor();
    await send("1101S");
    const page={pageProductSlug:"win-54"};
    const result=await send("Bao này giá bao nhiêu?",page);
    expect(result.consultationProduct?.code).toBe("WIN54");
    expect(result.actions).toContainEqual({type:"REQUEST_CALLBACK"});
    expect((await send("Giá 1101S",page)).consultationProduct?.code).toBe("1101S");
    expect((await send("bao này giá bao nhiêu",{pageProductSlug:"da-an"})).answer).toContain("không còn");
    expect((await send("bao này giá bao nhiêu",{pageProductSlug:"/abc"})).status).toBe(400);
  });
  it("compares only public labels and follows the displayed order",async()=>{
    const {send}=visitor();
    const first=await send("So sánh WIN54");
    expect(first.actions?.some(a=>a.label?.includes("So sánh WIN54"))).toBe(true);
    const result=await send("So sánh WIN54 và 1101S");
    expect(result.answer).toContain("Tập ăn");
    expect(result.sources).toHaveLength(2);
    const second=await send("Loại thứ hai giá bao nhiêu?");
    expect(second.consultationProduct?.code).toBe(result.state?.offered?.[1]);
    expect(askAI).not.toHaveBeenCalled();
  });
  it("prefers a matching FAQ to a provider call and avoids asking twice",async()=>{
    guide={...defaultGuide,invitation:"Chọn form để nhận báo giá nhé.",items:[{
      question:"Giá cám bao nhiêu?",answer:"Giá tùy khu vực.",aliases:"",enabled:true
    }]};
    const {send}=visitor();
    expect((await send("cám bn tiền")).answer).toContain(guide.invitation);
    expect((await send("xin giá")).answer).toBe("Giá tùy khu vực.");
    expect(askAI).not.toHaveBeenCalled();
    expect(takeChatModelRequest).not.toHaveBeenCalled();
  });
  it("uses the area answer once and avoids a second invitation after changing topics",async()=>{
    guide={...defaultGuide,items:[{question:"Có giao hàng tận nơi không?",answer:"Bạn ở khu vực nào?",aliases:"",enabled:true}]};
    const {send}=visitor();
    expect((await send("ship tận nơi k")).answer).toBe("Bạn ở khu vực nào?");
    expect((await send("Hà Nội")).answer).toContain("Để lại thông tin");
    expect((await send("Tôi muốn làm đại lý")).answer).not.toContain("Để lại thông tin");
    expect(askAI).not.toHaveBeenCalled();
  });
  it("keeps dated price checks for FAQ entries containing a price",async()=>{
    guide={...defaultGuide,items:[{question:"Giá 1101S",answer:"300.000 đồng",aliases:"",enabled:true}]};
    const {send}=visitor();
    expect((await send("Giá 1101S")).answer).not.toContain("300.000");
  });
  it("respects a refusal until a callback is explicitly requested",async()=>{
    const {send}=visitor();
    await send("mình chỉ tham khảo");
    expect((await send("giá 1101S")).answer).not.toContain("Để lại thông tin");
    expect((await send("gọi lại giúp mình")).answer).toContain("Để lại thông tin");
    expect((await send("xin báo giá",{submitted:true})).answer).not.toContain("Để lại thông tin");
  });
  it("retains an actionable summary and the selected product after thanks",async()=>{
    const {send}=visitor();
    for(const input of ["có cám cho lợn không","30 ngày","10 kg","100 con","Giá mã thứ hai bao nhiêu?"])await send(input);
    const thanks=await send("cảm ơn nhé");
    expect(thanks.summary).toMatch(/30 ngày[\s\S]*10 kg[\s\S]*100 con[\s\S]*1101S[\s\S]*Báo giá/);
    expect(thanks.consultationProduct?.code).toBe("1101S");
    const next=await send("còn gà 3 ngày");
    expect(next.summary).not.toMatch(/100 con|1101S/);
  });
  it("uses the herd size reply for a consultation instead of repeating the catalogue",async()=>{
    const {send}=visitor();
    await send("Heo 30 ngày tuổi");
    await send("10kg");
    const turn=await send("100 con");
    expect(turn.answer).toContain("100 con");
    expect(turn.answer).toContain("Để lại thông tin");
    expect(turn.state?.herd).toBe(100);
  });

  it.each(["Cho mình đặt mua 1101S", "Em muốn mua 1101S", "Bên mình gọi lại giúp em", "Em cần tư vấn", "Cho xin form tư vấn",
    "Cho mình xin báo giá", "0987000000"])(
    "guides a customer to the consultation form when they say %s", async question => {
      const { send } = visitor();
      const reply = await send(question);
      expect(reply.answer).toContain("bấm Để lại thông tin");
      expect(reply.sources).toEqual([]);
      expect(askAI).not.toHaveBeenCalled();
    });

  it("keeps one useful clarification and passes the chosen code to the quote form", async () => {
    const { send } = visitor();
    const needsWeight = await send("Heo 30 ngày tuổi");
    expect(needsWeight.answer).toContain("nặng khoảng bao nhiêu kg");
    expect(needsWeight.answer).not.toContain("Để lại thông tin");
    await send("Tầm 10 kg");
    const quote = await send("Giá mã thứ hai bao nhiêu?");
    expect(quote).toMatchObject({ needsContact: true, consultationProduct: { code: "1101S", slug: "1101s" } });
    expect(quote.answer).toContain("bấm Để lại thông tin");
    expect(askAI).not.toHaveBeenCalled();
  });

  it("gives the hotline directly when the customer asks for it", async () => {
    const { send } = visitor();
    const reply = await send("Cho mình xin số điện thoại tư vấn");
    expect(reply.answer).toContain("Hotline");
    expect(reply.answer).not.toContain("Để lại thông tin");
    expect(reply.sources?.some(({ href }) => href?.startsWith("tel:"))).toBe(true);
    expect(askAI).not.toHaveBeenCalled();
  });

  it.each(["có các thức ăn nào cho lợn", "Có các sản phẩm nào cho lợn", "ben minh co cac loai cam nao cho lon", "có thức ăn cho lơn k"])(
    "lists the products for %s, then uses both age and weight to select", async question => {
      const { send } = visitor();
      const catalogue = await send(question);
      expect(catalogue.answer).toContain("8 mã");
      expect(catalogue.state?.offered).toHaveLength(3);
      expect(catalogue.sources?.some(({ href }) => href?.includes("vatnuoi=heo"))).toBe(true);
      const age = await send("30 ngày tuổi");
      expect(age.answer).toMatch(/BABY[\s\S]*1101S[\s\S]*nặng khoảng bao nhiêu kg/);
      expect(age.answer).not.toContain("102A");
      const weight = await send("tầm 10kg");
      expect(weight.state).toMatchObject({ species: { key: "heo" }, age: { value: 30, unit: "day" }, weight: 10 });
      expect(weight.state?.offered?.slice(0, 2)).toEqual(["BABY", "1101S"]);
      expect((await send("mã thứ hai giá bao nhiêu?")).answer).toContain("giá bán đang áp dụng cho 1101S");
      expect(askAI).not.toHaveBeenCalled();
    });

  it.each([
    { name: "explicit age in a whole sentence", input: "Heo được 30 ngày tuổi", age: 30 },
    { name: "age without accents", input: "30 ngay", age: 30 },
    { name: "conversion from weeks", input: "4 tuần tuổi", age: 28 },
  ])("keeps the species with $name", async ({ input, age }) => {
    const { send } = visitor();
    await send("Có các sản phẩm nào cho lợn?");
    const turn = await send(input);
    expect(turn.state).toMatchObject({ species: { key: "heo" }, age: { value: age, unit: "day" } });
    expect(turn.answer).toContain("1101S");
  });

  it.each([["tầm 10kg", 10], ["9500 gam", 9.5], ["9,5 kg", 9.5], ["10", 10]] as const)(
    "uses %s as a weight when asked for the weight", async (input, weight) => {
      const { send } = visitor();
      await send("Heo 30 ngày tuổi");
      expect((await send(input)).state).toMatchObject({ age: { value: 30 }, weight });
    });

  it("does not confuse a 30 kg product with 30 days or a count of animals", async () => {
    const { send } = visitor();
    const count = await send("Heo 100 con nên dùng loại nào?");
    expect(count.state?.weight).toBeUndefined();
    expect(count.answer).toContain("bao nhiêu ngày tuổi");
    const age = await send("30");
    expect(age.state?.weight).toBeUndefined();
    expect(age.answer).not.toContain("102A");
    expect((await send("nặng 32 kg")).answer).toContain("102A");
  });

  it("updates separate facts on correction and discards facts for a different animal", async () => {
    const { send } = visitor();
    await send("Lợn 30 ngày tuổi");
    await send("10 kg");
    const correction = await send("À nhầm, 16 kg");
    expect(correction.state).toMatchObject({ age: { value: 30 }, weight: 16 });
    expect(correction.state?.offered).not.toContain("BABY");
    await send("mã thứ nhất");
    const change = await send("Thế gà 20 ngày dùng gì?");
    expect(change.state).toMatchObject({ species: { key: "ga" }, age: { value: 20 }, offered: ["WIN55"] });
    expect(change.state?.code).toBeUndefined();
    expect(change.state?.weight).toBeUndefined();
  });

  it("does not carry facts from a duck to a muscovy duck", async () => {
    const { send } = visitor();
    await send("Vịt 16 ngày tuổi");
    const change = await send("Còn ngan con thì sao?");
    expect(change.state?.species?.label).toBe("ngan");
    expect(change.state?.age).toBeUndefined();
  });

  it("continues after a hotline question and a thank-you", async () => {
    const { send } = visitor();
    await send("Lợn 30 ngày tuổi");
    expect((await send("xin số đt")).answer).toContain("Hotline");
    expect((await send("cảm ơn nhé")).answer).toBe("Rất vui được hỗ trợ bạn!");
    const last = await send("tầm 10kg");
    expect(last.state).toMatchObject({ species: { key: "heo" }, age: { value: 30 }, weight: 10 });
  });

  it("asks specifically about weaning when appropriate and accepts a short answer", async () => {
    const { send } = visitor();
    await send("Heo 30 ngày tuổi");
    expect((await send("tầm 10 kg")).answer).toContain("còn tập ăn hay đã cai sữa rồi?");
    const weaned = await send("rồi");
    expect(weaned.state).toMatchObject({ stage: "sau cai sua", weight: 10, offered: ["1102S+"] });
  });

  it("lists a useful shortlist when asked for alternatives to a previously selected SKU", async () => {
    const { send } = visitor();
    await send("1101S");
    const reply = await send("Có mã khác không?");
    expect(reply.state?.code).toBeUndefined();
    expect(reply.state?.offered?.length).toBeGreaterThan(1);
    expect(reply.state?.offered).not.toContain("1101S");
  });

  it("answers who a referenced code is for without returning the catalogue", async () => {
    const { send } = visitor();
    await send("1101S");
    expect((await send("mã đó dùng cho con gì?")).answer).toContain("1101S");
    const use = await send("cái đó dùng cho gà được không?");
    expect(use.answer).toContain("Trang sản phẩm chưa ghi mã này dùng cho gà");
    expect(use.state?.code).toBe("1101S");
    expect(askAI).not.toHaveBeenCalled();
  });

  it("handles an ordinal, then helps choose without locking onto that SKU", async () => {
    const { send } = visitor();
    await send("Có thức ăn nào cho heo?");
    const age = await send("30 ngày tuổi");
    expect(age.state?.offered).toEqual(["BABY", "1101S"]);
    expect((await send("còn cái thứ hai thì sao?")).answer).toContain("1101S");
    const choice = await send("vậy nên chọn cám nào?");
    expect(choice.state?.code).toBeUndefined();
    expect(choice.answer).toContain("30 ngày tuổi");
    expect(choice.answer).toContain("nặng khoảng bao nhiêu kg");
  });

  it("accepts a number with Vietnamese filler and does not repeat a question the customer cannot answer", async () => {
    const { send } = visitor();
    await send("Heo nên ăn gì?");
    const unknown = await send("dạ em không rõ");
    expect(unknown.answer).toContain("nặng khoảng bao nhiêu kg");
    expect(unknown.answer).not.toContain("bao nhiêu ngày tuổi");
    const weight = await send("dạ, tầm 10");
    expect(weight.state).toMatchObject({ species: { key: "heo" }, weight: 10 });
    expect(weight.answer).toContain("10 kg");
  });

  it("tries another useful fact when neither age nor weight is known", async () => {
    const { send } = visitor();
    await send("Heo nên ăn gì?");
    await send("em không nhớ tuổi");
    const reply = await send("em chưa cân được");
    expect(reply.answer).toContain("còn tập ăn hay đã cai sữa rồi?");
    expect(reply.answer).not.toMatch(/bao nhiêu (?:ngày tuổi|kg)/);
    const later = await send("tầm 30 ngày tuổi");
    expect(later.state).toMatchObject({ age: { value: 30 }, skipped: ["weight"] });
  });

  it("interprets a short species switch using the current task", async () => {
    const { send } = visitor();
    await send("Có các loại cám nào cho heo?");
    const reply = await send("còn gà thì sao?");
    expect(reply.answer).toMatch(/mã thức ăn cho gà/);
    expect(reply.state).toMatchObject({ species: { key: "ga" }, goal: "browse" });
    expect(askAI).not.toHaveBeenCalled();
  });

  it("understands a different phone platform as a follow-up to installation", async () => {
    const { send } = visitor();
    expect((await send("Cài Organic Green trên Android như thế nào?", { withHistory: true })).answer).toContain("Android");
    const reply = await send("còn iPhone thì sao?", { withHistory: true });
    expect(reply.answer).toContain("Safari");
    expect(reply.sources?.map(({ href }) => href)).toEqual(["/tai-ve#ios-heading"]);
    expect(askAI).not.toHaveBeenCalled();
  });

  it("retrieves a relevant passage for a short support follow-up", async () => {
    const { send } = visitor();
    const text = "Nếu bao bị rách lúc giao, hãy chụp ảnh bao rồi gửi ảnh cho đội tư vấn.";
    vi.mocked(findAIDocumentExcerpts).mockImplementation(async terms =>
      terms.has("rach") ? [{ title: "Hỗ trợ nhận hàng", excerpt: text }] : []);
    vi.mocked(askAI).mockImplementation(async (_settings, _key, { system }) => {
      const resources = JSON.parse(system.split(". DỮ LIỆU: ").at(-1)!);
      const source = resources.find(({ title }: { title: string }) => title === "Hỗ trợ nhận hàng");
      return source ? JSON.stringify({ status: "answered", answer: "Bạn gửi ảnh bao rách cho đội tư vấn nhé.",
        evidence: [{ id: source.number, quote: text }] }) : '{"status":"contact"}';
    });
    await send("Bao bị rách lúc giao thì làm thế nào?", { withHistory: true });
    const reply = await send("vậy gửi cho ai?", { withHistory: true });
    expect(reply).toMatchObject({ answer: "Bạn gửi ảnh bao rách cho đội tư vấn nhé.", needsContact: false });
    const unrelated = await send("vậy mấy giờ mở cửa?", { withHistory: true });
    expect(unrelated.needsContact).toBe(true);
  });

  it("asks which SKU when the user refers to one of several suggestions", async () => {
    const { send } = visitor();
    await send("Heo 30 ngày tuổi");
    const followUp = await send("Loại đó giá bao nhiêu?");
    expect(followUp.state?.pending).toBe("code");
    expect(followUp.answer).toContain("mã nào");
    expect((await send("mã thứ hai")).answer).toContain("giá bán đang áp dụng cho 1101S");
    expect(askAI).not.toHaveBeenCalled();
  });

  it("does not recommend a SKU hidden after the shortlist was sent", async () => {
    const { send } = visitor();
    const age = await send("Heo 30 ngày tuổi");
    const hidden = age.state!.offered![1];
    vi.mocked(listProducts).mockResolvedValue(demoProducts.map(item => item.code === hidden ? { ...item, status: "hidden" } : item));
    const later = await send("mã thứ hai giá bao nhiêu?");
    expect(later.answer).toContain("không còn trong danh mục công khai");
    expect(later.state?.code).toBeUndefined();
    expect(askAI).not.toHaveBeenCalled();
  });

  it("answers a product selection with the current feed stage after another topic", async () => {
    const { send } = visitor();
    await send("Gà nên ăn gì?");
    await send("xin số đt");
    expect((await send("mới nở")).state?.offered).toEqual(["WIN54"]);
  });

  it("uses the specific age on the label even when the customer says gà con", async () => {
    const { send } = visitor();
    await send("Có cám nào cho gà?");
    expect((await send("Gà con 20 ngày tuổi")).state?.offered).toEqual(["WIN55"]);
  });

  it("does not invent feed for a species that has no published match", async () => {
    const { send } = visitor();
    await send("Heo 30 ngày tuổi");
    const followUp = await send("có thức ăn cho thỏ không?");
    expect(followUp.answer).toContain("chưa có sản phẩm thức ăn cho thỏ");
    expect(followUp.needsContact).toBe(true);
    expect(followUp.state?.age).toBeUndefined();
  });

  it("does not use a bag's net weight as the animal's eligibility", async () => {
    const { send } = visitor();
    vi.mocked(listProducts).mockResolvedValue(demoProducts.map(item => item.code === "102A" ? { ...item,
      name: "Thức ăn hỗn hợp", stage: null, summary: "Bao 10 kg", details: "Khối lượng tịnh 10 kg." } : item));
    await send("Có thức ăn nào cho lợn?");
    expect((await send("nặng 10kg")).state?.offered).not.toContain("102A");
  });

  it("resumes from the signed state alone as after a reload", async () => {
    const old = visitor();
    await old.send("Heo 30 ngày tuổi");
    const next = await visitor().send("10kg", { cookie: old.session(), token: old.token() });
    expect(next.state).toMatchObject({ species: { key: "heo" }, age: { value: 30 }, weight: 10 });
  });

  it("starts over with the same rate-limit cookie when the tab is reset", async () => {
    const { send } = visitor();
    await send("Heo 30 ngày tuổi");
    expect((await send("10kg", { newContext: true })).answer).toContain("Bạn đang nuôi con gì");
  });

  it.each(["tampered", "another session", "expired"])("ignores a %s token", async mode => {
    const old = visitor();
    await old.send("Heo 30 ngày tuổi");
    const token = mode === "expired" ? signConversation(old.session()!, { species: { label: "heo", key: "heo" } }, Date.now() - 86_400_100) :
      mode === "tampered" ? old.token()!.replace(/^[\w-]/, "X") : old.token();
    const first = await visitor().send("10kg", { cookie: mode === "another session" ? undefined : old.session(), token });
    expect(first.contextReset).toBe(true);
    expect(first.state?.species).toBeUndefined();
  });

  it.each(["request limit", "model limit", "provider error"])("keeps the conversation for a retry after a %s", async kind => {
    const dialog = visitor();
    await dialog.send("Heo 30 ngày tuổi");
    const before = dialog.token();
    if (kind === "request limit") vi.mocked(acceptChatRequest).mockResolvedValueOnce(false);
    if (kind === "model limit") vi.mocked(takeChatModelRequest).mockResolvedValueOnce(false);
    if (kind === "provider error") vi.mocked(askAI).mockRejectedValueOnce(new Error("mock timeout"));
    const error = await dialog.send("Có giao hàng miễn phí không?");
    expect(error.status).toBe(kind === "provider error" ? 503 : 429);
    expect(dialog.token()).toBe(before);
    expect((await dialog.send("tầm 10kg")).state).toMatchObject({ species: { key: "heo" }, weight: 10 });
  });

  it("resolves a SKU before checking an approved dated price document", async () => {
    const { send } = visitor();
    await send("Heo 30 ngày tuổi");
    const date = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const quote = `Giá áp dụng ngày ${date}: 1101S có giá bán 300.000 đồng.`;
    vi.mocked(findAIDocumentExcerpts).mockResolvedValue([{ title: "Bảng giá 1101S", excerpt: quote }]);
    vi.mocked(askAI).mockImplementation(async (_settings, _key, { system }) => {
      const resources = JSON.parse(system.split(". DỮ LIỆU: ").at(-1)!);
      const source = resources.find(({ kind, title }: { kind: string; title: string }) => kind === "document" && title === "Bảng giá 1101S");
      return JSON.stringify({ status: "answered", answer: quote, evidence: [{ id: source.number, quote }] });
    });
    expect((await send("Mã thứ hai báo giá bao nhiêu?")).answer).toContain("300.000 đồng");
  });
});

it("masks restored chat text, clears stale proofs, expires after 24 hours and can reset", () => {
  const map = new Map<string, string>();
  const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => map.set(key, value),
    removeItem: (key: string) => map.delete(key) } as unknown as Storage;
  const messages: ChatDisplayMessage[] = [{ role: "user", content: "Số của em 0901234567 và mail farm@example.invalid" },
    { role: "assistant", content: "Đã hiểu.", proof: "old-proof" }];
  const now = 1_000_000;
  const expires = saveTabChat(storage, messages, "signed", undefined, now);
  const restored = readTabChat(storage, now + 1000);
  expect(restored?.messages[0].content).toBe("Số của em [số điện thoại] và mail [email]");
  expect(restored?.conversation).toBe("signed");
  expect(readTabChat(storage, expires)).toBeUndefined();
  saveTabChat(storage, messages, "signed", undefined, now);
  clearTabChat(storage);
  expect(readTabChat(storage, now)).toBeUndefined();
});
