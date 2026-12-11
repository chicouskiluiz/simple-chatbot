import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_CHAT_OPTIONS, type ChatOptions } from "../chat/chatOptions";
import type { ChatStats } from "../ollama/client";

export type Role = "user" | "assistant";

export interface Chat {
  id: string;
  title: string;
  systemPrompt: string;
  model: string;
  options?: ChatOptions;
  createdAt: number;
  updatedAt: number;
}

export interface Profile {
  id: string;
  name: string;
  systemPrompt: string;
  model: string;
  options?: ChatOptions;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: string;
  chatId: string;
  role: Role;
  content: string;
  thinking?: string;
  stats?: ChatStats;
  images?: Blob[];
  imagePrompt?: boolean;
  createdAt: number;
}

const db = new Dexie("simple-chatbot") as Dexie & {
  chats: EntityTable<Chat, "id">;
  messages: EntityTable<Message, "id">;
  profiles: EntityTable<Profile, "id">;
};

db.version(1).stores({
  chats: "id, updatedAt",
  messages: "id, chatId, createdAt, [chatId+createdAt]",
});

db.version(2).stores({
  profiles: "id, updatedAt",
});

export { db };

// crypto.randomUUID is secure-context only: it exists on localhost and https, and is
// undefined when the page is served over http to another machine on the LAN.
// getRandomValues has no such restriction, so the fallback is still a real random v4.
function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function createChat(
  model: string,
  systemPrompt: string,
  options: ChatOptions = DEFAULT_CHAT_OPTIONS,
): Promise<Chat> {
  const now = Date.now();
  const chat: Chat = {
    id: newId(),
    title: "",
    systemPrompt,
    model,
    options,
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
  extra?: { thinking?: string; stats?: ChatStats; images?: Blob[]; imagePrompt?: boolean },
): Promise<Message> {
  const message: Message = {
    id: newId(),
    chatId,
    role,
    content,
    thinking: extra?.thinking,
    stats: extra?.stats,
    images: extra?.images,
    imagePrompt: extra?.imagePrompt,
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

export async function deleteMessagesFrom(chatId: string, createdAt: number) {
  await db.messages
    .where("[chatId+createdAt]")
    .between([chatId, createdAt], [chatId, Dexie.maxKey])
    .delete();
}

export async function createProfile(
  name: string,
  model: string,
  systemPrompt: string,
  options: ChatOptions,
): Promise<Profile> {
  const now = Date.now();
  const profile: Profile = {
    id: newId(),
    name,
    systemPrompt,
    model,
    options,
    createdAt: now,
    updatedAt: now,
  };
  await db.profiles.add(profile);
  return profile;
}

export async function updateProfile(profileId: string, changes: Partial<Profile>) {
  await db.profiles.update(profileId, { ...changes, updatedAt: Date.now() });
}

export async function deleteProfile(profileId: string) {
  await db.profiles.delete(profileId);
}

export function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 40) return clean;
  return `${clean.slice(0, 40).trimEnd()}…`;
}
