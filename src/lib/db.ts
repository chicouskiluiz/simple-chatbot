import Dexie, { type EntityTable } from "dexie";
import type { ChatStats } from "./ollama";

export type Role = "user" | "assistant";

export interface Chat {
  id: string;
  /** Vazio até a primeira mensagem; a UI mostra `chat.untitled` no lugar. */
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
  /** Desempenho da geração; ausente em respostas interrompidas e em mensagens antigas. */
  stats?: ChatStats;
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

function newId() {
  return crypto.randomUUID();
}

export async function createChat(model: string, systemPrompt: string): Promise<Chat> {
  const now = Date.now();
  const chat: Chat = {
    id: newId(),
    title: "",
    systemPrompt,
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
  extra?: { thinking?: string; stats?: ChatStats },
): Promise<Message> {
  const message: Message = {
    id: newId(),
    chatId,
    role,
    content,
    thinking: extra?.thinking,
    stats: extra?.stats,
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
  if (clean.length <= 40) return clean;
  return `${clean.slice(0, 40).trimEnd()}…`;
}
