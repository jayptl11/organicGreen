import type { ChatDisplayMessage } from "./chat-tab-storage";

export type ChatHistorySession = { id: string; title: string; updated_at: string };
export type ChatHistoryPage = { sessions: ChatHistorySession[]; hasMore: boolean };
export type ChatHistoryDetail = { session: ChatHistorySession; messages: ChatDisplayMessage[]; before?: number };

export function chatHistoryPage(value: string | null) {
  return Math.max(1, Math.min(10000, Number.parseInt(value ?? "", 10) || 1));
}
