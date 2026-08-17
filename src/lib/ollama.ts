export interface OllamaModel {
  name: string;
  model: string;
  size: number;
  details?: {
    parameter_size?: string;
    quantization_level?: string;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatStreamChunk {
  message?: { role: string; content?: string; thinking?: string };
  done?: boolean;
  error?: string;
}

export interface StreamDelta {
  /** Texto novo da resposta visível. */
  content: string;
  /** Texto novo do bloco de raciocínio. */
  thinking: string;
}

function joinUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

export async function getVersion(baseUrl: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(joinUrl(baseUrl, "/api/version"), { signal });
  if (!res.ok) throw new Error(`Ollama respondeu ${res.status}`);
  const data = (await res.json()) as { version: string };
  return data.version;
}

export async function listModels(baseUrl: string, signal?: AbortSignal): Promise<OllamaModel[]> {
  const res = await fetch(joinUrl(baseUrl, "/api/tags"), { signal });
  if (!res.ok) throw new Error(`Ollama respondeu ${res.status}`);
  const data = (await res.json()) as { models?: OllamaModel[] };
  return data.models ?? [];
}

/**
 * Separa `<think>…</think>` do texto conforme ele chega.
 *
 * Modelos que expõem a capability `thinking` mandam o raciocínio num campo
 * próprio, mas vários emitem a tag no meio do conteúdo — e a tag pode ser
 * cortada entre dois chunks do stream, então o que sobra fica pendente.
 */
class ThinkTagSplitter {
  private buffer = "";
  private inside = false;

  push(text: string): StreamDelta {
    this.buffer += text;
    let content = "";
    let thinking = "";

    for (;;) {
      const tag = this.inside ? "</think>" : "<think>";
      const at = this.buffer.indexOf(tag);

      if (at === -1) {
        // Segura o final do buffer que ainda pode virar uma tag partida ao meio.
        const keep = partialTagLength(this.buffer, tag);
        const flushable = this.buffer.slice(0, this.buffer.length - keep);
        this.buffer = this.buffer.slice(this.buffer.length - keep);
        if (this.inside) thinking += flushable;
        else content += flushable;
        break;
      }

      const before = this.buffer.slice(0, at);
      if (this.inside) thinking += before;
      else content += before;
      this.buffer = this.buffer.slice(at + tag.length);
      this.inside = !this.inside;
    }

    return { content, thinking };
  }

  /** Devolve o que ficou pendente quando o stream termina. */
  flush(): StreamDelta {
    const rest = this.buffer;
    this.buffer = "";
    return this.inside ? { content: "", thinking: rest } : { content: rest, thinking: "" };
  }
}

/** Maior sufixo de `text` que é prefixo de `tag` (ex.: "…</thi" com tag "</think>"). */
function partialTagLength(text: string, tag: string) {
  const max = Math.min(text.length, tag.length - 1);
  for (let len = max; len > 0; len--) {
    if (tag.startsWith(text.slice(text.length - len))) return len;
  }
  return 0;
}

export async function streamChat(
  baseUrl: string,
  model: string,
  messages: ChatMessage[],
  onDelta: (delta: StreamDelta) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(joinUrl(baseUrl, "/api/chat"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail.trim() || `Ollama respondeu ${res.status}`);
  }
  if (!res.body) throw new Error("Resposta do Ollama veio sem corpo");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const splitter = new ThinkTagSplitter();
  let buffer = "";

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let chunk: ChatStreamChunk;
    try {
      chunk = JSON.parse(trimmed) as ChatStreamChunk;
    } catch {
      return; // Linha incompleta ou ruído: ignora.
    }

    if (chunk.error) throw new Error(chunk.error);

    const raw = chunk.message?.content ?? "";
    const delta = splitter.push(raw);
    const thinking = (chunk.message?.thinking ?? "") + delta.thinking;
    if (delta.content || thinking) onDelta({ content: delta.content, thinking });
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handleLine(line);
    }
    if (buffer) handleLine(buffer);

    const rest = splitter.flush();
    if (rest.content || rest.thinking) onDelta(rest);
  } finally {
    reader.cancel().catch(() => {});
  }
}
