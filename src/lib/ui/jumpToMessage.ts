const FLASH_CLASSES = ["ring-2", "ring-zinc-500", "ring-offset-4", "ring-offset-zinc-950"];
const FLASH_MS = 1600;

export function jumpToMessage(messageId: string): boolean {
  const target = document.querySelector<HTMLElement>(
    `[data-message-id="${CSS.escape(messageId)}"]`,
  );
  if (!target) return false;

  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.add(...FLASH_CLASSES);
  window.setTimeout(() => target.classList.remove(...FLASH_CLASSES), FLASH_MS);
  return true;
}
