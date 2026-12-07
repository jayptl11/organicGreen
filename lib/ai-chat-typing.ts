import { dupeKey, type Product } from "./catalog";

const shorthand = new Map([
  ["j", "gì"], ["ji", "gì"], ["ko", "không"], ["kh", "không"], ["hk", "không"], ["hok", "không"], ["khum", "không"],
  ["hông", "không"], ["hổng", "không"],
  ["dc", "được"], ["bn", "bao nhiêu"], ["bnh", "bao nhiêu"], ["sp", "sản phẩm"], ["sdt", "số điện thoại"], ["dt", "điện thoại"], ["vs", "với"],
]);

const topicWords = [
  "thức ăn, chăn nuôi, cám, vật nuôi, bao bì, mã sản phẩm, mã lô, mã đánh dấu, nhãn, giai đoạn, mới nở, tập ăn, sau cai sữa, vỗ béo",
  "giá bán, giá tiền, giá bao nhiêu, đơn giá, báo giá, chiết khấu, khuyến mãi, đặt hàng, còn hàng, giao hàng, vận chuyển, phí giao hàng",
  "bao rách, đổi trả, nguyên vẹn, nhận hàng, gửi lại, chụp ảnh, tem nhãn, thời hạn, bảo quản, hạn sử dụng, bảo hành, thành phần, hàm lượng",
  "cách dùng, hướng dẫn, tài liệu, liều lượng, cân nặng, tuổi, nhiệt độ, số lượng, tin tức, liên hệ, số điện thoại, địa chỉ, tư vấn, đại lý",
  "thành viên, sứ mệnh, tầm nhìn, mã số thuế, cài ứng dụng, tải về, Android iPhone iPad Safari Chrome iOS app màn hình chính",
  "xin chào cảm ơn tạm biệt, hữu ích, đúng, sai, vẫn còn, anh chị em mình tôi bạn người shop, này kia nào thế vậy nha nhé nhỉ ơi hả nếu khi lúc rồi",
  "hi hello hey bye thanks thank you tks thx ok oke okay",
  "có không được hay hoặc về vì nên cần muốn xem hỏi thử dùng cho mua bán báo hết của một các những đang tại ở trong trên dưới ngày tuần tháng năm",
];

function oneEdit(first: string, second: string) {
  if (Math.abs(first.length - second.length) > 1) return false;
  const [shorter, longer] = first.length <= second.length ? [first, second] : [second, first];
  let index = 0;
  while (index < shorter.length && shorter[index] === longer[index]) index++;
  if (shorter.length !== longer.length) return shorter.slice(index) === longer.slice(index + 1);
  return first.slice(index + 1) === second.slice(index + 1) ||
    (first[index] === second[index + 1] && first[index + 1] === second[index] && first.slice(index + 2) === second.slice(index + 2));
}

function telexWord(word: string) {
  return word.replace(/[sfrxj]$/, "").replace(/aa|aw|ee|oo|ow|uw|dd/g, pair => pair[0]);
}

export function chatTypingNormalizer(products: Product[], animalNames: readonly string[], extraWords: Iterable<string> = []) {
  const vocabulary = new Map<string, string>();
  const neighbors = new Set<string>();
  const add = (text: string) => {
    let previous = "";
    for (const word of text.toLocaleLowerCase("vi").match(/\p{L}+/gu) ?? []) {
      const key = dupeKey(word);
      if (!vocabulary.has(key)) vocabulary.set(key, word);
      if (previous) neighbors.add(`${previous} ${key}`);
      previous = key;
    }
  };
  animalNames.forEach(add);
  topicWords.flatMap(line => line.split(",")).forEach(add);
  for (const product of products) {
    for (const value of [product.name, product.stage, product.group_name]) if (value) add(value);
  }
  for (const value of extraWords) add(value);
  const joinedPhrases = new Map(topicWords.flatMap(line => line.split(",")).map(phrase => phrase.trim())
    .filter(phrase => phrase.split(" ").length >= 2 && phrase.split(" ").length <= 3)
    .map(phrase => [dupeKey(phrase).replaceAll(" ", ""), phrase]));
  const codes = new Set(products.flatMap(({ code }) => code.toLowerCase().match(/[\p{L}\p{N}+]+/gu) ?? []));
  const similarWords = [...vocabulary.keys()].filter(word => word.length >= 3);

  return (text: string) => text.normalize("NFC").replace(/[\p{L}\p{N}+]+/gu, (word, offset: number, original: string) => {
    if (/[^\p{L}]/u.test(word) || codes.has(word.toLowerCase())) return word;
    const lower = word.toLocaleLowerCase("vi");
    const key = dupeKey(lower);
    if (key === "k" && /^(?:\s+(?:a|nha|nhe|nhi|ban|anh|chi))?[\s.?!…,:]*$/u.test(dupeKey(original.slice(offset + 1))) &&
      !/(?:\d|\b(?:ma|sku))\s*$/.test(dupeKey(original.slice(0, offset)))) return "không";
    const expanded = shorthand.get(lower.replaceAll("đ", "d"));
    if (expanded) return expanded;
    if (vocabulary.has(key) || /^[A-Z]{2,}$/.test(word)) return word;
    const phrase = joinedPhrases.get(key);
    if (phrase) return phrase;

    const shortened = lower.replace(/(\p{L})\1+/gu, "$1");
    const exact = vocabulary.get(dupeKey(shortened));
    if (shortened !== lower && exact) return shortened === dupeKey(shortened) ? shortened : exact;
    if (lower !== key || key.length < 3 || key.length > 24) return word;
    const telex = telexWord(key);
    if (telex !== key && vocabulary.has(telex)) return vocabulary.get(telex)!;
    const candidates = similarWords.filter(candidate => oneEdit(key, candidate));
    if (candidates.length === 1) return vocabulary.get(candidates[0])!;
    if (!candidates.length) return word;
    const previous = dupeKey(original.slice(0, offset)).match(/\b([a-z]+)\s+$/)?.[1];
    const next = dupeKey(original.slice(offset + word.length)).match(/^\s+([a-z]+)\b/)?.[1];
    const contextual = candidates.filter(candidate => neighbors.has(`${previous} ${candidate}`) || neighbors.has(`${candidate} ${next}`));
    return contextual.length === 1 ? vocabulary.get(contextual[0])! : word;
  });
}
