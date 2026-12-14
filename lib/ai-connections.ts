import type { AIProvider } from "./ai-config";

export const fluxModel = "@cf/black-forest-labs/flux-2-klein-4b";
export const imageModels = {
  cloudflare: [fluxModel],
  gemini: ["gemini-3.1-flash-image", "gemini-3.1-flash-lite-image"],
  openai: ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst"],
};
export type ConnectionProvider = AIProvider | "cloudflare";
export type AIConnection = { id: string; label: string; provider: ConnectionProvider; base_url: string; account_id: string; revision: number };
export type StoredConnection = AIConnection & { encrypted_key: string };
export type AvailableModel = { id: string; name: string; text: boolean; image: boolean };
export const modelIdPattern = /^[\w./:@+-]{1,160}$/;

export function canGenerateImage(provider: ConnectionProvider, model: string) {
  return (Object.hasOwn(imageModels, provider) ? imageModels[provider as keyof typeof imageModels] : []).includes(model);
}
