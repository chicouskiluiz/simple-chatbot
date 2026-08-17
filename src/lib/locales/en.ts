import type { Messages } from "./pt";

export const en: Messages = {
  "sidebar.newChat": "New chat",
  "sidebar.empty": "No chats yet.",
  "sidebar.rename": "Rename",
  "sidebar.delete": "Delete",
  "sidebar.deleteConfirm": 'Delete "{title}"?',
  "sidebar.offline": "Ollama offline",

  "chat.untitled": "New chat",
  "chat.emptyTitle": "Empty chat. Send the first message.",
  "chat.emptyHint": "This chat's system prompt can be adjusted in the button up there.",
  "chat.modelLabel": "Model for this chat",
  "chat.noModel": "No model",
  "chat.systemPrompt": "System prompt",
  "chat.systemPromptPlaceholder": "Instructions that apply to this chat only…",
  "chat.systemPromptHint": "Applies from the next message sent in this chat.",
  "chat.thinking": "Reasoning",
  "chat.regenerate": "Generate another answer",
  "chat.revert": "Go back to this message",
  "chat.revertConfirmOne": "Delete the message after this one?",
  "chat.revertConfirmOther": "Delete the {count} messages after this one?",

  "stats.show": "Show performance",
  "stats.title": "Performance",
  "stats.speed": "Speed",
  "stats.tokensPerSecond": "{value} tok/s",
  "stats.tokensIn": "Prompt tokens",
  "stats.tokensOut": "Generated tokens",
  "stats.total": "Total time",
  "stats.load": "Model load",
  "stats.promptEval": "Prompt processing",
  "stats.eval": "Response generation",
  "stats.reason": "Stop reason",
  "stats.model": "Model",
  "stats.context": "Context window",
  "stats.contextUsed": "{used} / {total}",
  "stats.percent": "{value}%",

  "composer.placeholder": "Send a message…",
  "composer.placeholderDisabled": "Configure Ollama to get started",
  "composer.send": "Send (Enter)",
  "composer.continue": "Continue",
  "composer.stop": "Stop generating",
  "composer.hint": "Enter sends · Shift+Enter adds a line break",

  "settings.title": "Settings",
  "settings.language": "Language",
  "settings.baseUrl": "Ollama address",
  "settings.test": "Test",
  "settings.connected": "Connected — Ollama {version}",
  "settings.defaultModel": "Default model",
  "settings.noModels": "No models found",
  "settings.defaultModelHint": "Used when creating a new chat. Each chat keeps the model you pick.",
  "settings.defaultSystemPrompt": "Default system prompt",

  "home.connectedOne": "Connected to {url} — 1 model available.",
  "home.connectedOther": "Connected to {url} — {count} models available.",
  "home.createFirst": "Create first chat",

  "common.cancel": "Cancel",
  "common.save": "Save",

  "prompt.default": "You are a helpful assistant. Answer clearly and to the point.",
  "prompt.continue":
    "Continue from where you left off, without repeating what was already said and without commenting on this instruction.",

  "error.unreachable":
    "Could not reach Ollama. Check the address, whether the service is up, and whether OLLAMA_ORIGINS allows this browser.",
  "error.status": "Ollama responded {status}",
  "error.empty": "Ollama's response had no body",
};
