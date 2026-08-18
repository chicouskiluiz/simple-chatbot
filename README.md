# simple-chatbot

A chat interface that talks directly to an [Ollama](https://ollama.com) server on your local
network. It runs entirely in the browser: there is no backend, and chats are stored in the
machine's own IndexedDB.

- Create, rename and delete chats
- History saved automatically, survives a page reload
- **Per-chat settings**: system prompt, model, and the generation parameters (`temperature`,
  `top_k`, `top_p`, `min_p`, `num_ctx`, `num_predict`) plus the `think` level, all stored on the chat
- Streaming replies, with a stop button and collapsed reasoning (`<think>`) blocks
- Per-answer performance stats behind an ⓘ tooltip: tokens/s, timings, and how much of the
  model's context window the conversation is using
- Regenerate the last answer, or roll the chat back to an earlier answer (every action lives on the
  answers; your own messages carry no buttons)
- **Continue**: with the input empty, the send button becomes Continue, which asks the model for
  another answer without you typing anything
- English and Brazilian Portuguese, switchable in settings

## Language

On the first visit the interface follows your browser's language, falling back to Portuguese. You
can change it under **Settings → Idioma/Language**, and the choice is remembered.

Only the interface is translated. Chats keep the title and system prompt they were created with, so
switching languages never rewrites your data.

To add another language, copy `src/lib/locales/en.ts`, translate the values, and register it in
`LOCALES` in `src/lib/i18n.ts`. TypeScript will point out any key you missed.

## Requirements

- Node 20.9 or newer (tested on 22 and 24) — `nvm use` reads `.nvmrc`
- An Ollama instance reachable over the network

## Running

```bash
nvm use
npm install
npm run dev
```

Open <http://localhost:3000>. The Ollama address, the default model and the default system prompt
live behind the settings button at the bottom of the sidebar. The default is
`http://192.168.1.4:11434`.

To produce the static build (the `out/` folder can be served by any file server):

```bash
npm run build
```

## Tests

```bash
npm test           # single run
npm run test:watch
```

Vitest, no network and no browser needed. The suite covers the parts that can fail silently: the
NDJSON stream parser, the `<think>` tag splitter, the context-window lookup and its fallbacks, the
IndexedDB deletions, the preference store, and translation interpolation. UI components are
deliberately not tested.

## Using it from another machine on the network

Two separate things have to allow the other machine, and they fail in different ways:

**1. Serving the page.** `next dev` blocks its own `/_next/*` assets when reached by a host other
than `localhost`, so the page loads but the scripts do not. `allowedDevOrigins` in `next.config.ts`
covers the local range (`192.168.1.*`); **the dev server must be restarted** for it to take effect.

For regular use from another machine, prefer the static build over the dev server:

```bash
npm run build
npm run preview   # serves out/ on port 3000, reachable at http://<your-ip>:3000
```

**2. Reaching Ollama.** The page now runs on a different origin, so `OLLAMA_ORIGINS` has to include
it — `http://192.168.1.2:3000` in place of `http://localhost:3000`. If the interface loads but every
request fails, this is why.

> Over plain `http://` the page is not a "secure context" (only `localhost` is, for free), and
> browser APIs restricted to it come back `undefined`. That is a separate class of failure from
> CORS: it shows up as a `TypeError`, not a blocked request.

## Configuring Ollama

The browser makes a cross-origin request to Ollama, so the server has to accept that origin. On the
machine running Ollama:

```bash
# Linux (systemd): systemctl edit ollama.service
OLLAMA_HOST=0.0.0.0
OLLAMA_ORIGINS=http://localhost:3000
```

When a request fails with "Não foi possível alcançar o Ollama", it is almost always one of those
two variables — or the service being down.

> Serve the page over `http://` or `file://`. A page on `https://` cannot call an Ollama on
> `http://` (the browser's mixed-content block).

## Where the data lives

Everything stays local; nothing leaves your machine beyond the messages sent to Ollama:

- Chats and messages: IndexedDB (`simple-chatbot`)
- Settings: `localStorage` (`simple-chatbot:settings`)

Clearing the site data wipes the history.

## License

MIT — see [LICENSE](LICENSE).
