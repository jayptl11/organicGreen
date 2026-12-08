import type { ChatRecommendation } from "./ai-config";
import { aiSearchTokens, type chatQuestion } from "./ai-chat-query";
import { maskChatIdentifiers } from "./ai-chat-session";
import { postLabel, postPath } from "./community";
import { communityFeed } from "./community-data";
import { legacyArticlePath, legacyArticles } from "./legacy-articles";

type Question = ReturnType<typeof chatQuestion>;
const broadTerms = new Set(["bai", "viet", "kien", "cong", "dong", "nhat", "ky", "kinh", "nghiem", "tim", "xem", "doc", "ma", "den", "noi"]);
const index = (item: ChatRecommendation, body: string) => ({
  item,
  title: new Set(aiSearchTokens(item.title)),
  body: new Set(aiSearchTokens(body)),
});

const knowledge = legacyArticles.map(article => index({
  section: "knowledge", title: `${article.title} (${article.date})`, href: legacyArticlePath(article.slug),
}, article.body.replace(/<[^>]+>/g, " ")));

export async function chatArticleRecommendations(question: Question, query: Set<string>): Promise<ChatRecommendation[]> {
  if (!["product", "knowledge", "directions", "company"].includes(question.intent)) return [];

  const terms = [...query].filter(term => !broadTerms.has(term));
  if (!terms.length) return [];
  const posts = await communityFeed({ limit: 24 }).catch(() => []);
  const community = posts.map(post => index({ section: "community", title: maskChatIdentifiers(postLabel(post.content)),
    href: postPath(post.slug) }, post.content.body));
  const ranked = [...knowledge, ...community].map(entry => {
    const titleMatches = terms.filter(term => entry.title.has(term)).length;
    const topicMatches = terms.filter(term => entry.title.has(term) || entry.body.has(term)).length;
    const matchesProduct = question.codes.some(({ code }) => entry.title.has(code.toLowerCase()));
    return { item: entry.item, score: topicMatches >= 2 || matchesProduct ? titleMatches * 3 + topicMatches : 0 };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
  const minimum = (ranked[0]?.score ?? 0) * 0.6;
  return ranked.filter(({ score }) => score >= minimum).slice(0, 3).map(({ item }) => item);
}
