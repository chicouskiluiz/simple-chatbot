import Dexie, { type EntityTable } from "dexie";

export type Role = "user" | "assistant";

export interface Chat {
  id: string;
  title: string;
  systemPrompt: string;
  model: string;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: string;
  chatId: string;
  role: Role;
  content: string;
  /** Bloco de raciocínio, quando o modelo devolve um separado da resposta. */
  thinking?: string;
  createdAt: number;
}

const db = new Dexie("simple-chatbot") as Dexie & {
  chats: EntityTable<Chat, "id">;
  messages: EntityTable<Message, "id">;
};

db.version(1).stores({
  chats: "id, updatedAt",
  messages: "id, chatId, createdAt, [chatId+createdAt]",
});

export { db };

export const DEFAULT_SYSTEM_PROMPT =
  "Você é um assistente prestativo. Responda de forma clara e direta.";

function newId() {
  return crypto.randomUUID();
}

export async function createChat(model: string, systemPrompt?: string): Promise<Chat> {
  const now = Date.now();
  const chat: Chat = {
    id: newId(),
    title: "Novo chat",
    systemPrompt: systemPrompt ?? DEFAULT_SYSTEM_PROMPT,
    model,
    createdAt: now,
    updatedAt: now,
  };
  await db.chats.add(chat);
  return chat;
}

export async function updateChat(chatId: string, changes: Partial<Chat>) {
  await db.chats.update(chatId, { ...changes, updatedAt: Date.now() });
}

export async function deleteChat(chatId: string) {
  await db.transaction("rw", db.chats, db.messages, async () => {
    await db.messages.where("chatId").equals(chatId).delete();
    await db.chats.delete(chatId);
  });
}

export async function addMessage(
  chatId: string,
  role: Role,
  content: string,
  thinking?: string,
): Promise<Message> {
  const message: Message = {
    id: newId(),
    chatId,
    role,
    content,
    thinking,
    createdAt: Date.now(),
  };
  await db.messages.add(message);
  await db.chats.update(chatId, { updatedAt: message.createdAt });
  return message;
}

export async function updateMessage(messageId: string, changes: Partial<Message>) {
  await db.messages.update(messageId, changes);
}

export async function deleteMessage(messageId: string) {
  await db.messages.delete(messageId);
}

/** Remove a mensagem e todas as posteriores do mesmo chat (usado ao reenviar). */
export async function deleteMessagesFrom(chatId: string, createdAt: number) {
  await db.messages
    .where("[chatId+createdAt]")
    .between([chatId, createdAt], [chatId, Dexie.maxKey])
    .delete();
}

/** Deriva um título curto a partir da primeira pergunta do usuário. */
export function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 40) return clean || "Novo chat";
  return `${clean.slice(0, 40).trimEnd()}…`;
}
