import type { Message } from "./db";

export function isLastAnswer(messages: Message[], index: number): boolean {
  if (messages[index]?.role !== "assistant") return false;
  return messages.every((m, i) => i <= index || m.role !== "assistant");
}

export function countAfter(messages: Message[], index: number): number {
  if (index < 0 || index >= messages.length) return 0;
  return messages.length - index - 1;
}

export function isUnansweredQuestion(messages: Message[], index: number): boolean {
  if (messages[index]?.role !== "user") return false;
  return index === messages.length - 1;
}
