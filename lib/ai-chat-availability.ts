import { unstable_cache } from "next/cache";
import { readAISettings } from "./ai-store";
import { localDemo } from "./config";

export const chatAvailabilityTag = "og-chat-availability";

async function readChatEnabled() {
  const settings = await readAISettings();
  return { enabled: Boolean(settings?.chat_enabled), name: settings?.chat_guide?.name, greeting: settings?.chat_guide?.greeting };
}

const readCachedChatEnabled = unstable_cache(readChatEnabled, [chatAvailabilityTag, "greeting"], { tags: [chatAvailabilityTag], revalidate: 60 });

export function readChatAvailability() {
  return localDemo() ? readChatEnabled() : readCachedChatEnabled();
}
