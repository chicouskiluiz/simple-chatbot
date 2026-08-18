export const pt = {
  "sidebar.newChat": "Novo chat",
  "sidebar.empty": "Nenhum chat ainda.",
  "sidebar.rename": "Renomear",
  "sidebar.delete": "Excluir",
  "sidebar.deleteConfirm": 'Excluir "{title}"?',
  "sidebar.offline": "Ollama offline",

  "chat.untitled": "Novo chat",
  "chat.emptyTitle": "Chat vazio. Mande a primeira mensagem.",
  "chat.emptyHint": "O system prompt deste chat pode ser ajustado no botão lá em cima.",
  "chat.modelLabel": "Modelo deste chat",
  "chat.noModel": "Sem modelo",
  "chat.systemPrompt": "System prompt",
  "chat.systemPromptPlaceholder": "Instruções que valem só para este chat…",
  "chat.systemPromptHint": "Vale a partir da próxima mensagem enviada neste chat.",
  "chat.thinking": "Raciocínio",
  "chat.regenerate": "Gerar outra resposta",
  "chat.revert": "Voltar para esta mensagem",
  "chat.revertConfirmOne": "Excluir a mensagem posterior a esta?",
  "chat.revertConfirmOther": "Excluir as {count} mensagens posteriores a esta?",
  "chat.edit": "Editar esta resposta",
  "chat.editHint": "Ctrl+Enter salva · Esc cancela",
  "chat.delete": "Excluir esta resposta",
  "chat.deleteConfirm": "Excluir esta resposta?",

  "stats.show": "Ver desempenho",
  "stats.title": "Desempenho",
  "stats.speed": "Velocidade",
  "stats.tokensPerSecond": "{value} tok/s",
  "stats.tokensIn": "Tokens do prompt",
  "stats.tokensOut": "Tokens gerados",
  "stats.total": "Tempo total",
  "stats.load": "Carregar modelo",
  "stats.promptEval": "Processar prompt",
  "stats.eval": "Gerar resposta",
  "stats.reason": "Fim da geração",
  "stats.model": "Modelo",
  "stats.context": "Janela de contexto",
  "stats.contextUsed": "{used} / {total}",
  "stats.percent": "{value}%",

  "composer.placeholder": "Envie uma mensagem…",
  "composer.placeholderDisabled": "Configure o Ollama para começar",
  "composer.send": "Enviar (Enter)",
  "composer.continue": "Continuar",
  "composer.stop": "Parar geração",
  "composer.hint": "Enter envia · Shift+Enter quebra linha",

  "settings.title": "Configurações",
  "settings.language": "Idioma",
  "settings.baseUrl": "Endereço do Ollama",
  "settings.test": "Testar",
  "settings.connected": "Conectado — Ollama {version}",
  "settings.defaultModel": "Modelo padrão",
  "settings.noModels": "Nenhum modelo encontrado",
  "settings.defaultModelHint": "Usado ao criar um chat novo. Cada chat guarda o modelo escolhido.",
  "settings.defaultSystemPrompt": "System prompt padrão",

  "home.connectedOne": "Conectado a {url} — 1 modelo disponível.",
  "home.connectedOther": "Conectado a {url} — {count} modelos disponíveis.",
  "home.createFirst": "Criar primeiro chat",

  "common.cancel": "Cancelar",
  "common.save": "Salvar",

  "prompt.default": "Você é um assistente prestativo. Responda de forma clara e direta.",
  "prompt.continue":
    "Continue de onde parou, sem repetir o que já foi dito e sem comentar esta instrução.",

  "error.unreachable":
    "Não foi possível alcançar o Ollama. Confira o endereço, se o serviço está no ar e se OLLAMA_ORIGINS permite este navegador.",
  "error.status": "Ollama respondeu {status}",
  "error.empty": "Resposta do Ollama veio sem corpo",
} as const;

export type MessageKey = keyof typeof pt;

export type Messages = Record<MessageKey, string>;
