# simple-chatbot

A chat interface that talks directly to an [Ollama](https://ollama.com) server on your local
network. It runs entirely in the browser: there is no backend, and chats are stored in the
machine's own IndexedDB.

- Create, rename and delete chats
- History saved automatically, survives a page reload
- **Per-chat settings**: system prompt, model, and the generation parameters (`temperature`,
  `top_k`, `top_p`, `min_p`, `num_ctx`, `num_predict`) plus the `think` level and the image prompts,
  all stored on the chat
- **[Profiles](#profiles)**: save a model, system prompt, parameters and image prompts under a name,
  start new chats from it, and export or import them as JSON files
- Streaming replies, with a stop button and collapsed reasoning (`<think>`) blocks
- Per-answer performance stats behind an ⓘ tooltip: tokens/s, timings, and how much of the
  model's context window the conversation is using
- **Message actions**: regenerate the last answer, edit any text message, delete any answer, roll the
  chat back to an earlier answer, or resend a question that went unanswered (after a stopped or
  failed generation, for instance)
- **Continue**: in a chat that already has messages, the send button becomes Continue while the input
  is empty, and asks the model for another answer without you typing anything
- **[Image generation](#image-generation)** through a Forge or a ComfyUI server: an image button next
  to send turns the typed text into one or several pictures, and every text answer has a button that
  asks a model to describe the current scene and draws it
- Click an image to open it full screen: the mouse wheel zooms, drag moves it, the arrow keys go
  through the chat's images
- English and Brazilian Portuguese, switchable in settings

## Language

On the first visit the interface follows your browser's language, falling back to Portuguese. You
can change it under **Settings → Idioma/Language**, and the choice is remembered.

Only the interface is translated. Chats keep the title and system prompt they were created with, so
switching languages never rewrites your data.

To add another language, copy `src/lib/i18n/locales/en.ts`, translate the values, and register it in
`LOCALES` in `src/lib/i18n/translate.ts`. TypeScript will point out any key you missed.

## Requirements

- Node 20.19 or newer in the 20 line, or 22.12 or newer (tested on 22 and 24) — `nvm use` reads
  `.nvmrc`
- An Ollama instance reachable over the network
- Optional, for image generation: a [Forge](#forge) or a [ComfyUI](#comfyui) server

## Running

```bash
nvm use
npm install
npm run dev
```

Open <http://localhost:3000>. Everything global lives behind the settings button at the bottom of
the sidebar, in five sections: **chat** (language, Ollama address, default model, default system
prompt), **image generation** (the generator, its address and parameters), **scene description**,
**backup** and **erase local data**. The default Ollama address is `http://localhost:11434`.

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
(field names are pinned, since a misspelled one is silently ignored), the ComfyUI client against a
fake server and a fake WebSocket (events, progress, errors, cancelling, the fallback to polling), the
workflow graph, the image queue and the description review, the backup and the profile files, and the
settings that get filled in from defaults or migrated from older versions.
UI components are deliberately not tested.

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
│  ├─ comfyui/   client for the ComfyUI API, the built-in Chroma workflow and uploaded ones
│  ├─ image/     the interface that hides Forge and ComfyUI, the image queue, scene description and review
│  ├─ db/        IndexedDB schema and mutations (Dexie)
│  ├─ chat/      generation options and the rules about messages
│  ├─ profiles/  profile shape, export and import
│  ├─ settings/  global, image and scene description settings
│  ├─ i18n/      translations (locales/), the locale hook and error messages
│  ├─ backup/    export and import of everything the app stores
│  ├─ storage/   the IndexedDB store behind settings and locale, and the erase of local data
│  └─ ui/        helpers behind components: scroll, stats, zoom, gallery, progress, jump to message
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

> Serve the page over `http://`. A page on `https://` cannot call an Ollama on `http://` (the
> browser's mixed-content block), and opening `out/index.html` straight from the disk does not work,
> because the build loads its scripts from absolute paths.

## Profiles

A profile is a model, a system prompt, the generation parameters and the image prompts saved together
under a name, so you do not redo the chat settings by hand for every new conversation.

- Create one from the profile manager in the sidebar, or tune a conversation and press **Save as
  profile** in its settings.
- **Duplicate** in the profile manager asks for a name and copies everything else into a new,
  independent profile.
- The new-chat dialog lists your profiles next to **Default** (the default model and system prompt
  from the settings). Choosing one **copies** its values into the new chat, so editing a profile later
  never changes chats that already exist.
- The **complementary prompt** and the **negative prompt** of a profile replace the ones from the
  settings, each on its own, in the images of the chats created from it; an empty one uses the
  settings. Both can be changed per chat in the chat settings, which is also how to give them to a
  chat that already exists.
- The sidebar groups chats by the profile they were created from, most recent first, each group
  collapsed until you expand it. Chats created with **Default**, older chats and chats whose profile
  was deleted sit under **No profile**.
- A profile that names a model the server no longer lists gets a warning, and you can still create
  the chat.
- **Export** writes one profile to a JSON file and **Import** reads several files at once. That is
  the way to keep your profiles if the browser data is lost, which also happens when the machine's IP
  changes: the page's origin changes with it, and IndexedDB is per origin. An out-of-range number in
  a file is clamped; a file of the wrong shape is rejected and reported by name.

## Image generation

Ollama does not generate images, so a second server does. The app can use either
[Forge](#forge) or [ComfyUI](#comfyui), chosen under **Settings → Image generation** (the section is
called *Configurações de geração de imagem* in Portuguese), and talks to it straight from the
browser, like it does with Ollama. It is optional: without one of them the chat works as before and
only the image buttons fail.

| | Forge | ComfyUI |
|---|---|---|
| API used | A1111-style: `/sdapi/v1/txt2img` | `/prompt`, `/ws`, `/history`, `/view` |
| Model | Whichever checkpoint Forge has loaded, chosen in Forge | The workflow: the built-in Chroma1-HD in GGUF, or one you upload |
| Steps, CFG, sampler | Set in the app | Taken from the workflow |
| Progress | None | Percentage and time left, over a WebSocket |

### Forge

The app talks to a [Stable Diffusion WebUI Forge](https://github.com/lllyasviel/stable-diffusion-webui-forge)
server through its A1111-style API (`/sdapi/v1/txt2img`, `/sdapi/v1/sd-models` and
`/sdapi/v1/unload-checkpoint`). It was built and checked against
[Forge Neo](https://github.com/Haoming02/sd-webui-forge-classic) (the `neo` branch of
`sd-webui-forge-classic`), which keeps that API and supports newer models such as Chroma1-HD and
Flux.2 Klein. The original Forge is no longer updated; it should expose the same endpoints, but it
was not tried.

Forge has to be started with the API on and with the page's origin allowed, the same two gates as
for Ollama. In `webui-user.bat` (Windows) or `webui-user.sh`:

```bash
COMMANDLINE_ARGS=--api --cors-allow-origins=http://localhost:3000
```

`--api` exposes the endpoints. `--cors-allow-origins` takes the origin the page is served from; list
several separated by commas, without spaces. Then set the Forge address (default
`http://127.0.0.1:7860`) and press **Test**, which reports how many checkpoints Forge lists.

Choosing the model is done in Forge, not in the app: the app generates with whatever checkpoint
Forge has selected. Models that need a separate text encoder or VAE, such as Chroma1-HD (T5 and the
Flux VAE), need those selected in Forge too.

### ComfyUI

By default the app builds a built-in workflow for Chroma1-HD, the same graph you would assemble by
hand in the editor (GGUF model, T5 text encoder, VAE, `euler` with the beta scheduler), and queues it
with `POST /prompt`. The graph lives in `src/lib/comfyui/workflow.ts`, and only the prompt, the
negative prompt, the seed, the size and the batch size change from one image to the next. You can
also [upload your own workflow](#uploading-a-workflow) instead.

What the built-in workflow needs:

1. **CORS for this page's origin.** Start it with `--enable-cors-header http://localhost:3000`, for
   instance in the line that launches it in `run_nvidia_gpu.bat`. Without that flag ComfyUI answers
   403 to requests that come from another origin.
2. **The [ComfyUI-GGUF](https://github.com/city96/ComfyUI-GGUF) custom node**, because the model is a
   `.gguf` file, which stock ComfyUI does not load.
3. **Three files, with exactly these names:** `Chroma1-HD-Q6_K.gguf` in `models/unet`,
   `t5xxl_fp8_e4m3fn.safetensors` in `models/text_encoders` and `ae.safetensors` in `models/vae`. To
   use other files, change `CHROMA_FILES` in `src/lib/comfyui/workflow.ts`.

Set the ComfyUI address (default `http://127.0.0.1:8188`) and press **Test**. Besides the version, it
checks that every node of the workflow in use exists and that every value picked from a list (model
files, sampler names) is one the server offers, and names whatever is missing, which is the quickest
way to find a missing custom node or a misnamed file.

The values that are fixed in the built-in workflow come from the one that was validated by hand: 30
steps, CFG 4, `euler`, the beta scheduler with alpha and beta 0.4 and flow shift 1. A new random seed
is drawn for every generation. The result goes to a `PreviewImage` node, so ComfyUI writes it to its
temp folder and not to `output`; the app keeps its own copy.

#### Uploading a workflow

Any workflow that works in the ComfyUI editor can be used instead of the built-in one:

1. In ComfyUI, open the workflow and use **Workflow → Export (API)**. The file saved by the plain
   **Save** is in the editor's format, which the server cannot run, and the app refuses it with a
   message saying so.
2. In the app, under the ComfyUI address, press **Load JSON** and pick that file.
3. Check **Where the app writes on every generation**. The app guesses which node holds the prompt,
   the negative prompt, the seed, the width, the height and the batch size, by following the
   sampler's `positive` and `negative` inputs back to their text and by looking for an empty latent
   node. Correct any guess from the lists, which show every input of the right type as
   `#id title (class) · input`. A field left as *Not mapped* keeps the value saved in the file; the
   settings for size, batch and negative prompt then have no effect.
4. Pick **Images returned**: the node whose pictures you want, or every image of the workflow. A
   workflow that previews an intermediate image and saves the final one would otherwise return both.
5. Press **Test**, then **Save**.

Steps, CFG, sampler, scheduler, models and LoRAs all come from the file. Every `SaveImage` node is
sent as a `PreviewImage`, so nothing piles up in ComfyUI's `output` folder. The workflow is stored
with the settings, so it is part of the backup. **Use the built-in one** goes back to Chroma.

Map the seed: without it, ComfyUI sees the same job every time, answers from its cache, and returns
the same image.

While an image is being generated the label shows the percentage and an estimate of the time left
(`Generating image… 40% · ~18 s left`). The estimate comes from the pace of the steps so far, so it
only appears after the second step and covers the sampling, not the few seconds ComfyUI then spends
decoding the image. In a workflow with more than one sampler (a refiner, a hires fix pass) the
percentage starts over at each sampler. Stopping the generation also interrupts the job on the
server. If the WebSocket cannot be opened, the app falls back to polling the history, and the
generation still works, only without the percentage.

### Using it

- **Image button** (next to send): the typed text goes to the chosen generator as the prompt, instead
  of to the chat model. **Images per generation** sets how many come back at once, in one message.
- **Scene button** (image icon, on a text answer): a model reads the conversation up to that
  answer and writes a description of the current scene in English, and that description goes to the
  generator. It is kept under a collapsed **Scene description** block below the picture. With **Review
  description** on (off by default), the full prompt, complement included, is shown first, and you
  can edit it, have the model describe the scene again, or cancel; the image is only generated once
  you approve. While the review is open, the queue waits, unless the descriptions and the images run
  side by side (see below).
- **Asynchronous generation** (off by default, see the settings below). Off, the chat is blocked until
  the image comes back, and a scene image is a new message at the end of the chat. On, the chat stays
  free: a scene image is attached to the answer it was made from, and an image from the image button
  becomes a message at the place where it was asked, with a placeholder until the picture arrives.
  Each generation has its own *generate again* (a scene is described again from the message as it is
  now, so an edited answer gives a new description) and *remove* buttons, which act on all of its
  pictures. With *Unload Ollama model
  when generating an image* on, jobs run one at a time. With it off (Ollama on another machine, or
  memory for both models), the next scene is described while the previous image is drawn, one
  description ahead at most. The **queue** button next to the chat title lists what is running and waiting, removes a job,
  shows a notice when one finishes or fails, and clicking a job or a notice scrolls to its message. Reloading the page drops the
  running and the waiting jobs.
- **Down arrow** (appears above the composer when you have scrolled up): jumps to the latest message and
  goes back to following new text.
- **Click an image** to open it full screen. The mouse wheel zooms around the cursor, dragging moves
  it, double-click resets and Esc closes. The left and right arrow keys (or the buttons at the sides)
  move to the previous or next image of the chat. The download button appears on hover, and in a
  batch of several images so does a trash button that removes that image alone.

### Settings

Under *Image generation*:

| Setting | What it does |
|---|---|
| Image generator | Forge or ComfyUI. The fields below follow the choice. |
| Address | Where the generator is. Each one keeps its own address. |
| Unload Ollama model when generating an image | On by default. Unloads the Ollama models (`keep_alive: 0`) before the image is drawn, and after the scene description when there is one. Turn it off when memory fits both models; the next chat message then skips the reload. |
| Enable asynchronous image generation | Off by default. Keeps the chat usable while images are generated (see *Using it*). Images generated this way are attached to messages; chats made before keep their image messages as they were. |
| Unload Forge / ComfyUI after each image | Off by default. Frees the VRAM and RAM the generator holds (Forge: `unload-checkpoint`, ComfyUI: `/free`), at the cost of reloading the models on the next image. |
| Workflow | ComfyUI only. The built-in Chroma1-HD workflow, or one exported with **Export (API)** and loaded here, with the mapping of where the app writes (see [Uploading a workflow](#uploading-a-workflow)). |
| Width, height | Sent with every image. Each generator keeps its own size. With an uploaded workflow, only when they are mapped. |
| Steps, CFG | Forge only. They follow the model, not the chat, because the model is the one Forge has loaded. |
| Images per generation | From 1 to 8, for both generators. Several at once need more VRAM, and ComfyUI computes the batch together, so a large size with a large batch can run out of memory. |
| Complementary prompt | Appended to the end of **every** prompt sent to either generator, typed or described. Meant for style and quality. Empty adds nothing. A chat with its own replaces it (see [Profiles](#profiles)). |
| Negative prompt | What the model should avoid. Each generator keeps its own: Forge's default is a generic one, ComfyUI's is the negative of the Chroma workflow. Forge ignores it at CFG 1. Clearing the field sends nothing. A chat with its own replaces it for both generators (see [Profiles](#profiles)). |

For Forge, reasonable starting points, to be tuned:

| Model | Steps | CFG | Negative prompt |
|---|---|---|---|
| SDXL and similar | about 25 | about 7 | useful |
| Chroma1-HD | about 40 | about 3 | essential: without it the images came out blurry |
| Distilled models (Flux.2 Klein) | about 4 | 1 | ignored at CFG 1 |

Under *Scene description*, everything about the call that writes the description can be tuned, which
makes it easy to find the best combination by trial: the model (empty uses the chat's), the prompt
(empty uses the built-in one), the generation parameters including the **reasoning level**, whether
the chat's system prompt is sent as context, whether the description is reviewed before it is drawn, and how much of the conversation is sent. Reasoning is
on *high* by default because it follows the format instructions more closely, at the price of a
slower description. *Restore defaults* resets the section.

### Memory

Ollama and the image generator usually share one GPU. Unless *Unload Ollama model when generating an image* is off, the app unloads the Ollama
models (`keep_alive: 0`) before every image, so the next chat message pays the reload. The exception is
asynchronous generation while a chat answer is being written: the unload is skipped, so the answer is
not cut. The generator keeps its own
models loaded after an image; turn on *Unload Forge / ComfyUI after each image* if you need that memory back,
knowing the next image then reloads them, which can take about a minute with a 9B model. On the
development machine, ComfyUI held about 10 GB of VRAM after an image and went back to about 1.5 GB,
the idle level, with the option on.

## Where the data lives

Everything stays local, apart from what is sent to the servers you configured: the messages go to
Ollama, and the image prompts go to Forge or ComfyUI, whichever you chose.

- Chats, messages, profiles and generated images: IndexedDB (`simple-chatbot`). Images are stored as
  binary blobs, so a long image chat grows the database.
- Settings and language, including the generator addresses and the image parameters: the same
  IndexedDB, in the `settings` table. Versions that predate it kept them in `localStorage`; the first
  load moves them over.

Clearing the site data wipes everything, so use **Settings → Backup** to export it all (chats,
images, profiles and settings) to one JSON file and import it again later or on another machine.
Importing replaces everything that exists in the browser, after a confirmation, and reloads the
page.

**Settings → Erase local data**, the last section, does that wipe from inside the app: after a
confirmation it deletes every IndexedDB database of the page, `localStorage`, `sessionStorage`, the
cookies, the Cache Storage and any service worker, then reloads the page. It cannot be undone, so
export a backup first if you want to keep anything.

## License

MIT — see [LICENSE](LICENSE).
