import type { ChatConversation, ChatField } from "./ai-chat-conversation";
import { askChatField } from "./ai-chat-feed";
import type { chatQuestion } from "./ai-chat-query";

export function clarifyChatTurn(requested: "animal" | "stage" | "code" | "question", state: ChatConversation,
  hints: ReturnType<typeof chatQuestion>) {
  if (!["product", "price", "directions"].includes(hints.intent)) return null;
  state.species ??= hints.species;
  const animal = state.species;
  const code = state.code ?? (hints.codes.length === 1 ? hints.codes[0].code : undefined);
  let field: ChatField | undefined;
  if (hints.intent === "price" || hints.intent === "directions" || requested === "code") field = code ? undefined : "code";
  else if (requested === "question" && !animal && !state.age && state.weight === undefined && !state.stage && !state.pending) return null;
  else if (code) return null;
  else if (!animal) field = "animal";
  else if (!state.age && (requested === "stage" || state.weight !== undefined)) field = "age";
  else if (state.weight === undefined) field = "weight";
  else if (!state.stage) field = "stage";
  if (!field || state.pending === field || state.skipped?.includes(field)) return null;
  state.pending = field;
  return askChatField(field, state);
}
