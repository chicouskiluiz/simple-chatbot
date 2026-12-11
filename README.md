# simple-chatbot

A chat interface that talks directly to an [Ollama](https://ollama.com) server on your local
network. It runs entirely in the browser: there is no backend, and chats are stored in the
machine's own IndexedDB.

- Create, rename and delete chats
- History saved automatically, survives a page reload
- **Per-chat settings**: system prompt, model, and the generation parameters (`temperature`,
  `top_k`, `top_p`, `min_p`, `num_ctx`, `num_predict`) plus the `think` level, all stored on the chat
- **[Profiles](#profiles)**: save a model, system prompt and parameters under a name, start new chats
  from it, and export or import them as JSON files
- Streaming replies, with a stop button and collapsed reasoning (`<think>`) blocks
- Per-answer performance stats behind an ⓘ tooltip: tokens/s, timings, and how much of the
  model's context window the conversation is using
- **Message actions**: regenerate the last answer, edit any message, delete any answer, roll the
  chat back to an earlier answer, or resend a question that went unanswered (after a stopped or
  failed generation, for instance)
- **Continue**: with the input empty, the send button becomes Continue, which asks the model for
  another answer without you typing anything
- **Image generation** through a [Forge](#image-generation-with-forge) server: an image button next
  to send turns the typed text into a picture, and every text answer has a button that asks a model
  to describe the current scene and draws it
- Click an image to open it full screen: the mouse wheel zooms, drag moves it
- English and Brazilian Portuguese, switchable in settings

## Language

On the first visit the interface follows your browser's language, falling back to Portuguese. You
can change it under **Settings → Idioma/Language**, and the choice is remembered.

Only the interface is translated. Chats keep the title and system prompt they were created with, so
switching languages never rewrites your data.

To add another language, copy `src/lib/i18n/locales/en.ts`, translate the values, and register it in
`LOCALES` in `src/lib/i18n/translate.ts`. TypeScript will point out any key you missed.

## Requirements

- Node 20.9 or newer (tested on 22 and 24) — `nvm use` reads `.nvmrc`
- An Ollama instance reachable over the network
- Optional, for image generation: a [Forge](#image-generation-with-forge) server

## Running

```bash
nvm use
npm install
npm run dev
```

Open <http://localhost:3000>. Everything global lives behind the settings button at the bottom of
the sidebar, in three sections: **chat** (language, Ollama address, default model, default system
prompt), **image generation** (Forge address and parameters) and **scene description**. The default
Ollama address is `http://192.168.1.4:11434`.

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
IndexedDB deletions, the preference store, translation interpolation, the Forge request bodies
(field names are pinned, since a misspelled one is silently ignored) and the settings that get
filled in from defaults. UI components are deliberately not tested.

The tests live in `src/__tests__/lib/`, a tree that mirrors `src/lib/`. To check the code style:

```bash
npm run lint
```

GitHub Actions run the linter and the tests on every pull request and on `main`, and delete a pull
request's branch once it is merged (`.github/workflows/`).

## Project layout

```
src/
├─ app/          the page and its layout (Next.js app router)
├─ components/   the UI: chat view, composer, message bubble, dialogs, image viewer
├─ lib/          everything that is not markup, one folder per subject
│  ├─ ollama/    client for the Ollama API
│  ├─ forge/     client for the Forge API
│  ├─ db/        IndexedDB schema and mutations (Dexie)
│  ├─ chat/      generation options and the rules about messages
│  ├─ profiles/  profile shape, export and import
│  ├─ settings/  global settings and the scene description settings
│  ├─ i18n/      translations (locales/), the locale hook and error messages
│  ├─ storage/   the localStorage store behind settings and locale
│  └─ ui/        pure helpers behind components: scroll, stats, zoom
└─ __tests__/lib/   the tests, mirroring src/lib/
```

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

When a request fails with "Could not reach Ollama" ("Não foi possível alcançar o Ollama" in
Portuguese), it is almost always one of those two variables — or the service being down.

> Serve the page over `http://` or `file://`. A page on `https://` cannot call an Ollama on
> `http://` (the browser's mixed-content block).

## Profiles

A profile is a model, a system prompt and the generation parameters saved together under a name, so
you do not redo the chat settings by hand for every new conversation.

- Create one from the profile manager in the sidebar, or tune a conversation and press **Save as
  profile** in its settings.
- The new-chat dialog lists your profiles next to **Default** (the default model and system prompt
  from the settings). Choosing one **copies** its values into the new chat: the chat is not linked to
  the profile, so editing a profile later never changes chats that already exist.
- A profile that names a model the server no longer lists gets a warning, and you can still create
  the chat.
- **Export** writes one profile to a JSON file and **Import** reads several files at once. That is
  the way to keep your profiles if the browser data is lost, which also happens when the machine's IP
  changes: the page's origin changes with it, and IndexedDB is per origin. An out-of-range number in
  a file is clamped; a file of the wrong shape is rejected and reported by name.

## Image generation with Forge

Ollama does not generate images, so a second server does. The app talks to a
[Stable Diffusion WebUI Forge](https://github.com/lllyasviel/stable-diffusion-webui-forge) server
through its A1111-style API (`/sdapi/v1/txt2img`, `/sdapi/v1/sd-models` and
`/sdapi/v1/unload-checkpoint`), straight from the browser, like it does with Ollama. It is optional:
without Forge the chat works as before and only the image buttons fail.

It was built and checked against [Forge Neo](https://github.com/Haoming02/sd-webui-forge-classic)
(the `neo` branch of `sd-webui-forge-classic`), which keeps that API and supports newer models such
as Chroma1-HD and Flux.2 Klein. The original Forge is no longer updated; it should expose the same
endpoints, but it was not tried.

### Starting Forge

Forge has to be started with the API on and with the page's origin allowed, the same two gates as
for Ollama. In `webui-user.bat` (Windows) or `webui-user.sh`:

```bash
COMMANDLINE_ARGS=--api --cors-allow-origins=http://localhost:3000
```

`--api` exposes the endpoints. `--cors-allow-origins` takes the origin the page is served from; list
several separated by commas, without spaces. Then open **Settings → Image generation** (the
section is called *Configurações de geração de imagem* in Portuguese), set the Forge address
(default `http://127.0.0.1:7860`) and press **Test**, which reports how many checkpoints Forge lists.

Choosing the model is done in Forge, not in the app: the app generates with whatever checkpoint
Forge has selected. Models that need a separate text encoder or VAE, such as Chroma1-HD (T5 and the
Flux VAE), need those selected in Forge too.

### Using it

- **Image button** (next to send): the typed text goes to Forge as the prompt, instead of to the chat
  model.
- **Scene button** (clapperboard icon, on a text answer): a model reads the conversation up to that
  answer and writes a description of the current scene in English, and that description goes to Forge.
  It is kept under a collapsed **Scene description** block below the picture, and *regenerate*
  redraws from it without asking the model again.
- **Click an image** to open it full screen. The mouse wheel zooms around the cursor, dragging moves
  it, double-click resets and Esc closes. The download button appears on hover.

### Settings

Under *Image generation*:

| Setting | What it does |
|---|---|
| Forge address | Where `txt2img` is sent. |
| Unload Forge after each image | Off by default. Frees the VRAM and RAM Forge holds, at the cost of reloading the models on the next image. |
| Width, height, steps, CFG | Sent with every image. They follow the model, not the chat, because the model is the one Forge has loaded. |
| Complementary prompt | Appended to the end of **every** prompt sent to Forge, typed or described. Meant for style and quality. Empty adds nothing. |
| Negative prompt | What the model should avoid. Forge ignores it at CFG 1. Clearing the field sends nothing. |

Reasonable starting points, to be tuned:

| Model | Steps | CFG | Negative prompt |
|---|---|---|---|
| SDXL and similar | about 25 | about 7 | useful |
| Chroma1-HD | about 40 | about 3 | essential: without it the images came out blurry |
| Distilled models (Flux.2 Klein) | about 4 | 1 | ignored at CFG 1 |

Under *Scene description*, everything about the call that writes the description can be tuned, which
makes it easy to find the best combination by trial: the model (empty uses the chat's), the prompt
(empty uses the built-in one), the generation parameters including the **reasoning level**, whether
the chat's system prompt is sent as context, and how much of the conversation is sent. Reasoning is
on *high* by default because it follows the format instructions more closely, at the price of a
slower description. *Restore defaults* resets the section.

### Memory

Ollama and Forge usually share one GPU. Before every Forge call the app unloads the Ollama models
(`keep_alive: 0`), so the next chat message pays the reload. Forge keeps its own models loaded after
an image; turn on *Unload Forge after each image* if you need that memory back, knowing the next
image then reloads them from disk, which can take about a minute with a 9B model.

## Where the data lives

Everything stays local, apart from what is sent to the servers you configured: the messages go to
Ollama, and the image prompts go to Forge.

- Chats, messages, profiles and generated images: IndexedDB (`simple-chatbot`). Images are stored as
  binary blobs, so a long image chat grows the database.
- Settings, including the Forge address and the image parameters: `localStorage`
  (`simple-chatbot:settings`)

Clearing the site data wipes the history.

## License

MIT — see [LICENSE](LICENSE).
