# simple-chatbot

Interface de chat que conversa direto com um servidor [Ollama](https://ollama.com) na rede local.
Roda inteiramente no navegador: não há backend, e os chats ficam salvos no IndexedDB da própria
máquina.

- Criar, renomear e excluir chats
- Histórico salvo automaticamente, sobrevive a recarregar a página
- **System prompt por chat**, editável a qualquer momento
- Modelo escolhido por chat, entre os que o Ollama tem instalados
- Resposta em streaming, com botão de parar e blocos de raciocínio (`<think>`) recolhidos
- Reenviar a partir de qualquer mensagem sua, descartando o que veio depois

## Requisitos

- Node 20.9 ou superior (testado no 22 e no 24) — `nvm use` lê o `.nvmrc`
- Um Ollama acessível pela rede

## Rodando

```bash
nvm use
npm install
npm run dev
```

Abra <http://localhost:3000>. O endereço do Ollama, o modelo padrão e o system prompt padrão ficam
no botão de configurações, no rodapé da barra lateral. O padrão é `http://192.168.1.4:11434`.

Para gerar a versão estática (a pasta `out/` pode ser aberta por qualquer servidor de arquivos):

```bash
npm run build
```

## Configurando o Ollama

O navegador faz uma requisição cross-origin para o Ollama, então o servidor precisa aceitar essa
origem. Na máquina que roda o Ollama:

```bash
# Linux (systemd): systemctl edit ollama.service
OLLAMA_HOST=0.0.0.0
OLLAMA_ORIGINS=http://localhost:3000
```

Se um pedido falhar com "Não foi possível alcançar o Ollama", é quase sempre uma dessas duas
variáveis — ou o serviço fora do ar.

> Sirva a página por `http://` ou `file://`. Um site em `https://` não consegue chamar um Ollama em
> `http://` (bloqueio de conteúdo misto do navegador).

## Onde ficam os dados

Tudo local, nada sai da sua máquina além das mensagens que vão para o Ollama:

- Chats e mensagens: IndexedDB (`simple-chatbot`)
- Configurações: `localStorage` (`simple-chatbot:settings`)

Limpar os dados do site apaga o histórico.

## Licença

MIT — veja [LICENSE](LICENSE).
