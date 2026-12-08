import { unstable_cache } from "next/cache";
import { readAISettings } from "./ai-store";
import { localDemo } from "./config";

export const chatAvailabilityTag = "og-chat-availability";

async function readChatEnabled() {
  return Boolean((await readAISettings())?.chat_enabled);
}

const readCachedChatEnabled = unstable_cache(readChatEnabled, [chatAvailabilityTag], { tags: [chatAvailabilityTag], revalidate: 60 });

export function readChatAvailability() {
  return localDemo() ? readChatEnabled() : readCachedChatEnabled();
}
