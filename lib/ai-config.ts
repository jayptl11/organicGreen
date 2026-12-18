export const aiProviders = { openai: "OpenAI", gemini: "Gemini", claude: "Claude", deepseek: "DeepSeek", compatible: "API tương thích OpenAI" } as const;
export const deepSeekModels = { flash: "deepseek-flash", pro: "deepseek-v4-pro" } as const;
export const moderationModes = { off: "Tắt", suggest: "Chỉ ghi đề xuất", auto: "Tự công khai nội dung sạch" } as const;

export type AIProvider = keyof typeof aiProviders;
export type ModerationMode = keyof typeof moderationModes;
export type AICapabilities = { images: boolean; video: boolean; chatJSON?: boolean; commentModeration?: boolean };
export type AIConfiguration = {
  provider: AIProvider; model: string; base_url: string;
  capabilities: AICapabilities; chat_enabled: boolean; moderation_mode: ModerationMode;
  chat_daily_limit: number; moderation_daily_limit: number;
};
export type AISettingsView = AIConfiguration & { hasKey: boolean; revision: number; connection_id?: string | null };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type ChatSource = { title: string; href?: string };
export type ChatRecommendation = { title: string; href: string; section: "community" };
export type ChatPhone = { number: string; href: string };
export const aiDocumentMaxBytes = 5_000_000;
export const aiDocumentInlineMaxBytes = 4_000_000;
export const aiDocumentSizeError = "Chọn tệp có nội dung và dung lượng dưới 5 MB.";
export type AIDocument = { id: string; title: string; file_name: string; enabled: boolean; allow_public_posts?: boolean; created_at: string };
export type ReviewKind = "post" | "comment";
export type ReviewVerdict = "clean" | "spam" | "review" | "reject";

export function deepSeekCommentModeration(config: Pick<AIConfiguration, "provider" | "capabilities"> | null) {
  return config?.provider === "deepseek" && config.capabilities.commentModeration === true;
}

export function moderationModeFor(config: AIConfiguration | null, kind: ReviewKind): ModerationMode {
  return kind === "comment" && deepSeekCommentModeration(config) ? "auto" : config?.moderation_mode ?? "off";
}
export type AIReview = {
  subject_kind: ReviewKind; subject_id: string; revision: number; attempt: string; config_revision: number;
  provider: AIProvider; model: string; state: "running" | "complete" | "error";
  verdict: ReviewVerdict | null; reason: string | null; auto_applied: boolean; started_at: string;
};

export const defaultAISettings: AISettingsView = {
  provider: "gemini", model: "", base_url: "", capabilities: { images: false, video: false },
  hasKey: false, revision: 0, chat_enabled: false, moderation_mode: "off", chat_daily_limit: 200, moderation_daily_limit: 200,
};
