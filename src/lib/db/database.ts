import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_CHAT_OPTIONS, type ChatOptions } from "../chat/chatOptions";
import type { ImagePrompts } from "../image/prompt";
import type { ChatStats } from "../ollama/client";
import { newId } from "../storage/uuid";

export type Role = "user" | "assistant";

export interface Chat {
  id: string;
  title: string;
  systemPrompt: string;
  model: string;
  options?: ChatOptions;
  imagePrompts?: ImagePrompts;
  profileId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Profile {
  id: string;
  name: string;
  systemPrompt: string;
  model: string;
  options?: ChatOptions;
  imagePrompts?: ImagePrompts;
  createdAt: number;
  updatedAt: number;
}

export interface ImageGeneration {
  id: string;
  prompt: string;
  images: Blob[];
  createdAt: number;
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
  imageOnly?: boolean;
  imageGenerations?: ImageGeneration[];
  createdAt: number;
}

export interface StoredSetting {
  key: string;
  value: unknown;
}

const db = new Dexie("simple-chatbot") as Dexie & {
  chats: EntityTable<Chat, "id">;
  messages: EntityTable<Message, "id">;
  profiles: EntityTable<Profile, "id">;
  settings: EntityTable<StoredSetting, "key">;
};

db.version(1).stores({
  chats: "id, updatedAt",
  messages: "id, chatId, createdAt, [chatId+createdAt]",
});

db.version(2).stores({
  profiles: "id, updatedAt",
});

db.version(3).stores({
  settings: "key",
});

export { db };

export async function createChat(
  model: string,
  systemPrompt: string,
  options: ChatOptions = DEFAULT_CHAT_OPTIONS,
  profileId?: string,
  imagePrompts?: ImagePrompts,
): Promise<Chat> {
  const now = Date.now();
  const chat: Chat = {
    id: newId(),
    title: "",
    systemPrompt,
    model,
    options,
    imagePrompts,
    profileId,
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
  extra?: {
    thinking?: string;
    stats?: ChatStats;
    images?: Blob[];
    imagePrompt?: boolean;
    imageOnly?: boolean;
    imageGenerations?: ImageGeneration[];
  },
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
    imageOnly: extra?.imageOnly,
    imageGenerations: extra?.imageGenerations,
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

export async function messagesUpTo(chatId: string, messageId: string): Promise<Message[] | null> {
  const all = await db.messages.where("chatId").equals(chatId).sortBy("createdAt");
  const index = all.findIndex((m) => m.id === messageId);
  return index === -1 ? null : all.slice(0, index + 1);
}

export async function saveGeneration(messageId: string, generation: ImageGeneration) {
  await db.transaction("rw", db.messages, async () => {
    const message = await db.messages.get(messageId);
    if (!message) return;
    const current = message.imageGenerations ?? [];
    const exists = current.some((g) => g.id === generation.id);
    const next = exists
      ? current.map((g) => (g.id === generation.id ? generation : g))
      : [...current, generation];
    await db.messages.update(messageId, { imageGenerations: next });
  });
}

export async function removeGeneration(messageId: string, generationId: string) {
  await db.transaction("rw", db.messages, async () => {
    const message = await db.messages.get(messageId);
    if (!message?.imageGenerations) return;
    await db.messages.update(messageId, {
      imageGenerations: message.imageGenerations.filter((g) => g.id !== generationId),
    });
  });
}

export type RemovedImage = "image" | "generation" | "message";

export async function removeImage(
  messageId: string,
  index: number,
  generationId?: string,
): Promise<RemovedImage | null> {
  return db.transaction("rw", db.messages, async () => {
    const message = await db.messages.get(messageId);
    if (!message) return null;

    if (generationId === undefined) {
      const images = message.images ?? [];
      if (index < 0 || index >= images.length) return null;
      const rest = images.filter((_, i) => i !== index);
      if (rest.length === 0) {
        await db.messages.delete(messageId);
        return "message";
      }
      await db.messages.update(messageId, { images: rest });
      return "image";
    }

    const generations = message.imageGenerations ?? [];
    const generation = generations.find((g) => g.id === generationId);
    if (!generation || index < 0 || index >= generation.images.length) return null;
    const rest = generation.images.filter((_, i) => i !== index);
    await db.messages.update(messageId, {
      imageGenerations:
        rest.length === 0
          ? generations.filter((g) => g.id !== generationId)
          : generations.map((g) => (g.id === generationId ? { ...g, images: rest } : g)),
    });
    return rest.length === 0 ? "generation" : "image";
  });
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
  imagePrompts?: ImagePrompts,
): Promise<Profile> {
  const now = Date.now();
  const profile: Profile = {
    id: newId(),
    name,
    systemPrompt,
    model,
    options,
    imagePrompts,
    createdAt: now,
    updatedAt: now,
  };
  await db.profiles.add(profile);
  return profile;
}

export async function updateProfile(profileId: string, changes: Partial<Profile>) {
  await db.profiles.update(profileId, { ...changes, updatedAt: Date.now() });
}

export async function duplicateProfile(
  profileId: string,
  name: string,
): Promise<Profile | undefined> {
  return db.transaction("rw", db.profiles, async () => {
    const source = await db.profiles.get(profileId);
    if (!source) return undefined;
    const now = Date.now();
    const copy: Profile = { ...source, id: newId(), name, createdAt: now, updatedAt: now };
    await db.profiles.add(copy);
    return copy;
  });
}

export async function deleteProfile(profileId: string) {
  await db.profiles.delete(profileId);
}

export function titleFrom(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 40) return clean;
  return `${clean.slice(0, 40).trimEnd()}…`;
}
