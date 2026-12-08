export function maskChatIdentifiers(input: string) {
  return input.normalize("NFC").replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f]/gu, "")
    .replace(/(?:\b(?:https?:\/\/|www\.)|\b(?:zalo\.me|m\.me|t\.me)\/)[^\s<>]+/giu, "[đường dẫn]")
    .replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/giu, "[email]")
    .replace(/\b(?:[a-z0-9-]+\.)+(?:com|vn|net|org|io|co|me|edu)\b(?:\/[^\s<>]*)?/giu, "[đường dẫn]")
    .replace(/\b(?:sb_secret_|sb_publishable_|sk-|ghp_|gho_)[\w-]{8,}\b|\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/gu, "[thông tin riêng]")
    .replace(/(?<![\p{L}\p{N}])(?:\+\d(?:[ ().-]*\d){7,14}|(?:0|84)(?:[ ().-]*\d){8,10}|\d{9,15})(?![\p{L}\p{N}])/gu, "[số điện thoại]");
}
