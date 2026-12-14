import type { Message } from "../db/database";

export function isImageAnswer(message: Message): boolean {
  return !!message.images?.length;
}

export function isImageOnly(message: Message): boolean {
  return !!message.imageOnly;
}

function isTextAnswer(message: Message): boolean {
  return message.role === "assistant" && !isImageOnly(message);
}

export function textHistory(messages: Message[]): Message[] {
  return messages
    .filter((m) => !isImageAnswer(m))
    .map((m) => (isImageOnly(m) ? { ...m, role: "user" as const } : m));
}

export interface TranscriptLabels {
  user: string;
  assistant: string;
}

export function sceneTranscript(
  messages: Message[],
  labels: TranscriptLabels,
  maxChars: number,
): string {
  const lines: string[] = [];
  let used = 0;

  for (const message of [...textHistory(messages)].reverse()) {
    const line = `${labels[message.role]}: ${message.content.trim()}`;
    if (lines.length > 0 && used + line.length > maxChars) break;
    lines.push(line);
    used += line.length;
  }

  return lines.reverse().join("\n\n");
}

export interface SceneRequestParts {
  chatInstructions: string;
  chatInstructionsHeading: string;
  conversationHeading: string;
  transcript: string;
  request: string;
}

export function sceneUserContent(parts: SceneRequestParts): string {
  const instructions = parts.chatInstructions.trim();
  const context = instructions ? `${parts.chatInstructionsHeading}\n${instructions}\n\n` : "";
  return `${context}${parts.conversationHeading}\n\n${parts.transcript}\n\n${parts.request}`;
}

export function isLastAnswer(messages: Message[], index: number): boolean {
  const message = messages[index];
  if (!message || !isTextAnswer(message)) return false;
  return messages.every((m, i) => i <= index || !isTextAnswer(m));
}

export function countAfter(messages: Message[], index: number): number {
  if (index < 0 || index >= messages.length) return 0;
  return messages.length - index - 1;
}

export function isUnansweredQuestion(messages: Message[], index: number): boolean {
  if (messages[index]?.role !== "user") return false;
  return index === messages.length - 1;
}
