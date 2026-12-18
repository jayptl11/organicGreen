import type { AIProvider } from "./ai-config";

export const fluxModel = "@cf/black-forest-labs/flux-2-klein-4b";
export const openRouterBaseURL = "https://openrouter.ai/api/v1";
const openRouterImageModels = [
  "google/gemini-3.1-flash-lite-image", "google/gemini-3.1-flash-image",
  "openai/gpt-image-2.5-flare", "openai/gpt-image-2.5-sunburst",
];
export const imageModels = {
  cloudflare: [fluxModel],
  gemini: ["gemini-3.1-flash-image", "gemini-3.1-flash-lite-image"],
  openai: ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst"],
};
export type ConnectionProvider = AIProvider | "cloudflare";
export type AIConnection = { id: string; label: string; provider: ConnectionProvider; base_url: string; account_id: string; revision: number };
export type StoredConnection = AIConnection & { encrypted_key: string };
export type AIConnectionView = AIConnection & { hasKey: boolean; keySuffix?: string; keyUnreadable?: boolean };
export type AvailableModel = { id: string; name: string; text: boolean; image: boolean; vision?: boolean };
export const modelIdPattern = /^[\w./:@+-]{1,160}$/;

type ConnectionTarget = Pick<AIConnection, "provider" | "base_url">;

export function isOpenRouter({ provider, base_url }: ConnectionTarget) {
  return provider === "compatible" && base_url.trim().replace(/\/+$/, "") === openRouterBaseURL;
}

export function supportsImageGeneration(connection: ConnectionTarget) {
  return isOpenRouter(connection) || Object.hasOwn(imageModels, connection.provider);
}

export function supportsVideoInput(connection: ConnectionTarget) {
  return connection.provider === "gemini" || isOpenRouter(connection);
}

export function canGenerateImage(connection: ConnectionTarget, model: string) {
  if (isOpenRouter(connection)) return openRouterImageModels.includes(model);
  const { provider } = connection;
  return (Object.hasOwn(imageModels, provider) ? imageModels[provider as keyof typeof imageModels] : []).includes(model);
}
